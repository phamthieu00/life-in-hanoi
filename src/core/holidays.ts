import { EXTRA_DAYS_OFF, WORK_ON } from '../config/holidays';

/**
 * Ngày nghỉ lễ Việt Nam. Theo Điều 112 Bộ luật Lao động 2019 và Nghị quyết 28/2026/QH16 (thêm ngày 24/11).
 * Tết nghỉ 2 ngày cuối năm cũ và 3 ngày đầu năm mới, giống phương án của công chức năm 2027.
 * Mọi ngày đều là "chỉ số ngày" tính từ 01/01/1970.
 */
const DAY_MS = 86_400_000;
const TZ = 7;

const index = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
/** 0 = Chủ nhật. 1970-01-01 là thứ Năm. */
const dowOf = (day: number) => (((day + 4) % 7) + 7) % 7;
const isWeekendDay = (day: number) => dowOf(day) === 0 || dowOf(day) === 6;

// Âm lịch Việt Nam, theo thuật toán của Hồ Ngọc Đức (múi giờ UTC+7).
const RAD = Math.PI / 180;
/** Số ngày Julius của 01/01/1970. */
const JD_EPOCH = 2440588;

/** Ngày (số Julius) có điểm sóc thứ k kể từ 01/1900. */
function newMoon(k: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  let jd = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  jd += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * RAD);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let c = (0.1734 - 0.000393 * T) * Math.sin(M * RAD) + 0.0021 * Math.sin(2 * RAD * M);
  c += -0.4068 * Math.sin(Mpr * RAD) + 0.0161 * Math.sin(2 * RAD * Mpr) - 0.0004 * Math.sin(3 * RAD * Mpr);
  c += 0.0104 * Math.sin(2 * RAD * F) - 0.0051 * Math.sin((M + Mpr) * RAD) - 0.0074 * Math.sin((M - Mpr) * RAD);
  c += 0.0004 * Math.sin((2 * F + M) * RAD) - 0.0004 * Math.sin((2 * F - M) * RAD) - 0.0006 * Math.sin((2 * F + Mpr) * RAD);
  c += 0.001 * Math.sin((2 * F - Mpr) * RAD) + 0.0005 * Math.sin((2 * Mpr + M) * RAD);
  const dt = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return Math.floor(jd + c - dt + 0.5 + TZ / 24);
}

