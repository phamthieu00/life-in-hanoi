import { ACT_META, QUE, QUE_DAYS, type Activity, type Row, type Scene, type Spot } from '../config/schedule';
import { lunarToSolar } from './holidays';
import { hash2 } from './rng';
import { isWorkday } from './routine';
import type { Segment } from './schedule';
import { DAY_S, hm } from './time';

/**
 * Lịch về quê dịp Tết Dương lịch và Tết Nguyên đán.
 * Đi sáng ngày nghỉ đầu của đợt nghỉ liền nhau, lên lại chiều ngày nghỉ cuối. Khung giờ nằm ở `QUE_DAYS` trong config.
 */

const MIN = 60;
const DAY_MS = 86_400_000;
/** Đoạn ngắn hơn chừng này (còn thừa khi cắt khung ngày) thì nhập vào đoạn trước. */
const SLIVER = 15 * MIN;
/** Đón giao thừa xong thì đi ngủ lúc này. */
export const AFTER_MIDNIGHT = 20 * MIN;

const yearOf = (day: number) => new Date(day * DAY_MS).getUTCFullYear();
const jan1 = (year: number) => Date.UTC(year, 0, 1) / DAY_MS;

/** Mùng 1 Tết Nguyên đán hoặc ngày 1/1. */
export function newYearKind(day: number): 'am' | 'duong' | null {
  const year = yearOf(day);
  if (day === jan1(year)) return 'duong';
  return day === lunarToSolar(1, 1, year) ? 'am' : null;
}

/** Đêm nay là giao thừa (31/12 hoặc đêm cuối năm Âm lịch). */
export const isNewYearEve = (day: number): boolean => newYearKind(day + 1) !== null;

export interface QueTrip {
  /** Ngày đi và ngày lên lại (chỉ số ngày). */
  first: number;
  last: number;
  kind: 'am' | 'duong';
  /** Ngày 1/1 hoặc mùng 1. */
  newYear: number;
}

/** Chuyến về quê chứa ngày này, hoặc null. */
export function tripOf(day: number): QueTrip | null {
  if (!QUE.enabled || isWorkday(day)) return null;
  let first = day;
  let last = day;
  while (!isWorkday(first - 1)) first--;
  while (!isWorkday(last + 1)) last++;
  for (let d = first; d <= last; d++) {
    const kind = newYearKind(d);
    if (kind) return { first, last, kind, newYear: d };
  }
  return null;
}

/** Ép xem một ngày ở quê: đúng dịp Tết thì theo chuyến đi thật, không thì coi như đang ở giữa một đợt nghỉ dài. */
export function pretendTrip(day: number): QueTrip {
  const real = tripOf(day);
  if (real) return real;
  const eve = newYearKind(day + 1);
  return { first: day - 1, last: day + 1, kind: eve ?? newYearKind(day) ?? 'duong', newYear: eve ? day + 1 : newYearKind(day) ? day : day - 30 };
}

const seg = (start: number, end: number, activity: Activity, scene: Scene = ACT_META[activity].scene, from?: Spot, to?: Spot): Segment => ({ start, end, activity, scene, from, to });

const minutes = (day: number, salt: number, lo: number, hi: number) => (lo + Math.floor(hash2(day, salt) * (hi - lo + 1))) * MIN;

/** Khung một ngày trọn vẹn ở quê, các mốc giờ xê dịch vài phút mỗi hôm. */
function fullDay(day: number, rows: Row[]): Segment[] {
  const plan = rows.map(([a, b, activity]) => seg(hm(a), hm(b), activity, 'que'));
  for (let i = 1; i < plan.length; i++) {
    plan[i].start += minutes(day, 331 + i, -8, 8);
    plan[i - 1].end = plan[i].start;
  }
  return plan;
}

const clip = (plan: Segment[], from: number, to: number): Segment[] =>
  plan.filter((s) => s.end > from && s.start < to).map((s) => ({ ...s, start: Math.max(s.start, from), end: Math.min(s.end, to) }));

/** Gộp hai đoạn liền nhau cùng việc cùng cảnh, và nhập các mẩu quá ngắn vào đoạn trước. */
function tidy(plan: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const s of plan) {
    const prev = out[out.length - 1];
    const same = prev && prev.activity === s.activity && prev.scene === s.scene;
    if (prev && !prev.to && !s.to && (same || s.end - s.start < SLIVER)) prev.end = s.end;
    else out.push({ ...s });
  }
  return out;
}

function template(day: number, trip: QueTrip): Row[] {
  const d = day - trip.newYear;
  if (d === -1) return trip.kind === 'am' ? QUE_DAYS.tetEve : QUE_DAYS.quietEve;
  if (trip.kind === 'duong' || d >= 3) return QUE_DAYS.quiet;
  return d < 0 ? QUE_DAYS.beforeTet : QUE_DAYS.newYear;
}

/**
 * Lịch một ngày của chuyến về quê. `back` là giờ về tới phòng trọ nếu hôm nay lên lại Hà Nội:
 * phần còn lại của buổi tối do `schedule.ts` nối vào.
 */
export function queDay(day: number, trip: QueTrip): { plan: Segment[]; back: number | null } {
  const ride = QUE.hours * 3600;
  const away = fullDay(day, template(day, trip));
  let plan: Segment[] = [];
  let from = 0;
  if (day === trip.first) {
    const go = hm(QUE.go) + minutes(day, 347, -6, 8);
    const arrive = go + ride;
    from = arrive + 40 * MIN;
    plan = [seg(0, go - 60 * MIN, 'sleep'), seg(go - 60 * MIN, go, 'morning'), seg(go, arrive, 'roadtrip', undefined, 'home', 'que'), seg(arrive, from, 'quetea')];
  }
  if (day !== trip.last) return { plan: tidy([...plan, ...clip(away, from, DAY_S)]), back: null };

  const leave = hm(trip.first === trip.last ? QUE.backSameDay : QUE.back) + minutes(day, 349, -6, 8);
  const back = leave + ride;
  return { plan: [...tidy([...plan, ...clip(away, from, leave)]), seg(leave, back, 'roadtrip', undefined, 'que', 'home')], back };
}
