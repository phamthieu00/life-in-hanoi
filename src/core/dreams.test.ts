import { describe, expect, it } from 'vitest';
import { dreamAt, dreamsOf } from './dreams';
import { planDay } from './schedule';

const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86400_000;

describe('giấc mơ', () => {
  it('ngày đi làm thì mơ thấy bug, ngày nào cũng có con mèo', () => {
    const dreams = dreamsOf(planDay(day(2027, 3, 10)));
    expect(dreams).toContain('🐛');
    expect(dreams).toContain('🐱');
    expect(new Set(dreams).size).toBe(dreams.length);
  });

  it('đi hết danh sách mới lặp lại, hai giấc liền nhau khác nhau', () => {
    for (let n = 3; n <= 12; n++) {
      const dreams = Array.from({ length: n }, (_, i) => `d${i}`);
      const seen = new Set<string>();
      for (let slot = 0; slot < n; slot++) {
        const d = dreamAt(dreams, 20500, slot);
        expect(d).not.toBe(dreamAt(dreams, 20500, slot + 1));
        seen.add(d);
      }
      expect(seen.size, `${n} giấc mơ`).toBe(n);
    }
  });

  it('không có gì để mơ thì chỉ ngủ', () => {
    expect(dreamAt([], 1, 0)).toBe('💤');
  });
});