/** Cung hoàng đạo (0 – 11) của mặt trời lúc nửa đêm, dùng để tìm trung khí. */
function sunSector(jd: number): number {
  const T = (jd - 2451545.5 - TZ / 24) / 36525;
  const T2 = T * T;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(RAD * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(2 * RAD * M) + 0.00029 * Math.sin(3 * RAD * M);
  const L = (((L0 + DL) % 360) + 360) % 360;
  return Math.floor(L / 30);
}

/** Ngày bắt đầu tháng 11 âm lịch của năm dương `y` (tháng chứa đông chí). */
function month11(y: number): number {
  const off = index(y, 12, 31) + JD_EPOCH - 2415021;
  const k = Math.floor(off / 29.530588853);
  const nm = newMoon(k);
  return sunSector(nm) >= 9 ? newMoon(k - 1) : nm;
}

/** Vị trí tháng nhuận sau tháng 11: tháng đầu tiên không có trung khí. */
function leapOffset(a11: number): number {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let i = 1;
  let arc = sunSector(newMoon(k + i));
  let last: number;
  do {
    last = arc;
    i++;
    arc = sunSector(newMoon(k + i));
  } while (arc !== last && i < 14);
  return i - 1;
}

/** Ngày âm (không tính tháng nhuận) của năm âm `year` → chỉ số ngày dương lịch. */
export function lunarToSolar(day: number, month: number, year: number): number {
  const a11 = month11(month < 11 ? year - 1 : year);
  const b11 = month11(month < 11 ? year : year + 1);
  const k = Math.floor(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  let off = month - 11;
  if (off < 0) off += 12;
  if (b11 - a11 > 365) {
    const leapOff = leapOffset(a11);
    if (off >= leapOff) off += 1;
  }
  return newMoon(k + off) + day - 1 - JD_EPOCH;
}

export interface LunarDate {
  day: number;
  /** 1 – 12 */
  month: number;
  /** Năm âm lịch (đổi vào mùng 1 Tết, không phải 1/1). */
  year: number;
  /** Tháng nhuận. */
  leap: boolean;
}

/** Chỉ số ngày dương lịch → ngày âm lịch. Phép ngược của `lunarToSolar`. */
export function solarToLunar(dayIndex: number): LunarDate {
  const jd = dayIndex + JD_EPOCH;
  const solarYear = new Date(dayIndex * DAY_MS).getUTCFullYear();
  const k = Math.floor((jd - 2415021.076998695) / 29.530588853);
  let monthStart = newMoon(k + 1);
  if (monthStart > jd) monthStart = newMoon(k);
  let a11 = month11(solarYear);
  let b11 = a11;
  let year: number;
  if (a11 >= monthStart) {
    year = solarYear;
    a11 = month11(solarYear - 1);
  } else {
    year = solarYear + 1;
    b11 = month11(solarYear + 1);
  }
  const diff = Math.floor((monthStart - a11) / 29);
  let leap = false;
  let month = diff + 11;
  if (b11 - a11 > 365) {
    const leapOff = leapOffset(a11);
    if (diff >= leapOff) {
      month = diff + 10;
      leap = diff === leapOff;
    }
  }
  if (month > 12) month -= 12;
  if (month >= 11 && diff < 4) year -= 1;
  return { day: jd - monthStart + 1, month, year, leap };
}

/** Quốc khánh nghỉ thêm một ngày liền kề: chọn ngày giúp nối liền với cuối tuần. */
function nationalDayPair(y: number): number {
  const sep2 = index(y, 9, 2);
  const dow = dowOf(sep2);
  // Thứ Ba, thứ Sáu, thứ Bảy: lấy 01/09; còn lại lấy 03/09.
  return dow === 2 || dow === 5 || dow === 6 ? sep2 - 1 : sep2 + 1;
}

function buildYear(y: number): Map<number, string> {
  const tet = lunarToSolar(1, 1, y);
  const holidays: [number, string][] = [
    [index(y, 1, 1), 'Tết Dương lịch'],
    ...[-2, -1, 0, 1, 2].map((d): [number, string] => [tet + d, 'Tết Nguyên đán']),
    [lunarToSolar(10, 3, y), 'Giỗ Tổ Hùng Vương'],
    [index(y, 4, 30), 'Ngày Giải phóng 30/4'],
    [index(y, 5, 1), 'Quốc tế Lao động 1/5'],
    [index(y, 9, 2), 'Quốc khánh 2/9'],
    [nationalDayPair(y), 'Quốc khánh 2/9'],
  ];
  if (y >= 2026) holidays.push([index(y, 11, 24), 'Ngày Văn hóa Việt Nam 24/11']);
  holidays.sort((a, b) => a[0] - b[0]);

  const map = new Map<number, string>(holidays);
  // Ngày lễ trùng cuối tuần thì nghỉ bù vào ngày làm việc kế tiếp.
  for (const [day, name] of holidays) {
    if (!isWeekendDay(day)) continue;
    let next = day + 1;
    while (isWeekendDay(next) || map.has(next)) next++;
    map.set(next, `Nghỉ bù ${name}`);
  }
  return map;
}

const parseDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return index(y, m, d);
};
const extra = new Map(Object.entries(EXTRA_DAYS_OFF).map(([date, name]) => [parseDay(date), name]));
const workOn = new Set(WORK_ON.map(parseDay));
const years = new Map<number, Map<number, string>>();

/** Tên ngày nghỉ lễ của một ngày, hoặc null nếu không phải ngày lễ. */
export function holidayName(day: number): string | null {
  if (workOn.has(day)) return null;
  const y = new Date(day * DAY_MS).getUTCFullYear();
  let map = years.get(y);
  if (!map) years.set(y, (map = buildYear(y)));
  return extra.get(day) ?? map.get(day) ?? null;
}
