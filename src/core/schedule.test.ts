import { describe, expect, it } from 'vitest';
import { isNewYearEve } from './que';
import { isWorkday } from './routine';
import { ALL_PLANS, WEEKEND_MODES, planDay, resolve, validatePlan, type Segment } from './schedule';
import { fmtClock, hanoi, hanoiMs, parseHanoi } from './time';

// 24/12/2026 là thứ Năm, 25 thứ Sáu, 26 thứ Bảy, 27 Chủ nhật, 28 thứ Hai.
const at = (day: number, h: number, m: number, s = 0) => resolve(hanoiMs(2026, 12, day, h, m, s));

describe('giờ Hà Nội', () => {
  it('đổi đúng sang UTC+7 bất kể múi giờ của máy', () => {
    const t = hanoi(Date.UTC(2026, 11, 24, 17, 30, 15)); // 17:30 UTC = 00:30 hôm sau ở Hà Nội
    expect([t.year, t.month, t.day, t.hour, t.minute, t.second]).toEqual([2026, 12, 25, 0, 30, 15]);
    expect(t.dow).toBe(5);
    expect(t.secOfDay).toBe(30 * 60 + 15);
  });

  it('đọc chuỗi thời gian theo giờ Hà Nội', () => {
    expect(parseHanoi('2026-12-25T09:15', 0)).toBe(hanoiMs(2026, 12, 25, 9, 15));
    expect(parseHanoi('2026-12-25 09:15:30', 0)).toBe(hanoiMs(2026, 12, 25, 9, 15, 30));
    expect(parseHanoi('nonsense', 0)).toBeNull();
    const now = hanoiMs(2026, 12, 24, 22, 0);
    expect(fmtClock(hanoi(parseHanoi('07:45', now)!).secOfDay)).toBe('07:45');
    expect(hanoi(parseHanoi('07:45', now)!).day).toBe(24);
  });
});

describe('bảng lịch', () => {
  it('mọi khung lịch đều nối tiếp và phủ kín cả ngày', () => {
    for (const [name, plan] of Object.entries(ALL_PLANS)) {
      expect(validatePlan(plan), name).toEqual([]);
    }
  });
});

/** Mọi ngày trong hai năm, bắt đầu từ 21/12/2026. */
const FIRST = hanoi(hanoiMs(2026, 12, 21)).dayIndex;
const DAYS = Array.from({ length: 730 }, (_, i) => FIRST + i);
const WORKDAYS = DAYS.filter(isWorkday);
const clock = (h: number, m: number) => h * 3600 + m * 60;
const find = (plan: Segment[], test: (s: Segment) => boolean) => plan.find(test)!;

