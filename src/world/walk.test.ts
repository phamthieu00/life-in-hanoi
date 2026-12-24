import { describe, expect, it } from 'vitest';
import { ME } from '../config/me';
import { PLACES, ZS, rideAt, sampleRoute } from './roadGraph';
import { heroSignal } from './signals';
import { SIDEWALK, planWalk, walkRoute } from './walk';

const trips = [walkRoute(ME.home, ME.gym), walkRoute(ME.gym, ME.home)];

describe('đi bộ ra phòng gym', () => {
  it('đi và về cùng một vỉa hè, không bước xuống lòng đường', () => {
    const p = { x: 0, z: 0, dx: 0, dz: 0 };
    for (const route of trips) {
      for (let s = 0; s <= route.length; s += 5) {
        sampleRoute(route, s, p);
        expect(p.z - ZS[PLACES[ME.home].j]).toBeCloseTo(SIDEWALK, 5);
      }
    }
  });

  it('5 phút với tốc độ đi bộ bình thường, tới nơi đúng giờ', () => {
    for (const route of trips) {
      const plan = planWalk(route, 300, 7);
      expect(rideAt(plan, 0).s).toBe(0);
      expect(rideAt(plan, 1).s).toBeCloseTo(route.length, 3);
      const speeds = Array.from({ length: 300 }, (_, k) => rideAt(plan, k / 300).speed);
      expect(Math.max(...speeds)).toBeGreaterThan(1);
      expect(Math.max(...speeds)).toBeLessThan(1.8);
    }
  });

  it('chỉ qua đường khi đèn xanh', () => {
    for (const route of trips) {
      for (let seed = 0; seed < 20; seed++) {
        const plan = planWalk(route, 300, seed);
        expect(plan.items.some((i) => i.kind === 'light')).toBe(true);
        for (let t = 0; t <= 300; t += 0.5) {
          const { s, kind } = rideAt(plan, t / 300);
          const crossing = route.nodeS.some((n) => Math.abs(n - s) < 4.5);
          const signal = heroSignal(route, plan, s, t);
          if (crossing) expect(signal?.color).toBe('green');
          if (kind === 'light') expect(signal?.color).toBe('red');
        }
      }
    }
  });
});
