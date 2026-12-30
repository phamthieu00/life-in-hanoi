import type { Activity } from '../config/schedule';
import { morningChores } from './routine';
import type { Segment } from './schedule';

/**
 * Số liệu của một ngày, suy ra từ lịch: ngồi máy mấy tiếng, mấy cốc cà phê, đi bao nhiêu cây số…
 * Mỗi dòng có tổng cả ngày và phần đã xong tính tới giờ đang xem.
 */
export interface DayStat {
  id: 'code' | 'coffee' | 'ride' | 'walk' | 'sport' | 'read' | 'cook' | 'sleep';
  emoji: string;
  label: string;
  unit: string;
  total: number;
  done: number;
  /** Số chữ số sau dấu phẩy khi hiển thị. */
  digits: number;
  color: string;
}

export interface StatsInput {
  dayIndex: number;
  /** Ngày không đi làm. */
  weekend: boolean;
  plan: readonly Segment[];
}

/** Dạo phố đi bộ thong thả: chừng này km mỗi giờ. */
const STROLL_KMH = 2;
/** Ngồi quán lâu hơn chừng này thì gọi thêm cốc thứ hai. */
const SECOND_CUP_AFTER = 2.5 * 3600;

const overlap = (seg: Segment, sec: number) => Math.min(Math.max(sec - seg.start, 0), seg.end - seg.start);

/** Những lúc uống cà phê trong ngày (giây trong ngày): cốc buổi sáng, mỗi buổi làm một cốc, và ở quán. */
export function coffeeTimes(input: StatsInput): number[] {
  const { plan, dayIndex, weekend } = input;
  const out: number[] = [];
  const mornings = plan.filter((s) => s.activity === 'morning');
  const last = mornings[mornings.length - 1];
  // Buổi sáng trước giờ tập chỉ kịp đánh răng; cà phê pha ở buổi sáng sau cùng.
  if (last && morningChores(dayIndex, false).includes('coffee')) out.push((last.start + last.end) / 2);
  for (const s of plan) {
    const length = s.end - s.start;
    if (s.activity === 'work') out.push(s.start + length * 0.3);
    else if (s.activity === 'cafe') {
      out.push(s.start + 5 * 60);
      if (length >= SECOND_CUP_AFTER) out.push(s.start + length * 0.6);
    } else if (s.activity === 'relax' && weekend && length >= 3 * 3600) out.push(s.start + length * 0.5);
  }
  return out.sort((a, b) => a - b);
}

/**
 * Số liệu của ngày tại giây `sec`. `km` trả về quãng đường của một chặng đi lại (xem `tripKm` trong `src/world/trips.ts`).
 * Dòng nào cả ngày bằng 0 thì bỏ.
 */
export function dayStats(input: StatsInput, sec: number, km: (seg: Segment) => number): DayStat[] {
  const { plan, weekend } = input;
  const hours = (...list: Activity[]) => {
    let total = 0;
    let done = 0;
    for (const s of plan) {
      if (!list.includes(s.activity)) continue;
      total += s.end - s.start;
      done += overlap(s, sec);
    }
    return { total, done };
  };
  const distance = (...list: Activity[]) => {
    let total = 0;
    let done = 0;
    for (const s of plan) {
      if (!list.includes(s.activity)) continue;
      const d = s.activity === 'lakewalk' ? ((s.end - s.start) / 3600) * STROLL_KMH : km(s);
      total += d;
      done += (d * overlap(s, sec)) / (s.end - s.start);
    }
    return { total, done };
  };

  // Ngày nghỉ ra quán là ngồi viết blog, code linh tinh; tối ngày đi làm ra quán là gặp bạn.
  const code = hours('work', 'homecode', ...(weekend ? (['cafe'] as const) : []));
  const cups = coffeeTimes(input);
  const ride = distance('ride', 'roadtrip');
  const walk = distance('walk', 'lakewalk');
  const sport = hours('gym', 'badminton');
  const read = hours('read');
  const sleep = hours('sleep');
  const meals = plan.filter((s) => s.activity === 'cook');

  const all: DayStat[] = [
    { id: 'code', emoji: '💻', label: 'Ngồi máy', unit: 'giờ', total: code.total / 3600, done: code.done / 3600, digits: 1, color: '#2ec4b6' },
    { id: 'coffee', emoji: '☕', label: 'Cà phê', unit: 'cốc', total: cups.length, done: cups.filter((t) => t <= sec).length, digits: 0, color: '#b08968' },
    { id: 'ride', emoji: '🛵', label: 'Đi xe máy', unit: 'km', total: ride.total, done: ride.done, digits: 1, color: '#ff6b6b' },
    { id: 'walk', emoji: '🚶', label: 'Đi bộ', unit: 'km', total: walk.total, done: walk.done, digits: 1, color: '#ff9e80' },
    { id: 'sport', emoji: '🏋️', label: 'Vận động', unit: 'phút', total: sport.total / 60, done: sport.done / 60, digits: 0, color: '#f94f8a' },
    { id: 'read', emoji: '📖', label: 'Đọc sách', unit: 'phút', total: read.total / 60, done: read.done / 60, digits: 0, color: '#4895ef' },
    { id: 'cook', emoji: '🍳', label: 'Tự nấu', unit: 'bữa', total: meals.length, done: meals.filter((s) => s.end <= sec).length, digits: 0, color: '#f4a261' },
    { id: 'sleep', emoji: '😴', label: 'Ngủ', unit: 'giờ', total: sleep.total / 3600, done: sleep.done / 3600, digits: 1, color: '#5b6ee1' },
  ];
  return all.filter((s) => s.total > 0);
}

/** Số viết kiểu Việt: dấu phẩy thập phân, bỏ ",0" thừa. */
export function fmtStat(value: number, digits: number): string {
  const text = value.toFixed(digits);
  return (digits > 0 ? text.replace(/\.0+$/, '') : text).replace('.', ',');
}
