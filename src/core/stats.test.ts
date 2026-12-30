import { describe, expect, it } from 'vitest';
import { isWorkday } from './routine';
import { planDay, type Segment } from './schedule';
import { coffeeTimes, dayStats, fmtStat } from './stats';
import { DAY_S } from './time';

const DAY_MS = 86_400_000;
const dayOf = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / DAY_MS;
/** Mỗi chặng đi lại dài đúng 1 km cho dễ đếm. */
const km = (seg: Segment) => (seg.activity === 'ride' || seg.activity === 'walk' ? 1 : seg.activity === 'roadtrip' ? 95 : 0);
const input = (dayIndex: number) => ({ dayIndex, weekend: !isWorkday(dayIndex), plan: planDay(dayIndex) });
const stat = (list: ReturnType<typeof dayStats>, id: string) => list.find((s) => s.id === id);

describe('số liệu trong ngày', () => {
  // Thứ Tư 10/6/2026: một ngày đi làm bình thường.
  const work = dayOf(2026, 6, 10);

  it('đầu ngày chưa có gì, cuối ngày đủ cả', () => {
    expect(isWorkday(work)).toBe(true);
    for (const s of dayStats(input(work), 0, km)) expect(s.done).toBe(0);
    for (const s of dayStats(input(work), DAY_S, km)) expect(s.done).toBeCloseTo(s.total, 6);
  });

  it('phần đã xong không bao giờ giảm và không vượt tổng', () => {
    for (const day of [work, work + 3, work + 4, dayOf(2027, 2, 6)]) {
      let before = dayStats(input(day), 0, km);
      for (let sec = 600; sec <= DAY_S; sec += 600) {
        const now = dayStats(input(day), sec, km);
        now.forEach((s, i) => {
          expect(s.done).toBeGreaterThanOrEqual(before[i].done - 1e-9);
          expect(s.done).toBeLessThanOrEqual(s.total + 1e-9);
        });
        before = now;
      }
    }
  });

  it('ngày đi làm: ngồi máy cả buổi, có đi xe, đi bộ ra phòng tập', () => {
    const end = dayStats(input(work), DAY_S, km);
    expect(stat(end, 'code')!.total).toBeGreaterThan(7);
    expect(stat(end, 'ride')!.total).toBeGreaterThanOrEqual(2);
    expect(stat(end, 'walk')!.total).toBe(2);
    expect(stat(end, 'sport')!.total).toBeGreaterThan(30);
    expect(stat(end, 'sleep')!.total).toBeGreaterThan(5);
  });

  it('mỗi buổi làm một cốc cà phê, cộng cốc buổi sáng nếu có pha', () => {
    const cups = coffeeTimes(input(work));
    expect(cups.length).toBeGreaterThanOrEqual(2);
    expect(cups.length).toBeLessThanOrEqual(3);
    expect([...cups].sort((a, b) => a - b)).toEqual(cups);
    const noon = dayStats(input(work), 12.5 * 3600, km);
    expect(stat(noon, 'coffee')!.done).toBeLessThan(stat(noon, 'coffee')!.total);
  });

  it('dòng nào cả ngày bằng 0 thì không hiện', () => {
    for (let d = work; d < work + 14; d++) for (const s of dayStats(input(d), DAY_S, km)) expect(s.total).toBeGreaterThan(0);
  });

  it('viết số kiểu Việt', () => {
    expect(fmtStat(7.5, 1)).toBe('7,5');
    expect(fmtStat(8, 1)).toBe('8');
    expect(fmtStat(3, 0)).toBe('3');
    expect(fmtStat(44.6, 0)).toBe('45');
  });
});
