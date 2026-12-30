import { ME } from '../config/me';
import { clamp, hash2, smoothstep } from './rng';
import { hanoi } from './time';
import { simulatedRain } from './weather';

/**
 * Chất lượng không khí của Hà Nội theo thang AQI của Mỹ (0 – 500).
 * Đang xem giờ thật thì lấy số đo từ Open-Meteo (chỉ gửi toạ độ chung của thành phố), còn lại thì mô phỏng theo mùa:
 * mùa đông ít gió, hay nghịch nhiệt nên bụi mịn dày; mùa hè mưa nhiều nên trời sạch hơn.
 */
export const liveAir = { ok: false, aqi: 0, fetchedAt: 0 };

const URL = 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=21.03&longitude=105.85&current=us_aqi&timezone=Asia%2FBangkok';

export async function fetchAir(): Promise<void> {
  if (!ME.liveWeather) return;
  try {
    const res = await fetch(URL);
    if (!res.ok) return;
    const json = (await res.json()) as { current?: { us_aqi?: number } };
    const aqi = json.current?.us_aqi;
    if (typeof aqi !== 'number' || !Number.isFinite(aqi)) return;
    liveAir.aqi = clamp(Math.round(aqi), 0, 500);
    liveAir.ok = true;
    liveAir.fetchedAt = Date.now();
  } catch {
    // Mất mạng: dùng số mô phỏng.
  }
}

/** AQI mô phỏng: nền theo mùa, mỗi đợt vài ngày một kiểu, sáng sớm và tối đậm hơn giữa trưa, mưa thì rửa bớt bụi. */
export function simulatedAqi(ms: number): number {
  const t = hanoi(ms);
  // Đỉnh vào giữa tháng 1, đáy vào giữa tháng 7.
  const season = 105 + 55 * Math.cos((2 * Math.PI * (t.doy - 15)) / 365);
  // Một đợt ô nhiễm hoặc một đợt gió mùa thổi sạch kéo dài chừng ba ngày.
  const spell = (hash2(Math.floor(t.dayIndex / 3), 911) - 0.45) * 90;
  const today = (hash2(t.dayIndex, 912) - 0.5) * 24;
  const h = t.secOfDay / 3600;
  // Thấp nhất đầu giờ chiều khi nắng làm không khí xáo lên; cao nhất lúc rạng sáng.
  const daily = 18 * Math.cos((2 * Math.PI * (h - 5)) / 24);
  const washed = simulatedRain(ms) > 0 ? 0.6 : 1;
  return Math.round(clamp((season + spell + today + daily) * washed, 12, 320));
}

export interface AirLevel {
  id: 'good' | 'moderate' | 'sensitive' | 'unhealthy' | 'very' | 'hazard';
  label: string;
  emoji: string;
  color: string;
}

const LEVELS: readonly (AirLevel & { upTo: number })[] = [
  { upTo: 50, id: 'good', label: 'Tốt', emoji: '🍃', color: '#3bb273' },
  { upTo: 100, id: 'moderate', label: 'Trung bình', emoji: '🙂', color: '#e0b100' },
  { upTo: 150, id: 'sensitive', label: 'Kém', emoji: '😐', color: '#f08a24' },
  { upTo: 200, id: 'unhealthy', label: 'Xấu', emoji: '😷', color: '#e5484d' },
  { upTo: 300, id: 'very', label: 'Rất xấu', emoji: '😷', color: '#9b4dca' },
  { upTo: Infinity, id: 'hazard', label: 'Nguy hại', emoji: '☠️', color: '#8a3b46' },
];

/** Mức chất lượng không khí ứng với một chỉ số AQI. */
export function airLevel(aqi: number): AirLevel {
  const { upTo: _upTo, ...level } = LEVELS.find((l) => aqi <= l.upTo) ?? LEVELS[LEVELS.length - 1];
  return level;
}

/** Từ mức này trở lên thì ra đường nên đeo khẩu trang. */
export const MASK_AQI = 151;

/** Trời mờ bụi tới đâu (0 – 1): bắt đầu thấy từ AQI 100, đặc quánh từ 250. */
export const hazeOf = (aqi: number): number => smoothstep(100, 250, aqi);

/** Ép chỉ số qua URL để xem thử: `?aqi=180`. */
export function parseForcedAqi(search: string): number | null {
  const v = new URLSearchParams(search).get('aqi');
  const n = Number(v);
  return v !== null && v !== '' && Number.isFinite(n) ? clamp(Math.round(n), 0, 500) : null;
}

const forced = typeof window === 'undefined' ? null : parseForcedAqi(window.location.search);

/** AQI tại thời điểm mô phỏng. `isLive` = đang chạy đúng giờ thật. */
export function aqiAt(ms: number, isLive: boolean): number {
  if (forced !== null) return forced;
  return isLive && liveAir.ok ? liveAir.aqi : simulatedAqi(ms);
}
