import { lunarToSolar } from './holidays';
import { hanoi, type HanoiTime } from './time';

/** Mùa lễ hội đang trang trí: Giáng sinh, Tết Nguyên đán, Trung Thu, hoặc cờ hoa các ngày lễ lớn. */
export type Season = 'noel' | 'tet' | 'trungthu' | 'cohoa';
const SEASONS: readonly Season[] = ['noel', 'tet', 'trungthu', 'cohoa'];
/** Giá trị ép qua địa chỉ trang: `?season=noel|tet|trungthu|cohoa|none`. */
export type SeasonOverride = Season | 'none';

/** Noel: từ ngày 1 đến hết ngày 26 tháng 12. */
const NOEL_MONTH = 12;
const NOEL_LAST_DAY = 26;

/** Tết: từ 7 ngày trước mùng 1 đến hết 7 ngày sau mùng 1. */
export const TET_DAYS_BEFORE = 7;
export const TET_DAYS_AFTER = 7;

/** Trung Thu: từ 7 ngày trước đến hết ngày rằm tháng 8 âm lịch. */
export const TRUNGTHU_DAYS_BEFORE = 7;

const fullMoons = new Map<number, number>();
/** Ngày rằm tháng 8 âm lịch của năm; nhớ lại vì `seasonAt` được hỏi mỗi khung hình. */
function fullMoonDay(year: number): number {
  let day = fullMoons.get(year);
  if (day === undefined) fullMoons.set(year, (day = lunarToSolar(15, 8, year)));
  return day;
}

/** Các đợt treo cờ hoa: [tháng, ngày] đầu, [tháng, ngày] cuối, chữ trên băng rôn. */
const FLAG_DAYS: readonly (readonly [from: readonly [number, number], to: readonly [number, number], text: string])[] = [
  [[4, 29], [5, 1], 'MỪNG NGÀY THỐNG NHẤT 30/4'],
  [[8, 30], [9, 3], 'MỪNG QUỐC KHÁNH 2/9'],
  [[10, 9], [10, 10], 'MỪNG GIẢI PHÓNG THỦ ĐÔ 10/10'],
];

function flagDays(t: HanoiTime): string | null {
  const n = t.month * 100 + t.day;
  return FLAG_DAYS.find(([a, b]) => n >= a[0] * 100 + a[1] && n <= b[0] * 100 + b[1])?.[2] ?? null;
}

/** Chữ trên băng rôn cờ hoa tại thời điểm `ms`. Ngoài các đợt trên (khi ép `?season=cohoa`) thì dùng câu của Quốc khánh. */
export const flagText = (ms: number): string => flagDays(hanoi(ms)) ?? FLAG_DAYS[1][2];

/** Mỗi lần bắn pháo hoa kéo dài bấy nhiêu giây (giao thừa thì tính từ 00:00). */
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
  // Cờ hoa thắng nếu trùng Trung Thu (ví dụ 10/10).
  if (flagDays(t)) return 'cohoa';
  if (t.month >= 8 && t.month <= 10) {
    const full = fullMoonDay(t.year);
    if (t.dayIndex >= full - TRUNGTHU_DAYS_BEFORE && t.dayIndex <= full) return 'trungthu';
  }
  return null;
}

/** Đang là phút giao thừa: khoảng 15 phút đầu tiên của ngày mùng 1 Tết. */
export function isTetMidnight(ms: number): boolean {
  const t = hanoi(ms);
  return t.secOfDay < FIREWORKS_SECONDS && TET_DAY_INDEX.includes(t.dayIndex);
}

/** Đọc `?season=` từ chuỗi truy vấn. Giá trị lạ thì bỏ qua (trả về null). */
export function parseSeasonOverride(search: string): SeasonOverride | null {
  const v = new URLSearchParams(search).get('season')?.trim().toLowerCase();
  return v === 'none' ? v : (SEASONS.find((s) => s === v) ?? null);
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

export type FireworkKey = 'tet' | 'duonglich' | 'thongnhat' | 'quockhanh' | 'thudo';

/** Một dịp bắn pháo hoa. */
export interface Firework {
  key: FireworkKey;
  /** Giây trong ngày lúc bắt đầu bắn. */
  start: number;
  greeting: string;
}

const NIGHT_SHOW = 21 * 3600;

/** Các dịp cố định theo Dương lịch: [tháng, ngày, giờ bắn]. Tết Nguyên đán lấy theo bảng `TET_DATES`. */
const SHOWS: readonly (readonly [month: number, day: number, start: number, key: FireworkKey, greeting: (year: number) => string])[] = [
  [1, 1, 0, 'duonglich', (year) => `Chúc mừng năm mới ${year}!`],
  [4, 30, NIGHT_SHOW, 'thongnhat', () => 'Mừng ngày Thống nhất 30/4!'],
  [9, 2, NIGHT_SHOW, 'quockhanh', () => 'Mừng Quốc khánh 2/9!'],
  [10, 10, NIGHT_SHOW, 'thudo', () => 'Mừng Giải phóng Thủ đô 10/10!'],
];

const TET_SHOW: Firework = { key: 'tet', start: 0, greeting: 'Chúc mừng năm mới!' };

/** Pháo hoa của ngày này (giờ Hà Nội), hoặc null. */
export function fireworksOn(t: HanoiTime): Firework | null {
  if (TET_DAY_INDEX.includes(t.dayIndex)) return TET_SHOW;
  const show = SHOWS.find(([month, day]) => t.month === month && t.day === day);
  return show ? { key: show[3], start: show[2], greeting: show[4](t.year) } : null;
}

/** Pháo hoa buổi tối của ngày này (30/4, 2/9, 10/10), hoặc null. `day` là chỉ số ngày. */
export function nightShow(day: number): Firework | null {
  const show = fireworksOn(hanoi(day * 86400_000));
  return show && show.start > 0 ? show : null;
}

/** Đang bắn pháo hoa dịp nào, null nếu không bắn. Khi ép `?season=tet` thì 15 phút đầu của ngày nào cũng bắn, để xem thử. */
export function fireworksAt(ms: number): Firework | null {
  const t = hanoi(ms);
  const o = seasonOverride();
  if (o === 'none') return null;
  const show = o === 'tet' ? TET_SHOW : fireworksOn(t);
  return show && t.secOfDay >= show.start && t.secOfDay < show.start + FIREWORKS_SECONDS ? show : null;
}
