import { describe, expect, it } from 'vitest';
import { beatFor } from '../director/script';
import { tripOf } from './que';
import { dowOf, isHotpot, isWorkday } from './routine';
import { planDay, resolve, type Segment, type WeekendMode } from './schedule';
import { FIREWORKS_SECONDS, nightShow } from './season';
import { hanoi, hanoiMs, hm } from './time';

const dayOf = (y: number, m: number, d: number) => hanoi(hanoiMs(y, m, d)).dayIndex;
const FIRST = dayOf(2026, 12, 21);
const DAYS = Array.from({ length: 730 }, (_, i) => FIRST + i);
const OFF = DAYS.filter((d) => !isWorkday(d));
const has = (plan: Segment[], a: string) => plan.some((s) => s.activity === a);
const ms = (day: number, sec: number) => hanoiMs(1970, 1, 1 + day) + sec * 1000;

describe('ngày nghỉ', () => {
  it('uống bia rồi thì không lái xe nữa', () => {
    let nights = 0;
    for (const day of OFF) {
      for (const mode of ['auto', 'beer'] as WeekendMode[]) {
        const plan = planDay(day, mode);
        const i = plan.findIndex((s) => s.activity === 'beer');
        if (i < 0) continue;
        nights++;
        expect(plan[i - 1]).toMatchObject({ activity: 'walk', to: 'beer' });
        expect(plan[i + 1]).toMatchObject({ activity: 'walk', from: 'beer', to: 'home' });
        expect(has(plan.slice(i), 'ride')).toBe(false);
      }
    }
    expect(nights).toBeGreaterThan(OFF.length);
  });

  it('cầu lông chỉ sáng Chủ nhật, có thêm cà phê thì đi buổi chiều', () => {
    let court = 0;
    let sundays = 0;
    for (const day of OFF.filter((d) => !tripOf(d))) {
      const plan = planDay(day);
      if (dowOf(day) === 0) sundays++;
      if (!has(plan, 'badminton')) continue;
      court++;
      expect(dowOf(day)).toBe(0);
      const cafe = plan.find((s) => s.activity === 'cafe');
      if (cafe) expect(cafe.start).toBeGreaterThan(hm('13:00'));
    }
    expect(court / sundays).toBeGreaterThan(0.55);
    expect(court / sundays).toBeLessThan(0.85);
  });

  it('mỗi tối nhiều nhất một nơi, tỉ lệ gần đúng cấu hình, và về trước giờ ngủ', () => {
    const plain = OFF.filter((d) => !tripOf(d) && !nightShow(d));
    const count = { lakewalk: 0, beer: 0 };
    for (const day of plain) {
      const plan = planDay(day);
      if (has(plan, 'lakewalk')) count.lakewalk++;
      if (has(plan, 'beer')) count.beer++;
      expect(has(plan, 'lakewalk') && has(plan, 'beer')).toBe(false);
      const last = [...plan].reverse().find((s) => s.to);
      if (last) expect(last.end).toBeLessThan(hm('22:15'));
    }
    expect(Math.abs(count.lakewalk / plain.length - 0.4)).toBeLessThan(0.1);
    expect(Math.abs(count.beer / plain.length - 0.3)).toBeLessThan(0.1);
  });

  it('ép chế độ nào thì chỉ có việc đó', () => {
    const own = { badminton: 'badminton', lake: 'lakewalk', beer: 'beer', cafe: 'cafe' } as const;
    for (const day of OFF.slice(0, 120)) {
      for (const [mode, act] of Object.entries(own)) {
        const plan = planDay(day, mode as WeekendMode);
        for (const a of Object.values(own)) expect(has(plan, a), `${mode} ${a}`).toBe(a === act);
      }
      for (const a of Object.values(own)) expect(has(planDay(day, 'home'), a)).toBe(false);
    }
  });

  it('mùa lạnh ăn lẩu, mùa nóng uống bia hơi', () => {
    expect([12, 1, 3].every(isHotpot)).toBe(true);
    expect([4, 7, 10].some(isHotpot)).toBe(false);
  });
});

describe('tối bắn pháo hoa ở Hồ Gươm', () => {
  it('30/4, 2/9, 10/10 mọi năm: đang đứng bên hồ xem, từ phát đầu tới phát cuối', () => {
    for (let y = 2025; y <= 2035; y++) {
      for (const [m, d] of [[4, 30], [9, 2], [10, 10]]) {
        const day = dayOf(y, m, d);
        const show = nightShow(day)!;
        expect(show.start).toBe(hm('21:00'));
        for (const off of [0, 60, FIREWORKS_SECONDS - 1]) {
          const beat = beatFor(resolve(ms(day, show.start + off)));
          expect(beat, `${d}/${m}/${y}`).toMatchObject({ scene: 'lake', spot: 'rail', pose: 'watch' });
          expect(beat.bubbles[0]).toContain(show.greeting);
        }
        expect(beatFor(resolve(ms(day, show.start + FIREWORKS_SECONDS + 60))).pose).toBe('walk');
        const plan = planDay(day);
        expect(plan[plan.length - 1].activity).toBe('sleep');
      }
    }
  });

  it('ngày đi làm chỉ ra Hồ Gươm đúng tối 10/10, và hôm đó không tăng ca', () => {
    for (const day of DAYS.filter(isWorkday)) {
      const plan = planDay(day);
      const t = hanoi(ms(day, 0));
      expect(has(plan, 'lakewalk')).toBe(t.month === 10 && t.day === 10);
      expect(has(plan, 'beer') || has(plan, 'badminton')).toBe(false);
      if (has(plan, 'lakewalk')) expect(plan.find((s) => s.from === 'office')!.start).toBeLessThan(hm('19:00'));
    }
  });
});
