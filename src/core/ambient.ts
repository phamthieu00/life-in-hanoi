import type { Season } from './season';

/** Thứ đang rơi ngoài trời theo mùa: cánh đào dịp Tết và tháng 2 – 3, lá vàng mùa thu tháng 10 – 11. */
export type Falling = 'petals' | 'leaves';

export function fallingAt(month: number, season: Season | null): Falling | null {
  if (season === 'tet' || month === 2 || month === 3) return 'petals';
  if (month === 10 || month === 11) return 'leaves';
  return null;
}

/** Diều bay buổi chiều mùa hè (tháng 4 – 9), từ 15:30 đến lúc trời nhá nhem. */
export function kitesUp(hour: number, month: number): boolean {
  return month >= 4 && month <= 9 && hour >= 15.5 && hour < 18.6;
}

/** Đèn trời thả vào những đêm Tết và Trung Thu. */
export const lanternsUp = (season: Season | null): boolean => season === 'tet' || season === 'trungthu';

/** Đom đóm ở quê và bên hồ, những đêm ấm (tháng 4 – 10). */
export const firefliesOut = (month: number): boolean => month >= 4 && month <= 10;

/**
 * "Chuồn chuồn bay thấp thì mưa": những tháng ấm (4 – 10), ban ngày, lúc trời sắp mưa thì chuồn chuồn sà xuống sát mặt đất.
 * `soon` là mức sắp mưa 0 – 1 (xem `rainSoon`), `night` là độ tối của trời.
 */
export const dragonfliesLow = (soon: number, month: number, night: number): number => (month >= 4 && month <= 10 && night < 0.4 ? soon : 0);

/**
 * Cầu vồng sau mưa: vừa tạnh (`pastRain` là lượng mưa chừng mươi phút trước), nắng đã lên lại và mặt trời chưa quá cao.
 * `alt` là độ cao mặt trời quy ước (xem `env.alt`). Trả về 0 hoặc 1.
 */
export function rainbowAfter(pastRain: number, rain: number, alt: number, fog: number): number {
  return pastRain > 0.2 && rain < 0.08 && alt > 0.08 && alt < 0.85 && fog < 0.3 ? 1 : 0;
}
