import { ME } from '../config/me';
import { hash2, smoothstep } from './rng';
import { hanoi } from './time';

export interface Weather {
  /** Cường độ mưa, sương mù và giông, 0 – 1. */
  rain: number;
  fog: number;
  storm: number;
  temp: number;
}

/** Từ bấy nhiêu độ thì tính là nắng nóng. */
export const HEAT_TEMP = 35;

/** Thời tiết thật của Hà Nội (nếu lấy được). Chỉ gửi toạ độ chung của thành phố. */
export const live = {
  ok: false,
  rain: 0,
  fog: 0,
  storm: 0,
  /** Dự báo có mưa trong 45 phút tới (0 hoặc 1). */
  soon: 0,
  temp: null as number | null,
  fetchedAt: 0,
};

const URL =
  'https://api.open-meteo.com/v1/forecast?latitude=21.03&longitude=105.85&current=temperature_2m,precipitation,weather_code&minutely_15=precipitation&forecast_minutely_15=4&timezone=Asia%2FBangkok';

const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);
const FOG_CODES = new Set([45, 48]);
const STORM_CODES = new Set([95, 96, 99]);

/** Đổi mã thời tiết WMO và lượng mưa (mm) sang mức của cảnh. */
export function fromCode(code: number, precipitation: number): Omit<Weather, 'temp'> {
  const storm = STORM_CODES.has(code) ? 1 : 0;
  const raining = precipitation > 0.05 || RAIN_CODES.has(code);
  return { rain: raining ? Math.min(1, Math.max(storm ? 0.75 : 0.4, precipitation / 3)) : 0, fog: FOG_CODES.has(code) ? 1 : 0, storm };
}

/** Ba khung 15 phút sắp tới có khung nào mưa không. */
export const soonFrom = (quarters: readonly number[]): number => (quarters.slice(1).some((mm) => mm > 0.1) ? 1 : 0);

