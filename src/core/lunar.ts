import { holidayName, lunarToSolar, solarToLunar, type LunarDate } from './holidays';

const DAY_MS = 86_400_000;
const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];

/** Tên can chi của một năm âm lịch: 2026 → "Bính Ngọ". */
export const canChi = (lunarYear: number): string => `${CAN[(((lunarYear + 6) % 10) + 10) % 10]} ${CHI[(((lunarYear + 8) % 12) + 12) % 12]}`;

const monthName = (m: number): string => (m === 1 ? 'Giêng' : m === 12 ? 'Chạp' : String(m));

/** Cách đọc quen tai: "mùng 3 tháng Giêng", "rằm tháng 8", "23 tháng Chạp", "12 tháng 6 nhuận". */
export function lunarLabel(l: LunarDate): string {
  const day = l.day === 15 ? 'rằm' : l.day <= 10 ? `mùng ${l.day}` : String(l.day);
  return `${day} tháng ${monthName(l.month)}${l.leap ? ' nhuận' : ''}`;
}

/** Dòng âm lịch trên thẻ đồng hồ: "22 tháng 11 · Bính Ngọ". */
export function lunarLine(dayIndex: number): string {
  const l = solarToLunar(dayIndex);
  return `${lunarLabel(l)} · ${canChi(l.year)}`;
}

export interface Occasion {
  emoji: string;
  name: string;
  /** Chỉ số ngày dương lịch. */
  day: number;
}

const solar = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / DAY_MS;

/** Những dịp đáng đếm ngược trong một năm dương lịch, theo thứ tự thời gian. */
export function occasionsOf(year: number): Occasion[] {
  const list: Occasion[] = [
    { emoji: '🎆', name: 'Tết Dương lịch', day: solar(year, 1, 1) },
    { emoji: '🧧', name: 'Tết Nguyên đán', day: lunarToSolar(1, 1, year) },
    { emoji: '🏮', name: 'Rằm tháng Giêng', day: lunarToSolar(15, 1, year) },
    { emoji: '🙏', name: 'Giỗ Tổ Hùng Vương', day: lunarToSolar(10, 3, year) },
    { emoji: '🇻🇳', name: 'Ngày Giải phóng 30/4', day: solar(year, 4, 30) },
    { emoji: '🍡', name: 'Tết Đoan Ngọ', day: lunarToSolar(5, 5, year) },
    { emoji: '🇻🇳', name: 'Quốc khánh 2/9', day: solar(year, 9, 2) },
    { emoji: '🥮', name: 'Tết Trung Thu', day: lunarToSolar(15, 8, year) },
    { emoji: '🎄', name: 'Giáng sinh', day: solar(year, 12, 25) },
  ];
  return list.sort((a, b) => a.day - b.day);
}

export interface Countdown extends Occasion {
  /** Số ngày còn lại; 0 nghĩa là hôm nay. */
  left: number;
}

/**
 * Các dịp sắp tới tính từ `dayIndex`: dịp gần nhất, và Tết Nguyên đán nếu chưa nằm trong đó
 * (người Việt quanh năm vẫn hay hỏi "còn bao nhiêu ngày nữa đến Tết").
 */
export function upcoming(dayIndex: number): Countdown[] {
  const year = new Date(dayIndex * DAY_MS).getUTCFullYear();
  const ahead = [...occasionsOf(year), ...occasionsOf(year + 1)].filter((o) => o.day >= dayIndex).map((o) => ({ ...o, left: o.day - dayIndex }));
  const out = ahead.slice(0, 1);
  const tet = ahead.find((o) => o.name === 'Tết Nguyên đán');
  if (tet && tet !== out[0]) out.push(tet);
  return out;
}

/** "hôm nay", "ngày mai", "còn 38 ngày". */
export const leftLabel = (left: number): string => (left === 0 ? 'hôm nay' : left === 1 ? 'ngày mai' : `còn ${left} ngày`);

/** Một tờ lịch blốc treo tường. */
export interface CalendarPage {
  /** "THÁNG 12 · 2026". */
  head: string;
  day: number;
  /** "THỨ TƯ", "CHỦ NHẬT". */
  weekday: string;
  /** Ngày âm, và dòng "tháng Một · năm Bính Ngọ". */
  lunarDay: number;
  lunarLine: string;
  /** Chủ nhật và ngày lễ in màu đỏ. */
  red: boolean;
  /** Tên ngày lễ hoặc dịp đáng nhớ của hôm nay, rỗng nếu là ngày thường. */
  note: string;
}

const WEEKDAYS = ['CHỦ NHẬT', 'THỨ HAI', 'THỨ BA', 'THỨ TƯ', 'THỨ NĂM', 'THỨ SÁU', 'THỨ BẢY'];

/** Tờ lịch của một ngày (chỉ số ngày dương lịch tính từ 1970). */
export function calendarPage(dayIndex: number): CalendarPage {
  const d = new Date(dayIndex * DAY_MS);
  const l = solarToLunar(dayIndex);
  const holiday = holidayName(dayIndex);
  const occasion = occasionsOf(d.getUTCFullYear()).find((o) => o.day === dayIndex);
  return {
    head: `THÁNG ${d.getUTCMonth() + 1} · ${d.getUTCFullYear()}`,
    day: d.getUTCDate(),
    weekday: WEEKDAYS[d.getUTCDay()],
    lunarDay: l.day,
    lunarLine: `tháng ${monthName(l.month)}${l.leap ? ' nhuận' : ''} · năm ${canChi(l.year)}`,
    red: d.getUTCDay() === 0 || holiday !== null,
    note: holiday ?? occasion?.name ?? '',
  };
}
