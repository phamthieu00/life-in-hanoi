import {
  ACT_META,
  CAFE_CHANCE,
  JITTER,
  MORNING_COURT,
  NIGHT_OUT,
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
import { AFTER_MIDNIGHT, isNewYearEve, newYearKind, pretendTrip, queDay, tripOf } from './que';
import { hash2 } from './rng';
import { badmintonOn, isWorkday, nightOf, routineOf, type Routine } from './routine';
import { FIREWORKS_SECONDS, nightShow } from './season';
import { DAY_S, hanoi, hm, type HanoiTime } from './time';

export const WEEKEND_MODES = ['auto', 'home', 'cafe', 'badminton', 'lake', 'beer', 'que'] as const;
export type WeekendMode = (typeof WEEKEND_MODES)[number];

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
/** Thay buổi sáng (trước bữa trưa) bằng buổi cầu lông. */
const withCourt = (plan: Segment[]) => [...toSegments(MORNING_COURT), ...plan.filter((s) => s.start >= hm('12:00'))];
const PLAN_COURT = withCourt(PLAN_HOME);
const PLAN_COURT_CAFE = withCourt(PLAN_CAFE_PM);

const MIN = 60;
/** Đêm giao thừa ở phòng trọ: từ giờ này nằm xem phim chờ pháo hoa. */
const NEW_YEAR_FILM = hm('22:40');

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
  // Đêm giao thừa mà còn ở Hà Nội thì thức xem phim tới 00:00, phần sau nửa đêm nằm ở lịch ngày hôm sau.
  const eve = isNewYearEve(day);
  const last = eve ? NEW_YEAR_FILM : bed - 30 * MIN + minutes(day, 211, -5, 5);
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
  const wind = !eve && routine.bedRead && out[out.length - 1]?.activity !== 'read' ? 'read' : 'movie';
  if (eve) return [...out, make(start, DAY_S, wind)];
  out.push(make(start, bed, wind), make(bed, DAY_S, 'sleep'));
  return out;
}

/** Đi xe ra Hồ Gươm rồi về. Tối có pháo hoa thì xem hết màn bắn mới về. Trả về giờ về tới phòng. */
function lakeTrip(day: number, from: number, plan: Segment[]): number {
  const hop = NIGHT_OUT.lake.hop * MIN;
  const [lo, hi] = NIGHT_OUT.lake.stay;
  const show = nightShow(day);
  const come = from + hop;
  const leave = Math.max(come + minutes(day, 311, lo, hi), show ? show.start + FIREWORKS_SECONDS + minutes(day, 313, 6, 12) : 0);
  plan.push(make(from, come, 'ride', 'home', 'lake'), make(come, leave, 'lakewalk'), make(leave, leave + hop, 'ride', 'lake', 'home'));
  return leave + hop;
}

/** Đi bộ ra quán bia ăn tối với bạn rồi đi bộ về: đã uống thì không lái xe. */
function beerTrip(day: number, from: number, plan: Segment[]): number {
  const hop = NIGHT_OUT.beer.hop * MIN;
  const [lo, hi] = NIGHT_OUT.beer.stay;
  const come = from + hop;
  const leave = come + minutes(day, 317, lo, hi);
  plan.push(make(from, come, 'walk', 'home', 'beer'), make(come, leave, 'beer'), make(leave, leave + hop, 'walk', 'beer', 'home'));
  return leave + hop;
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
  if (nightShow(day)) t = lakeTrip(day, t, plan);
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

function dayOff(day: number, base: Segment[], routine: Routine, night: 'lake' | 'beer' | null): Segment[] {
  const plan = base.map((s) => ({ ...s }));
  // Ngủ nướng thêm hoặc dậy sớm hơn một chút.
  plan[0].end = plan[1].start = plan[0].end + minutes(day, 283, -JITTER.dayOff, JITTER.dayOff);
  plan.forEach((s, i) => {
    if (s.activity === 'ride') shift(plan, i, minutes(day, 293 + i, -4, 4));
  });
  const dinner = plan.map((s) => s.activity).lastIndexOf('cook');
  const bed = plan[plan.length - 1].start - minutes(day, 251, 0, JITTER.bed);
  shift(plan, dinner, minutes(day, 307, -JITTER.dayOff, JITTER.dayOff));
  let t = plan[dinner].end;
  plan.length = dinner + 1;
  if (night === 'beer') t = beerTrip(day, plan.pop()!.start, plan);
  else if (night === 'lake') t = lakeTrip(day, t, plan);
  plan.push(...evening(day, t, bed, routine));
  return plan;
}

/** Chiều tối ngày từ quê lên lại phòng trọ: nghỉ một lát, nấu cơm, rồi buổi tối như thường. */
function backInHanoi(day: number, from: number, routine: Routine): Segment[] {
  const cook = Math.max(from, hm('18:30'));
  const done = cook + hm('01:00');
  const bed = hm('23:30') - minutes(day, 251, 0, JITTER.bed);
  return [...(cook > from ? [make(from, cook, 'relax')] : []), make(cook, done, 'cook'), ...evening(day, done, bed, routine)];
}

/** Sang năm mới: 20 phút đầu ngày vẫn thức, ở quê thì đứng sân xem pháo hoa, ở phòng trọ thì xem phim. */
function afterMidnight(plan: Segment[], atQue: boolean) {
  plan[0].start = AFTER_MIDNIGHT;
  plan.unshift(make(0, AFTER_MIDNIGHT, atQue ? 'giaothua' : 'movie'));
}

const cache = new Map<string, { plan: Segment[]; routine: Routine }>();

function dayInfo(dayIndex: number, mode: WeekendMode): { plan: Segment[]; routine: Routine } {
  const work = isWorkday(dayIndex);
  const key = `${dayIndex}|${work ? 'work' : mode}`;
  let info = cache.get(key);
  if (!info) {
    const routine = routineOf(dayIndex);
    let plan: Segment[];
    const trip = mode === 'auto' ? tripOf(dayIndex) : mode === 'que' && !work ? pretendTrip(dayIndex) : null;
    if (work) plan = workday(dayIndex, routine);
    else if (trip) {
      const away = queDay(dayIndex, trip);
      plan = away.back === null ? away.plan : [...away.plan, ...backInHanoi(dayIndex, away.back, routine)];
    } else {
      const auto = mode === 'auto';
      const goCafe = mode === 'cafe' || (auto && hash2(dayIndex, 11) < CAFE_CHANCE);
      const court = mode === 'badminton' || (auto && badmintonOn(dayIndex));
      // Sáng đã đi đánh cầu thì cà phê dời sang buổi chiều.
      const base = court ? (goCafe ? PLAN_COURT_CAFE : PLAN_COURT) : !goCafe ? PLAN_HOME : hash2(dayIndex, 23) < 0.5 ? PLAN_CAFE_AM : PLAN_CAFE_PM;
      const night = mode === 'lake' || mode === 'beer' ? mode : auto && !isNewYearEve(dayIndex) ? nightOf(dayIndex) : null;
      plan = dayOff(dayIndex, base, routine, night);
    }
    if (newYearKind(dayIndex)) afterMidnight(plan, trip !== null && dayIndex > trip.first);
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
    if (['ride', 'walk', 'roadtrip'].includes(plan[i].activity) && (!plan[i].from || !plan[i].to)) errors.push(`Dòng ${i + 1}: thiếu điểm đi/đến`);
  }
  return errors;
}

export const ALL_PLANS = { PLAN_WEEKDAY, PLAN_HOME, PLAN_CAFE_AM, PLAN_CAFE_PM, PLAN_COURT, PLAN_COURT_CAFE };