describe('lịch thật của từng ngày', () => {
  it('ngày nào cũng nối tiếp, phủ kín cả ngày, không có hai đoạn liền nhau cùng một việc', () => {
    for (const day of DAYS) {
      for (const mode of WEEKEND_MODES) {
        const plan = planDay(day, mode);
        expect(validatePlan(plan), `${day} ${mode}`).toEqual([]);
        plan.forEach((s, i) => expect(i > 0 && s.activity === plan[i - 1].activity, `${day} ${s.activity}`).toBe(false));
        for (const s of plan) expect(s.start % 60, `${day}`).toBe(0);
      }
    }
  });

  it('không phải ngày nào cũng giống nhau', () => {
    const shapes = new Set(WORKDAYS.slice(0, 20).map((d) => planDay(d).map((s) => `${s.start}${s.activity}`).join()));
    expect(shapes.size).toBeGreaterThan(15);
  });

  it('ngày đi làm luôn dậy 06:30, ngủ trước 23:30 (trừ đêm giao thừa), kể cả thứ Sáu và hôm tăng ca', () => {
    for (const day of WORKDAYS) {
      const plan = planDay(day);
      expect(plan[0]).toMatchObject({ activity: 'sleep', end: clock(6, 30) });
      const bed = plan[plan.length - 1];
      // Đêm giao thừa thức xem phim tới sang ngày mới.
      if (isNewYearEve(day)) {
        expect(bed.activity).toBe('movie');
        continue;
      }
      expect(bed.activity).toBe('sleep');
      expect(bed.start).toBeLessThanOrEqual(clock(23, 30));
      expect(bed.start).toBeGreaterThanOrEqual(clock(23, 20));
    }
  });

  it('đi xe 20 phút, không bao giờ tới muộn hơn 09:30 và không về trước 18:45', () => {
    for (const day of WORKDAYS) {
      const plan = planDay(day);
      const go = find(plan, (s) => s.to === 'office');
      expect(go.end - go.start).toBe(20 * 60);
      expect(go.end).toBeLessThanOrEqual(clock(9, 30));
      expect(go.end).toBeGreaterThanOrEqual(clock(9, 20));
      const back = find(plan, (s) => s.from === 'office');
      expect(back.end - back.start).toBe(20 * 60);
      expect(back.start).toBeGreaterThanOrEqual(clock(18, 45));
    }
  });

  it('sáng đi bộ ra phòng gym, mỗi chiều 5 phút, tập khoảng 45 phút', () => {
    for (const day of WORKDAYS) {
      const plan = planDay(day);
      const i = plan.findIndex((s) => s.activity === 'gym');
      expect(plan[i - 1]).toMatchObject({ activity: 'walk', from: 'home', to: 'gym' });
      expect(plan[i + 1]).toMatchObject({ activity: 'walk', from: 'gym', to: 'home' });
      expect(plan[i - 1].end - plan[i - 1].start).toBe(5 * 60);
      expect(plan[i + 1].end - plan[i + 1].start).toBe(5 * 60);
      expect(Math.abs(plan[i].end - plan[i].start - 45 * 60)).toBeLessThanOrEqual(7 * 60);
    }
  });

  it('trưa ở văn phòng ăn cơm hộp, trừ hôm ăn ngoài', () => {
    for (const day of WORKDAYS) {
      const r = resolve(hanoiMs(1970, 1, 1 + day, 12, 30));
      expect(r.seg.activity).toBe(r.routine.lunchOut ? 'lunch' : 'bento');
      expect(r.seg.scene).toBe(r.routine.lunchOut ? 'lunch' : 'office');
    }
  });

  it('đi chơi tối thì về phòng trước khi ngủ', () => {
    let out = 0;
    for (const day of WORKDAYS) {
      const plan = planDay(day);
      const last = [...plan].reverse().find((s) => s.to);
      expect(last?.to).toBe('home');
      if (plan.some((s) => s.activity === 'cafe' || s.activity === 'dinnerout')) {
        out++;
        expect(last!.end).toBeLessThanOrEqual(clock(22, 30));
      }
    }
    expect(out / WORKDAYS.length).toBeGreaterThan(0.08);
    expect(out / WORKDAYS.length).toBeLessThan(0.25);
  });

  it('ngày nghỉ không đi gym, không đi làm', () => {
    for (const day of DAYS.filter((d) => !isWorkday(d))) {
      expect(planDay(day).some((s) => ['gym', 'work', 'bento', 'lunch'].includes(s.activity))).toBe(false);
    }
  });
});

describe('trạng thái trong ngày', () => {
  it('thời gian còn lại, tiến độ và hoạt động kế tiếp', () => {
    const start = at(24, 9, 0);
    const ride = find(start.plan, (s) => s.to === 'office');
    const r = resolve(hanoiMs(2026, 12, 24) + (ride.start + 600) * 1000);
    expect(r.seg.activity).toBe('ride');
    expect(r.progress).toBeCloseTo(0.5, 6);
    expect(r.remaining).toBe(600);
    expect(r.next.activity).toBe('work');
  });

  it('nửa đêm nối sang ngày hôm sau', () => {
    const late = at(24, 23, 45);
    expect(late.seg.activity).toBe('sleep');
    expect(late.next.activity).toBe('sleep');
    expect(at(25, 3, 0).seg.activity).toBe('sleep');
  });
});

describe('cuối tuần', () => {
  it('thứ Sáu vẫn đi làm, thứ Bảy và Chủ nhật thì không', () => {
    expect(at(25, 10, 0).seg.activity).toBe('work');
    expect(at(25, 10, 0).weekend).toBe(false);
    for (const day of [26, 27]) {
      const r = at(day, 10, 0);
      expect(r.weekend).toBe(true);
      expect(r.plan.some((s) => s.activity === 'work')).toBe(false);
    }
    expect(at(28, 10, 0).seg.activity).toBe('work');
  });

  it('ép chọn ở nhà hoặc đi cà phê', () => {
    const sat = hanoi(hanoiMs(2026, 12, 26)).dayIndex;
    expect(planDay(sat, 'home').some((s) => s.activity === 'cafe')).toBe(false);
    const cafe = planDay(sat, 'cafe');
    expect(cafe.some((s) => s.activity === 'cafe')).toBe(true);
    const rides = cafe.filter((s) => s.activity === 'ride');
    expect(rides.map((s) => `${s.from}>${s.to}`)).toEqual(['home>cafe', 'cafe>home']);
  });

  it('chế độ tự động cho cùng kết quả mỗi lần gọi', () => {
    const sat = hanoi(hanoiMs(2026, 12, 26)).dayIndex;
    expect(planDay(sat)).toBe(planDay(sat));
  });

  it('ngày thường không bị ảnh hưởng bởi lựa chọn cuối tuần', () => {
    const thu = hanoi(hanoiMs(2026, 12, 24)).dayIndex;
    expect(planDay(thu, 'cafe')).toBe(planDay(thu, 'home'));
  });
});
