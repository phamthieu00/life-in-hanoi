import { describe, expect, it } from 'vitest';
import { ME } from '../config/me';
import { ADJ, buildRoute, planRide, routeNodes } from './roadGraph';
import { CYCLE, cycleColor, heroSignal, isSignalised } from './signals';

describe('đèn giao thông', () => {
  it('hai hướng cắt nhau không bao giờ cùng được đi', () => {
    for (let t = 0; t < CYCLE; t += 0.5) {
      expect([cycleColor(5, true, t), cycleColor(5, false, t)]).toContain('red');
    }
  });

  it('nhân vật chỉ dừng ở ngã tư có đèn, đèn đỏ khi chờ và xanh khi đi', () => {
    const route = buildRoute(routeNodes(ME.home, ME.office, ME.commuteVia));
    const plan = planRide(route, 1200, 20812, true);
    const stops = plan.items.filter((i) => i.kind === 'light');
    expect(stops.length).toBeGreaterThan(0);
    for (const stop of stops) {
      const waiting = heroSignal(route, plan, stop.s0, stop.t0 + 1)!;
      expect(isSignalised(waiting.node)).toBe(true);
      expect((ADJ.get(waiting.node) ?? []).length).toBeGreaterThan(2);
      expect(waiting.color).toBe('red');
      // Hướng cắt ngang đã đỏ trước khi nhân vật được đi.
      expect(heroSignal(route, plan, stop.s0, stop.t1 - 5)!.cross).toBe('red');
      expect(heroSignal(route, plan, stop.s0, stop.t1 - 7)!.cross).toBe('yellow');
      expect(heroSignal(route, plan, stop.s0 + 0.5, stop.t1 + 0.1)!.color).toBe('green');
    }
  });
});
