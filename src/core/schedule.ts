import {
  ACT_META,
  CAFE_CHANCE,
  JITTER,
  WEEKDAY,
  WEEKEND_CAFE_AM,
  WEEKEND_CAFE_PM,
  WEEKEND_HOME,
  type Activity,
  type Row,
  type Scene,
  type Spot,
} from '../config/schedule';
import { holidayName } from './holidays';
import { hash2 } from './rng';
import { isWorkday, routineOf, type Routine } from './routine';
import { DAY_S, hanoi, hm, type HanoiTime } from './time';

export type WeekendMode = 'auto' | 'home' | 'cafe';

export interface Segment {
  /** Giây trong ngày. */
  start: number;
  end: number;
  activity: Activity;
  scene: Scene;
  from?: Spot;
  to?: Spot;
}

export interface Resolved {
  time: HanoiTime;
  /** Ngày không đi làm: thứ Bảy, Chủ nhật hoặc ngày lễ. */
  weekend: boolean;
  /** Tên ngày lễ, null nếu không phải ngày lễ. */
  holiday: string | null;
  /** Ngày nghỉ này có đi cà phê không (luôn false vào ngày đi làm). */
  cafeDay: boolean;
  /** Hôm nay tập gì, ăn gì, tối làm gì… */
  routine: Routine;
  plan: Segment[];
  index: number;
  seg: Segment;
  /** 0 → 1 trong hoạt động hiện tại. */
  progress: number;
  elapsed: number;
  remaining: number;
  next: Segment;
}

function toSegments(rows: Row[]): Segment[] {
  return rows.map(([start, end, activity, from, to]) => ({
    start: hm(start),
    end: hm(end),
    activity,
    scene: ACT_META[activity].scene,
    from,
    to,
  }));
}

const PLAN_WEEKDAY = toSegments(WEEKDAY);
const PLAN_HOME = toSegments(WEEKEND_HOME);
const PLAN_CAFE_AM = toSegments(WEEKEND_CAFE_AM);
const PLAN_CAFE_PM = toSegments(WEEKEND_CAFE_PM);

const MIN = 60;

function make(start: number, end: number, activity: Activity, from?: Spot, to?: Spot): Segment {
  return { start, end, activity, scene: ACT_META[activity].scene, from, to };
}

/** Số phút nguyên ngẫu nhiên theo ngày trong [lo, hi], đổi ra giây. */
function minutes(day: number, salt: number, lo: number, hi: number): number {
  return (lo + Math.floor(hash2(day, salt) * (hi - lo + 1))) * MIN;
}

/** Dời cả đoạn thứ `i` đi `by` giây: đoạn trước và đoạn sau co giãn theo. */
function shift(plan: Segment[], i: number, by: number) {
  plan[i].start += by;
  plan[i].end += by;
  plan[i - 1].end = plan[i].start;
  plan[i + 1].start = plan[i].end;
}

/** Từ lúc rảnh buổi tối tới giờ ngủ: code, đọc sách hoặc cả hai, rồi xem phim hay đọc sách trên giường. */
function evening(day: number, from: number, bed: number, routine: Routine): Segment[] {
  const last = bed - 30 * MIN + minutes(day, 211, -5, 5);
  const out: Segment[] = [];
  // Còn ít thời gian (về muộn) thì chỉ đọc sách cho nhẹ đầu.
  const kind = last - from < 75 * MIN ? 'read' : routine.evening;
  if (last - from >= 15 * MIN) {
    if (kind === 'both') {
      const cut = from + Math.round(((last - from) * (0.5 + 0.2 * hash2(day, 223))) / MIN) * MIN;
      out.push(make(from, cut, 'homecode'), make(cut, last, 'read'));
    } else out.push(make(from, last, kind === 'read' ? 'read' : 'homecode'));
  }
  const start = out.length ? last : from;
  // Vừa đọc sách xong thì đổi sang xem phim.
  const wind = routine.bedRead && out[out.length - 1]?.activity !== 'read' ? 'read' : 'movie';
  out.push(make(start, bed, wind), make(bed, DAY_S, 'sleep'));
  return out;
}

function workday(day: number, routine: Routine): Segment[] {
  const plan = PLAN_WEEKDAY.map((s) => ({ ...s }));
  const at = (test: (s: Segment) => boolean) => plan.findIndex(test);
  shift(plan, at((s) => s.to === 'gym'), minutes(day, 227, -2, 2));
  shift(plan, at((s) => s.from === 'gym'), minutes(day, 229, -JITTER.gym, JITTER.gym));
  shift(plan, at((s) => s.to === 'office'), minutes(day, 233, -JITTER.commute, 0));

  const lunch = plan[at((s) => s.activity === 'lunch')];
  const i = plan.indexOf(lunch);
  lunch.start = plan[i - 1].end = lunch.start + minutes(day, 239, -JITTER.lunch, JITTER.lunch);
  lunch.end = plan[i + 1].start = lunch.end + minutes(day, 241, -JITTER.lunch, JITTER.lunch);
  if (!routine.lunchOut) Object.assign(lunch, make(lunch.start, lunch.end, 'bento'));

  // Từ lúc tan làm trở đi: dựng lại theo hôm nay.
  const home = at((s) => s.from === 'office');
  const ride = plan[home].end - plan[home].start;
  const cookLength = plan[home + 1].end - plan[home + 1].start;
  const bed = plan[plan.length - 1].start - minutes(day, 251, 0, JITTER.bed);
  let t = plan[home].start + (routine.overtime ? minutes(day, 257, 40, 85) : minutes(day, 263, 0, JITTER.commute));
  plan.length = home;
  plan[home - 1].end = t;
  if (routine.eveningOut === 'dinner') {
    plan.push(make(t, (t += minutes(day, 269, 70, 90)), 'dinnerout'));
    plan.push(make(t, (t += ride), 'ride', 'office', 'home'));
  } else {
    plan.push(make(t, (t += ride), 'ride', 'office', 'home'));
    plan.push(make(t, (t += (routine.overtime ? 40 * MIN : cookLength) + minutes(day, 271, -JITTER.cook, JITTER.cook)), 'cook'));
    if (routine.eveningOut === 'cafe') {
      const hop = 10 * MIN;
      plan.push(make(t, (t += hop), 'ride', 'home', 'cafe'));
      plan.push(make(t, (t += minutes(day, 277, 85, 110)), 'cafe'));
      plan.push(make(t, (t += hop), 'ride', 'cafe', 'home'));
    }
  }
  plan.push(...evening(day, t, bed, routine));

  // Sáng nay có nấu cơm: về rửa mặt trước, nấu và ăn, rồi mới tới các việc khác.
  if (routine.morningCook) {
    const m = at((s) => s.from === 'gym') + 1;
    const { start, end } = plan[m];
    const cook = start + 10 * MIN;
    const done = cook + minutes(day, 281, 38, 48);
    plan.splice(m, 1, make(start, cook, 'morning'), make(cook, done, 'cook'), make(done, end, 'morning'));
  }
  return plan;
}

