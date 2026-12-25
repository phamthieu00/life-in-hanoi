import { describe, expect, it } from 'vitest';
import { TRIP_KM, houseChance, karstChance, laneX, planHighway, regionAt } from './highway';
import { rideAt } from './roadGraph';

const HOURS = 2.5 * 3600;

describe('quốc lộ về quê', () => {
  it.each([true, false])('đi trọn quãng đường, không lùi, có dừng nghỉ (về quê: %s)', (toQue) => {
    const { plan, length, rest } = planHighway(HOURS, 7, toQue);
    let last = 0;
    let resting = 0;
    let top = 0;
    for (let i = 0; i <= 9000; i++) {
      const r = rideAt(plan, i / 9000);
      expect(r.s).toBeGreaterThanOrEqual(last - 1e-6);
      last = r.s;
      top = Math.max(top, r.speed);
      if (r.kind === 'rest') {
        resting++;
        expect(r.s).toBeCloseTo(rest, 3);
        expect(r.speed).toBeLessThan(1);
      }
    }
    expect(last).toBeCloseTo(length, 3);
    expect(resting).toBeGreaterThan(9 * 60);
    // Tốc độ hiển thị hợp lý cho xe máy đường trường.
    const kmh = (top / length) * TRIP_KM * 3600;
    expect(kmh).toBeGreaterThan(35);
    expect(kmh).toBeLessThan(60);
  });

  it('nhà cửa ở đầu Hà Nội, núi đá vôi ở đầu Ninh Bình, cả hai chiều', () => {
    expect(regionAt(0, true)).toBe(0);
    expect(regionAt(0, false)).toBe(1);
    expect(houseChance(0)).toBeGreaterThan(houseChance(0.5));
    expect(karstChance(0.2)).toBe(0);
    expect(karstChance(1)).toBeGreaterThan(0.8);
  });

  it('chỉ tấp vào lề ở quán nước', () => {
    expect(laneX(1000, 1000)).toBeLessThan(laneX(0, 1000));
    expect(laneX(0, 1000)).toBe(laneX(2000, 1000));
    for (let s = 900; s < 1100; s++) expect(Math.abs(laneX(s + 1, 1000) - laneX(s, 1000))).toBeLessThan(0.2);
  });
});
