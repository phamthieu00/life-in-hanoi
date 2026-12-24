/** Giờ Hà Nội = UTC+7, không có giờ mùa hè. Mọi phép tính đi qua UTC nên không phụ thuộc múi giờ của máy. */
export const HANOI_OFFSET_MS = 7 * 3600_000;
export const DAY_S = 86400;

export interface HanoiTime {
  ms: number;
  year: number;
  /** 1 – 12 */
  month: number;
  day: number;
  /** 0 = Chủ nhật … 6 = Thứ Bảy */
  dow: number;
  hour: number;
  minute: number;
  second: number;
  /** Số giây (có phần lẻ) tính từ 00:00 giờ Hà Nội. */
  secOfDay: number;
  /** Số ngày tính từ 1970-01-01 theo lịch Hà Nội. */
  dayIndex: number;
  /** Ngày thứ mấy trong năm, 1 – 366. */
  doy: number;
}

export function hanoi(ms: number): HanoiTime {
  const shifted = ms + HANOI_OFFSET_MS;
  const d = new Date(shifted);
  const dayIndex = Math.floor(shifted / 86400_000);
  const secOfDay = (shifted - dayIndex * 86400_000) / 1000;
  const year = d.getUTCFullYear();
  const doy = Math.floor((Date.UTC(year, d.getUTCMonth(), d.getUTCDate()) - Date.UTC(year, 0, 1)) / 86400_000) + 1;
  return {
    ms,
    year,
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    dow: d.getUTCDay(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    secOfDay,
    dayIndex,
    doy,
  };
}

/** Mốc thời gian (ms epoch) của một thời điểm ghi theo giờ Hà Nội. */
export function hanoiMs(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number {
  return Date.UTC(year, month - 1, day, hour, minute, second) - HANOI_OFFSET_MS;
}

/** Đầu ngày (00:00 giờ Hà Nội) của ngày chứa `ms`. */
export function startOfHanoiDay(ms: number): number {
  return Math.floor((ms + HANOI_OFFSET_MS) / 86400_000) * 86400_000 - HANOI_OFFSET_MS;
}

/** Đọc "2026-12-25T09:15", "2026-12-25 09:15:30" hoặc "09:15" (hôm nay) theo giờ Hà Nội. */
export function parseHanoi(text: string, nowMs: number): number | null {
  const full = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s_](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(text.trim());
  if (full) {
    return hanoiMs(+full[1], +full[2], +full[3], +(full[4] ?? 0), +(full[5] ?? 0), +(full[6] ?? 0));
  }
  const short = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text.trim());
  if (short) {
    return startOfHanoiDay(nowMs) + (+short[1] * 3600 + +short[2] * 60 + +(short[3] ?? 0)) * 1000;
  }
  return null;
}

/** "HH:MM" → giây trong ngày. "24:00" hợp lệ. */
export function hm(text: string): number {
  const [h, m] = text.split(':').map(Number);
  return h * 3600 + m * 60;
}

const pad = (n: number) => String(Math.floor(n)).padStart(2, '0');

export function fmtClock(secOfDay: number, withSeconds = false): string {
  const s = ((secOfDay % DAY_S) + DAY_S) % DAY_S;
  const base = `${pad(s / 3600)}:${pad((s % 3600) / 60)}`;
  return withSeconds ? `${base}:${pad(s % 60)}` : base;
}

/** "1 giờ 20 phút", "5 phút", "40 giây". */
export function fmtDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} giây`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h === 0) return `${m} phút`;
  return m === 0 ? `${h} giờ` : `${h} giờ ${m} phút`;
}

export const DOW_VI = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

export function fmtDate(t: HanoiTime): string {
  return `${DOW_VI[t.dow]}, ${pad(t.day)}/${pad(t.month)}/${t.year}`;
}