function dayOff(day: number, base: Segment[], routine: Routine): Segment[] {
  const plan = base.map((s) => ({ ...s }));
  // Ngủ nướng thêm hoặc dậy sớm hơn một chút.
  plan[0].end = plan[1].start = plan[0].end + minutes(day, 283, -JITTER.dayOff, JITTER.dayOff);
  plan.forEach((s, i) => {
    if (s.activity === 'ride') shift(plan, i, minutes(day, 293 + i, -4, 4));
  });
  const dinner = plan.map((s) => s.activity).lastIndexOf('cook');
  const bed = plan[plan.length - 1].start - minutes(day, 251, 0, JITTER.bed);
  shift(plan, dinner, minutes(day, 307, -JITTER.dayOff, JITTER.dayOff));
  plan.length = dinner + 1;
  plan.push(...evening(day, plan[dinner].end, bed, routine));
  return plan;
}

const cache = new Map<string, { plan: Segment[]; routine: Routine }>();

function dayInfo(dayIndex: number, mode: WeekendMode): { plan: Segment[]; routine: Routine } {
  const work = isWorkday(dayIndex);
  const key = `${dayIndex}|${work ? 'work' : mode}`;
  let info = cache.get(key);
  if (!info) {
    const routine = routineOf(dayIndex);
    let plan: Segment[];
    if (work) plan = workday(dayIndex, routine);
    else {
      const goCafe = mode === 'cafe' || (mode === 'auto' && hash2(dayIndex, 11) < CAFE_CHANCE);
      plan = dayOff(dayIndex, !goCafe ? PLAN_HOME : hash2(dayIndex, 23) < 0.5 ? PLAN_CAFE_AM : PLAN_CAFE_PM, routine);
    }
    if (cache.size > 60) cache.clear();
    cache.set(key, (info = { plan, routine }));
  }
  return info;
}

/** Lịch của một ngày. `dayIndex` là số ngày tính từ 1970 theo lịch Hà Nội. */
export function planDay(dayIndex: number, mode: WeekendMode = 'auto'): Segment[] {
  return dayInfo(dayIndex, mode).plan;
}

/** Trạng thái tại một thời điểm. Hàm thuần: cùng đầu vào thì cùng kết quả. */
export function resolve(ms: number, mode: WeekendMode = 'auto'): Resolved {
  const time = hanoi(ms);
  const { plan, routine } = dayInfo(time.dayIndex, mode);
  const weekend = !isWorkday(time.dayIndex);
  const s = Math.min(time.secOfDay, DAY_S - 1e-6);
  let index = plan.findIndex((seg) => s >= seg.start && s < seg.end);
  if (index < 0) index = plan.length - 1;
  const seg = plan[index];
  const next = index + 1 < plan.length ? plan[index + 1] : planDay(time.dayIndex + 1, mode)[0];
  const length = seg.end - seg.start;
  const elapsed = s - seg.start;
  return {
    time,
    weekend,
    holiday: holidayName(time.dayIndex),
    cafeDay: weekend && plan.some((p) => p.activity === 'cafe'),
    routine,
    plan,
    index,
    seg,
    progress: Math.min(1, Math.max(0, elapsed / length)),
    elapsed,
    remaining: length - elapsed,
    next,
  };
}

/** Kiểm tra bảng lịch: nối tiếp nhau và phủ kín cả ngày. Trả về danh sách lỗi (rỗng nếu ổn). */
export function validatePlan(plan: Segment[]): string[] {
  const errors: string[] = [];
  if (plan[0].start !== 0) errors.push('Lịch phải bắt đầu lúc 00:00');
  if (plan[plan.length - 1].end !== DAY_S) errors.push('Lịch phải kết thúc lúc 24:00');
  for (let i = 0; i < plan.length; i++) {
    if (plan[i].end <= plan[i].start) errors.push(`Dòng ${i + 1}: giờ kết thúc phải sau giờ bắt đầu`);
    if (i > 0 && plan[i].start !== plan[i - 1].end) errors.push(`Dòng ${i + 1}: không nối tiếp dòng trước`);
    if ((plan[i].activity === 'ride' || plan[i].activity === 'walk') && (!plan[i].from || !plan[i].to)) errors.push(`Dòng ${i + 1}: thiếu điểm đi/đến`);
  }
  return errors;
}

export const ALL_PLANS = { PLAN_WEEKDAY, PLAN_HOME, PLAN_CAFE_AM, PLAN_CAFE_PM };
