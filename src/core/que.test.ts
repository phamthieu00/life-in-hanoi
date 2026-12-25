import { describe, expect, it } from 'vitest';
import { beatFor } from '../director/script';
import { isNewYearEve, newYearKind, tripOf } from './que';
import { isWorkday } from './routine';
import { WEEKEND_MODES, planDay, resolve, type Segment } from './schedule';
import { FIREWORKS_SECONDS, TET_DATES } from './season';
import { fmtDate, hanoi, hanoiMs } from './time';

const dayOf = (y: number, m: number, d: number) => hanoi(hanoiMs(y, m, d)).dayIndex;
const FIRST = dayOf(2025, 1, 2);
const LAST = dayOf(2035, 12, 31);
const name = (day: number) => fmtDate(hanoi(hanoiMs(1970, 1, 1 + day)));

/** Đang ở đâu lúc đầu và lúc cuối một đoạn. */
const PLACE: Record<string, string> = { room: 'home', office: 'office', lunch: 'office', cafe: 'cafe', gym: 'gym', que: 'que', court: 'court', lake: 'lake', beer: 'beer' };
const from = (s: Segment) => s.from ?? PLACE[s.scene];
const to = (s: Segment) => s.to ?? PLACE[s.scene];

describe('về quê ăn Tết', () => {
  it('năm nay: 1 – 3/1/2027 và 4 – 10/2/2027', () => {
    const solar = tripOf(dayOf(2027, 1, 1))!;
    expect([solar.first, solar.last, solar.kind]).toEqual([dayOf(2027, 1, 1), dayOf(2027, 1, 3), 'duong']);
    const lunar = tripOf(dayOf(2027, 2, 6))!;
    expect([lunar.first, lunar.last, lunar.kind]).toEqual([dayOf(2027, 2, 4), dayOf(2027, 2, 10), 'am']);
    expect(tripOf(dayOf(2026, 12, 26))).toBeNull();
    expect(tripOf(dayOf(2026, 12, 31))).toBeNull();
  });

  it('mỗi năm về đủ hai Tết, lần nào cũng có một chuyến đi và một chuyến lên lại', () => {
    for (let y = 2025; y <= 2035; y++) {
      const tet = TET_DATES.find(([year]) => year === y)!;
      const newYears = y === 2025 ? [dayOf(...tet)] : [dayOf(y, 1, 1), dayOf(...tet)];
      for (const day of newYears) {
        const trip = tripOf(day)!;
        expect(trip, name(day)).not.toBeNull();
        const rides = Array.from({ length: trip.last - trip.first + 1 }, (_, i) => planDay(trip.first + i)).flat().filter((s) => s.activity === 'roadtrip');
        expect(rides.map((s) => `${s.from}>${s.to}`), name(day)).toEqual(['home>que', 'que>home']);
        for (const s of rides) expect(s.end - s.start).toBe(2.5 * 3600);
      }
    }
  });

  it('không bao giờ dịch chuyển tức thời: cuối đoạn trước và đầu đoạn sau luôn cùng một chỗ', () => {
    let prev: Segment | null = null;
    for (let day = FIRST; day <= LAST; day++) {
      for (const s of planDay(day)) {
        if (prev) expect(from(s), `${name(day)} ${s.activity} sau ${prev.activity}`).toBe(to(prev));
        prev = s;
      }
    }
  });

  it('đêm giao thừa thức qua 00:15 ở đúng nơi: đã về quê thì ở quê, chưa về thì ở phòng trọ', () => {
    for (let day = FIRST; day <= LAST; day++) {
      if (!newYearKind(day)) continue;
      const midnight = hanoiMs(1970, 1, 1 + day);
      const trip = tripOf(day)!;
      const scene = day > trip.first ? 'que' : 'room';
      for (const off of [-300, 0, 1, FIREWORKS_SECONDS - 1]) {
        const beat = beatFor(resolve(midnight + off * 1000));
        expect(beat.scene, `${name(day)} ${off}`).toBe(scene);
        expect(beat.flags.asleep ?? false).toBe(false);
      }
      expect(beatFor(resolve(midnight + 300_000)).pose).toBe('watch');
      expect(beatFor(resolve(midnight + 30 * 60_000))).toMatchObject({ scene, pose: 'sleep' });
    }
  });

  it('gói bánh chưng chỉ có dịp Tết Nguyên đán, chúc Tết chỉ có mùng 1 – 3', () => {
    for (let day = FIRST; day <= LAST; day++) {
      const kinds = new Set(planDay(day).map((s) => s.activity));
      const trip = tripOf(day);
      if (kinds.has('banhchung')) expect(trip?.kind === 'am' && day < trip.newYear, name(day)).toBe(true);
      if (kinds.has('chuctet')) expect(trip?.kind === 'am' && day - trip.newYear >= 0 && day - trip.newYear < 3, name(day)).toBe(true);
      if (!trip) for (const s of planDay(day)) expect(s.scene, name(day)).not.toMatch(/que|road/);
    }
  });

  it('ép "về quê" cả ngày ở quê; ép ở nhà hay cà phê thì không về quê', () => {
    const sat = dayOf(2026, 12, 26);
    expect(planDay(sat, 'que').every((s) => s.scene === 'que')).toBe(true);
    for (const mode of ['home', 'cafe'] as const) expect(planDay(dayOf(2027, 2, 6), mode).some((s) => s.scene === 'que')).toBe(false);
    // Ngày đi làm không bị ảnh hưởng.
    const wed = dayOf(2026, 12, 23);
    for (const mode of WEEKEND_MODES) expect(planDay(wed, mode)).toBe(planDay(wed));
  });

  it('đêm trước năm mới nào cũng nhận ra là giao thừa', () => {
    expect(isNewYearEve(dayOf(2026, 12, 31))).toBe(true);
    expect(isNewYearEve(dayOf(2027, 2, 5))).toBe(true);
    expect(isNewYearEve(dayOf(2027, 2, 6))).toBe(false);
    expect(isWorkday(dayOf(2026, 12, 31))).toBe(true);
  });
});
