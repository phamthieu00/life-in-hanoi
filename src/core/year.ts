import type { Activity } from '../config/schedule';
import { isWorkday } from './routine';
import { planDay, type Segment, type WeekendMode } from './schedule';
import { dayStats, type DayStat } from './stats';
import { DAY_S, HANOI_OFFSET_MS, hanoi, hanoiMs } from './time';

/**
 * Tổng kết năm: cộng dồn số liệu từng ngày (xem `stats.ts`) từ mùng 1 tháng 1 tới hết ngày đang xem.
 * Mọi con số đều suy ra từ lịch, nên xem lại lúc nào cũng ra cùng kết quả.
 */
export interface YearLine {
  id: string;
  emoji: string;
  /** Con số đã viết sẵn kiểu Việt, ví dụ "1.234" hoặc "7,2". */
  value: string;
  label: string;
  /** Dòng nhỏ bên dưới, có thể rỗng. */
  note: string;
}

export interface YearSummary {
  year: number;
  /** Số ngày đã tính (1 → 366). */
  days: number;
  /** Ngày cuối cùng được tính là ngày cuối năm. */
  complete: boolean;
  lines: YearLine[];
}

/** Đường bộ Hà Nội – TP. Hồ Chí Minh, để so cho dễ hình dung. */
const NORTH_SOUTH_KM = 1700;

/** Số nguyên viết kiểu Việt: dấu chấm ngăn hàng nghìn. */
export const fmtCount = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Một chữ số thập phân, dấu phẩy, bỏ ",0". */
const fmtOne = (n: number): string => {
  const whole = Math.floor(n + 0.05);
  const tenth = Math.round((n - whole) * 10);
  return tenth > 0 && tenth < 10 ? `${fmtCount(whole)},${tenth}` : fmtCount(n);
};

const noonOf = (dayIndex: number) => dayIndex * DAY_S * 1000 - HANOI_OFFSET_MS + 12 * 3600_000;

let memo: { key: string; value: YearSummary } | null = null;

/**
 * Tổng kết từ đầu năm tới hết ngày `dayIndex`. `km` trả về quãng đường của một chặng đi lại (xem `tripKm`).
 * Kết quả của lần gọi gần nhất được giữ lại, vì bảng tổng kết vẽ lại mỗi giây.
 */
export function yearSoFar(dayIndex: number, km: (seg: Segment) => number, mode: WeekendMode = 'auto'): YearSummary {
  const key = `${dayIndex}|${mode}`;
  if (memo?.key === key) return memo.value;
  const { year } = hanoi(noonOf(dayIndex));
  const first = hanoi(hanoiMs(year, 1, 1, 12)).dayIndex;
  const last = hanoi(hanoiMs(year, 12, 31, 12)).dayIndex;

  const sum: Partial<Record<DayStat['id'], number>> = {};
  const count: Partial<Record<Activity, number>> = {};
  let workdays = 0;
  let queDays = 0;
  for (let day = first; day <= dayIndex; day++) {
    const plan = planDay(day, mode);
    const weekend = !isWorkday(day);
    if (!weekend) workdays++;
    if (plan.some((s) => s.scene === 'que')) queDays++;
    for (const s of dayStats({ dayIndex: day, weekend, plan }, DAY_S, km)) sum[s.id] = (sum[s.id] ?? 0) + s.total;
    // Mỗi loại hoạt động tính một lần mỗi ngày (một buổi làm chia hai nửa vẫn là một ngày đi làm).
    for (const activity of new Set(plan.map((s) => s.activity))) count[activity] = (count[activity] ?? 0) + 1;
  }
  const days = dayIndex - first + 1;
  const n = (activity: Activity) => count[activity] ?? 0;
  const ride = sum.ride ?? 0;
  const eatOut = n('lunch') + n('dinnerout');

  const all: (YearLine & { show: boolean })[] = [
    { id: 'code', emoji: '💻', value: fmtCount(sum.code ?? 0), label: 'giờ ngồi máy', note: `${fmtCount(workdays)} ngày đi làm`, show: true },
    { id: 'coffee', emoji: '☕', value: fmtCount(sum.coffee ?? 0), label: 'cốc cà phê', note: `${fmtCount(n('cafe'))} lần ra quán`, show: true },
    { id: 'ride', emoji: '🛵', value: fmtCount(ride), label: 'km xe máy', note: ride >= NORTH_SOUTH_KM / 2 ? `bằng ${fmtOne(ride / NORTH_SOUTH_KM)} lần Hà Nội – Sài Gòn` : '', show: true },
    { id: 'walk', emoji: '🚶', value: fmtCount(sum.walk ?? 0), label: 'km đi bộ', note: `${fmtCount(n('lakewalk'))} tối dạo Hồ Gươm`, show: (sum.walk ?? 0) >= 1 },
    { id: 'sport', emoji: '🏋️', value: fmtCount(n('gym')), label: 'buổi tập gym', note: `${fmtCount(n('badminton'))} sáng đánh cầu lông`, show: n('gym') + n('badminton') > 0 },
    { id: 'meals', emoji: '🍜', value: fmtCount(eatOut), label: 'bữa ăn quán', note: `${fmtCount(n('bento'))} hộp cơm, ${fmtCount(sum.cook ?? 0)} bữa tự nấu`, show: true },
    { id: 'beer', emoji: '🍻', value: fmtCount(n('beer')), label: 'tối bia với bạn', note: '', show: n('beer') > 0 },
    { id: 'read', emoji: '📖', value: fmtCount((sum.read ?? 0) / 60), label: 'giờ đọc sách', note: '', show: (sum.read ?? 0) >= 60 },
    { id: 'que', emoji: '🏡', value: fmtCount(queDays), label: 'ngày ở quê', note: '', show: queDays > 0 },
    { id: 'sleep', emoji: '😴', value: fmtOne((sum.sleep ?? 0) / days), label: 'giờ ngủ mỗi đêm', note: 'tính trung bình', show: true },
  ];
  const value: YearSummary = {
    year,
    days,
    complete: dayIndex >= last,
    lines: all.filter((line) => line.show).map(({ show: _show, ...line }) => line),
  };
  memo = { key, value };
  return value;
}
