import { describe, expect, it } from 'vitest';
import { greeting, skyStrip } from './almanac';
import { sunTimes } from './env';

describe('greeting', () => {
  it('đổi theo buổi trong ngày', () => {
    expect(greeting(3).text).toContain('ngủ');
    expect(greeting(7).text).toBe('Chào buổi sáng');
    expect(greeting(12).emoji).toBe('🍜');
    expect(greeting(15).text).toContain('chiều');
    expect(greeting(19.5).text).toContain('tối');
    expect(greeting(23.5).text).toBe('Đêm Hà Nội');
  });
});

describe('skyStrip', () => {
  it('các mốc màu tăng dần và bình minh, hoàng hôn nằm đúng giờ mặt trời', () => {
    for (const doy of [1, 80, 172, 266, 355]) {
      const css = skyStrip(doy);
      const stops = [...css.matchAll(/ ([\d.]+)%/g)].map((m) => Number(m[1]));
      expect(stops).toHaveLength(8);
      for (let i = 1; i < stops.length; i++) expect(stops[i]).toBeGreaterThanOrEqual(stops[i - 1]);
      const { rise, set } = sunTimes(doy);
      expect(stops[2]).toBeCloseTo((rise / 24) * 100, 1);
      expect(stops[5]).toBeCloseTo((set / 24) * 100, 1);
    }
  });
});
