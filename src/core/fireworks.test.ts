import { describe, expect, it } from 'vitest';
import { FIRE_COLORS, RISE, SHELLS, burstsBetween, glowAt, shellAt, shellColor } from './fireworks';

describe('nhịp pháo hoa', () => {
  it('số tiếng nổ khớp với số lần chùm pháo bung ra', () => {
    const step = 1 / 60;
    let seen = 0;
    const prev = Array.from({ length: SHELLS }, (_, s) => shellAt(s, 100));
    for (let i = 1; i <= 60 * 60; i++) {
      for (let s = 0; s < SHELLS; s++) {
        const now = shellAt(s, 100 + i * step);
        if (now.age >= 0 && (prev[s].age < 0 || now.cycle !== prev[s].cycle)) seen++;
        prev[s] = now;
      }
    }
    const heard = burstsBetween(100, 160);
    expect(Math.abs(heard - seen)).toBeLessThanOrEqual(1);
    expect(heard).toBeGreaterThan(60);
  });

  it('chia nhỏ khoảng thời gian không làm đếm sót hay đếm trùng', () => {
    let sum = 0;
    for (let t = 0; t < 40; t += 0.08) sum += burstsBetween(t, t + 0.08);
    expect(Math.abs(sum - burstsBetween(0, 40))).toBeLessThanOrEqual(1);
  });

  it('ánh sáng nằm trong 0 – 1, đỉnh lúc vừa nổ, màu có trong bảng', () => {
    let peak = 0;
    for (let t = 0; t < 30; t += 0.02) {
      const { k, color } = glowAt(t);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      expect(FIRE_COLORS).toContain(color);
      peak = Math.max(peak, k);
    }
    expect(peak).toBeGreaterThan(0.9);
    expect(shellAt(0, 0).u - shellAt(0, 0).age).toBeCloseTo(RISE, 9);
    expect(shellColor(3, 7)).toBe(shellColor(3, 7));
  });
});
