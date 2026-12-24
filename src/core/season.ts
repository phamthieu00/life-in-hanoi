import { hanoi } from './time';

/** Mùa lễ hội đang trang trí: Giáng sinh hoặc Tết Nguyên đán. */
export type Season = 'noel' | 'tet';
/** Giá trị ép qua địa chỉ trang: `?season=noel|tet|none`. */
export type SeasonOverride = Season | 'none';

/** Noel: từ ngày 1 đến hết ngày 26 tháng 12. */
const NOEL_MONTH = 12;
const NOEL_LAST_DAY = 26;

/** Tết: từ 7 ngày trước mùng 1 đến hết 7 ngày sau mùng 1. */
export const TET_DAYS_BEFORE = 7;
export const TET_DAYS_AFTER = 7;

/** Pháo hoa giao thừa kéo dài bấy nhiêu giây kể từ 00:00 mùng 1. */
export const FIREWORKS_SECONDS = 15 * 60;

/**
 * Ngày mùng 1 Tết Nguyên đán theo lịch Việt Nam (dương lịch: năm, tháng, ngày).
 * Ngoài bảng này thì coi như không có Tết.
 */
export const TET_DATES: readonly (readonly [number, number, number])[] = [
  [2025, 1, 29],
  [2026, 2, 17],
  [2027, 2, 6],
  [2028, 1, 26],
  [2029, 2, 13],
  // Năm 2030 Việt Nam đón Tết sớm hơn Trung Quốc một ngày (02/02 so với 03/02) vì lệch múi giờ lúc sóc.
  // Khá chắc nhưng chưa đối chiếu với lịch chính thức, cần kiểm tra lại khi tới gần.
  [2030, 2, 2],
  [2031, 1, 23],
  [2032, 2, 11],
  [2033, 1, 31],
  [2034, 2, 19],
  [2035, 2, 8],
];

/** Số ngày tính từ 1970-01-01 (cùng thang với `HanoiTime.dayIndex`) của từng mùng 1 Tết. */
const TET_DAY_INDEX = TET_DATES.map(([y, m, d]) => Date.UTC(y, m - 1, d) / 86400_000);

/** Mùa lễ hội tại thời điểm `ms`, tính theo ngày giờ Hà Nội. Không phụ thuộc múi giờ của máy. */
export function seasonAt(ms: number): Season | null {
  const t = hanoi(ms);
  for (const tet of TET_DAY_INDEX) {
    if (t.dayIndex >= tet - TET_DAYS_BEFORE && t.dayIndex <= tet + TET_DAYS_AFTER) return 'tet';
  }
  if (t.month === NOEL_MONTH && t.day <= NOEL_LAST_DAY) return 'noel';
  return null;
}

/** Đang là phút giao thừa: khoảng 15 phút đầu tiên của ngày mùng 1 Tết. */
export function isTetMidnight(ms: number): boolean {
  const t = hanoi(ms);
  return t.secOfDay < FIREWORKS_SECONDS && TET_DAY_INDEX.includes(t.dayIndex);
}

/** Đọc `?season=noel|tet|none` từ chuỗi truy vấn. Giá trị lạ thì bỏ qua (trả về null). */
export function parseSeasonOverride(search: string): SeasonOverride | null {
  const v = new URLSearchParams(search).get('season')?.trim().toLowerCase();
  return v === 'noel' || v === 'tet' || v === 'none' ? v : null;
}

let override: SeasonOverride | null | undefined;

/** Giá trị ép mùa của trang hiện tại (đọc một lần từ địa chỉ trang). */
export function seasonOverride(): SeasonOverride | null {
  if (override === undefined) override = typeof window === 'undefined' ? null : parseSeasonOverride(window.location.search);
  return override;
}

/** Mùa đang được trang trí: ưu tiên `?season=`, nếu không thì theo ngày mô phỏng. */
export function activeSeason(ms: number): Season | null {
  const o = seasonOverride();
  if (o) return o === 'none' ? null : o;
  return seasonAt(ms);
}

/** Có bắn pháo hoa lúc này không. Khi ép `?season=tet` thì 15 phút đầu của ngày nào cũng bắn, để xem thử. */
export function fireworksAt(ms: number): boolean {
  const o = seasonOverride();
  if (o === 'tet') return hanoi(ms).secOfDay < FIREWORKS_SECONDS;
  if (o) return false;
  return isTetMidnight(ms);
}