export async function fetchWeather(): Promise<void> {
  if (!ME.liveWeather) return;
  try {
    const res = await fetch(URL);
    if (!res.ok) return;
    const json = (await res.json()) as {
      current?: { temperature_2m?: number; precipitation?: number; weather_code?: number };
      minutely_15?: { precipitation?: number[] };
    };
    const c = json.current;
    if (!c) return;
    Object.assign(live, fromCode(c.weather_code ?? -1, c.precipitation ?? 0));
    live.temp = typeof c.temperature_2m === 'number' ? c.temperature_2m : null;
    // Phần tử đầu là 15 phút hiện tại; ba phần tử sau là 45 phút sắp tới.
    live.soon = soonFrom(json.minutely_15?.precipitation ?? []);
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
  // Đợt nắng nóng mùa hè kéo dài vài ngày, chỉ gắt vào ban ngày.
  const heatwave = t.month >= 5 && t.month <= 8 && hash2(Math.floor(t.dayIndex / 4), 9) < 0.35 ? 4.5 * Math.max(0, daily / 3.2) : 0;
  return Math.round((season + daily + heatwave + (hash2(t.dayIndex, 3) - 0.5) * 3) * 10) / 10;
}

/** Sương mù mô phỏng: khoảng 1/3 số sáng tháng 12 – 4, dày nhất lúc 4 – 7 giờ, tan dần trước 10 giờ. */
export function simulatedFog(ms: number): number {
  const t = hanoi(ms);
  if ((t.month > 4 && t.month < 12) || hash2(t.dayIndex, 17) > 0.33) return 0;
  const h = t.secOfDay / 3600;
  return smoothstep(2, 4, h) * (1 - smoothstep(7, 9.5, h)) * (0.65 + 0.35 * hash2(t.dayIndex, 18));
}

/** Giông mô phỏng: khoảng 1/4 số ngày tháng 5 – 9, bắt đầu từ 14 đến 19 giờ, kéo dài chừng một tiếng rưỡi. */
export function simulatedStorm(ms: number): number {
  const t = hanoi(ms);
  if (t.month < 5 || t.month > 9 || hash2(t.dayIndex, 19) > 0.26) return 0;
  const from = 14 + 5 * hash2(t.dayIndex, 20);
  const h = t.secOfDay / 3600;
  return h >= from && h < from + 1.5 ? 1 : 0;
}

export function simulated(ms: number): Weather {
  const storm = simulatedStorm(ms);
  return { rain: storm ? 0.9 : simulatedRain(ms), fog: simulatedFog(ms), storm, temp: simulatedTemp(ms) };
}

const FORCED: Record<string, Partial<Weather>> = {
  fog: { rain: 0, fog: 1, storm: 0 },
  storm: { rain: 0.9, fog: 0, storm: 1 },
  heat: { rain: 0, fog: 0, storm: 0, temp: 38 },
  /** Trời đang tạnh nhưng sắp mưa (chuồn chuồn bay thấp). */
  soon: { rain: 0, fog: 0, storm: 0 },
  /** Vừa tạnh mưa, nắng lên (cầu vồng). */
  rainbow: { rain: 0, fog: 0, storm: 0 },
  clear: { rain: 0, fog: 0, storm: 0 },
};

/**
 * Ép thời tiết qua URL để xem thử: `?weather=fog|storm|heat|clear|soon|rainbow`, và `?rain=1` (mưa to), `?rain=0.5`, `?rain=0` (tạnh).
 * Có cả hai thì `rain` quyết định lượng mưa. `?temp=12` ép nhiệt độ.
 */
export function parseForced(search: string): Partial<Weather> {
  const q = new URLSearchParams(search);
  const out = { ...FORCED[q.get('weather')?.trim().toLowerCase() ?? ''] };
  const v = q.get('rain');
  const n = Number(v);
  if (v !== null && v !== '' && Number.isFinite(n)) {
    out.rain = Math.min(1, Math.max(0, n));
    if (out.rain === 0) out.storm = 0;
  }
  // `?temp=12`: ép nhiệt độ (để xem nhân vật mặc áo rét, áo chống nắng).
  const tv = q.get('temp');
  const temp = Number(tv);
  if (tv !== null && tv !== '' && Number.isFinite(temp)) out.temp = Math.min(45, Math.max(0, temp));
  return out;
}

const forced = typeof window === 'undefined' ? {} : parseForced(window.location.search);
/** `?weather=soon`: ép cảnh "sắp mưa" để xem thử. */
export const forcedSoon = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('weather')?.trim().toLowerCase() === 'soon';

/** Thời tiết tại thời điểm mô phỏng. `isLive` = đang chạy đúng giờ thật. */
export function weatherAt(ms: number, isLive: boolean): Weather {
  const w = simulated(ms);
  const real = isLive && live.ok ? { rain: live.rain, fog: live.fog, storm: live.storm, temp: live.temp ?? w.temp } : w;
  return { ...real, ...forced };
}

/** `?weather=rainbow`: ép cảnh "vừa tạnh mưa" để xem cầu vồng. */
export const forcedRainbow = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('weather')?.trim().toLowerCase() === 'rainbow';

/** Cầu vồng còn ở lại chừng này phút sau khi tạnh. */
export const RAINBOW_MINUTES = 25;

/** Lần gần nhất thời tiết thật có mưa (ms theo đồng hồ thật), 0 nếu chưa thấy. */
let liveRainAt = 0;

/**
 * Lượng mưa của cơn mưa vừa dứt trong vòng `RAINBOW_MINUTES` phút trước (0 nếu không có).
 * Đang chạy giờ thật thì nhớ lại lần gần nhất thấy mưa, còn lại thì nhìn lùi trong thời tiết mô phỏng.
 */
export function rainJustNow(ms: number, isLive: boolean, realMs = Date.now()): number {
  if (forcedRainbow) return 1;
  if (forced.rain !== undefined) return 0;
  if (isLive && live.ok) {
    if (live.rain > 0.2) liveRainAt = realMs;
    return liveRainAt > 0 && realMs - liveRainAt < RAINBOW_MINUTES * 60_000 ? 0.6 : 0;
  }
  let past = 0;
  for (let back = 5; back <= RAINBOW_MINUTES; back += 5) past = Math.max(past, simulated(ms - back * 60_000).rain);
  return past;
}

/** Mưa tới trong vòng chừng này phút thì coi là "sắp mưa". */
export const SOON_MINUTES = 40;

/** Mưa mô phỏng sắp tới: 0 nếu đang mưa hoặc còn lâu mới mưa, càng gần cơn mưa càng về 1. */
export function simulatedSoon(ms: number): number {
  if (simulated(ms).rain > 0) return 0;
  for (let lead = 5; lead <= SOON_MINUTES; lead += 5) {
    if (simulated(ms + lead * 60_000).rain > 0) return 1 - (lead - 5) / (SOON_MINUTES * 2);
  }
  return 0;
}

/** Trời sắp mưa tới mức nào (0 – 1). Đang chạy giờ thật thì theo dự báo, còn lại theo thời tiết mô phỏng. */
export function rainSoon(ms: number, isLive: boolean): number {
  if (forcedSoon) return 1;
  // Đã ép thời tiết qua URL thì lát nữa trời vẫn thế.
  if (forced.rain !== undefined) return 0;
  if (isLive && live.ok) return live.rain > 0.05 ? 0 : live.soon;
  return simulatedSoon(ms);
}
