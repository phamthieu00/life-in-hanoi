import { describe, expect, it } from 'vitest';
import { lunarToSolar } from './holidays';
import { moonLit, moonName, moonPhase } from './moon';
import { TET_DATES } from './season';
import { hanoiMs } from './time';

describe('moonPhase', () => {
  it('mùng 1 Tết là trăng non', () => {
    for (const [y, m, d] of TET_DATES) {
      const phase = moonPhase(hanoiMs(y, m, d, 12));
      expect(Math.min(phase, 1 - phase)).toBeLessThan(0.06);
    }
  });

  it('rằm tháng 8 là trăng tròn', () => {
    for (const year of [2025, 2026, 2027, 2030]) {
      // lunarToSolar trả về số ngày tính từ 1970-01-01.
      const ms = lunarToSolar(15, 8, year) * 86400_000 + 14 * 3600_000;
      expect(Math.abs(moonPhase(ms) - 0.5)).toBeLessThan(0.06);
    }
  });

  it('luôn nằm trong [0, 1)', () => {
    for (const ms of [0, -1e12, 1e12, Date.UTC(2026, 5, 1)]) {
      const phase = moonPhase(ms);
      expect(phase).toBeGreaterThanOrEqual(0);
      expect(phase).toBeLessThan(1);
    }
  });
});

describe('moonLit', () => {
  it('trăng non tối, trăng tròn sáng hết', () => {
    expect(moonLit(0)).toBeCloseTo(0);
    expect(moonLit(0.5)).toBeCloseTo(1);
    expect(moonLit(0.25)).toBeCloseTo(0.5);
  });
});

describe('moonName', () => {
  it('gọi đúng tên các mốc chính và quay vòng ở cuối chu kỳ', () => {
    expect(moonName(0).emoji).toBe('🌑');
    expect(moonName(0.25).emoji).toBe('🌓');
    expect(moonName(0.5).name).toBe('Trăng tròn');
    expect(moonName(0.75).emoji).toBe('🌗');
    expect(moonName(0.97).emoji).toBe('🌑');
    expect(moonName(0.12).emoji).toBe('🌒');
  });
});
