import { ME } from '../config/me';
import { hash2 } from './rng';
import { hanoi } from './time';

/** Thời tiết thật của Hà Nội (nếu lấy được). Chỉ gửi toạ độ chung của thành phố. */
export const live = {
  ok: false,
  rain: 0,
  temp: null as number | null,
  fetchedAt: 0,
};

const URL =
  'https://api.open-meteo.com/v1/forecast?latitude=21.03&longitude=105.85&current=temperature_2m,precipitation,weather_code&timezone=Asia%2FBangkok';

const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);

export async function fetchWeather(): Promise<void> {
  if (!ME.liveWeather) return;
  try {
    const res = await fetch(URL);
    if (!res.ok) return;
    const json = (await res.json()) as {
      current?: { temperature_2m?: number; precipitation?: number; weather_code?: number };
    };
    const c = json.current;
    if (!c) return;
    const precipitation = c.precipitation ?? 0;
    const raining = precipitation > 0.05 || RAIN_CODES.has(c.weather_code ?? -1);
    live.rain = raining ? Math.min(1, Math.max(0.4, precipitation / 3)) : 0;
    live.temp = typeof c.temperature_2m === 'number' ? c.temperature_2m : null;
    live.ok = true;
    live.fetchedAt = Date.now();
  } catch {
    // Mất mạng: dùng thời tiết mô phỏng.
  }
}

/** Mưa mô phỏng: khoảng 1/4 số ngày có mưa, mỗi ngày mưa vài đợt 2 tiếng. */
export function simulatedRain(ms: number): number {
  const t = hanoi(ms);
  if (hash2(t.dayIndex, 5) > 0.26) return 0;
  const block = Math.floor(t.secOfDay / 7200);
  const r = hash2(t.dayIndex * 13 + block, 7);
  return r < 0.42 ? 0.45 + r : 0;
}

/** Nhiệt độ mô phỏng theo mùa và giờ trong ngày. */
export function simulatedTemp(ms: number): number {
  const t = hanoi(ms);
  const season = 23.5 + 6.5 * Math.sin((2 * Math.PI * (t.doy - 115)) / 365);
  const daily = 3.2 * Math.sin((2 * Math.PI * (t.secOfDay / 3600 - 9)) / 24);
  return Math.round((season + daily + (hash2(t.dayIndex, 3) - 0.5) * 3) * 10) / 10;
}

/** Ép trời mưa hoặc tạnh qua URL để xem thử: `?rain=1` (mưa to), `?rain=0.5`, `?rain=0` (tạnh). */
const forcedRain = (() => {
  if (typeof window === 'undefined') return null;
  const v = new URLSearchParams(window.location.search).get('rain');
  if (v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : null;
})();

/** Thời tiết tại thời điểm mô phỏng. `isLive` = đang chạy đúng giờ thật. */
export function weatherAt(ms: number, isLive: boolean): { rain: number; temp: number } {
  const real = isLive && live.ok;
  const rain = forcedRain ?? (real ? live.rain : simulatedRain(ms));
  const temp = real ? (live.temp ?? simulatedTemp(ms)) : simulatedTemp(ms);
  return { rain, temp };
}
