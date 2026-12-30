import { describe, expect, it } from 'vitest';
import { BLOOMS, bloomOf, crownColor } from './flowers';

describe('mùa hoa', () => {
  it('đủ mười hai tháng, mỗi tháng có tên, màu và tỉ lệ hợp lý', () => {
    for (let month = 1; month <= 12; month++) {
      const b = BLOOMS[month];
      expect(b.name.length).toBeGreaterThan(4);
      expect(b.colors.length).toBeGreaterThan(0);
      for (const c of b.colors) expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(b.share).toBeGreaterThan(0.1);
      expect(b.share).toBeLessThan(0.4);
    }
    expect(bloomOf(5).name).toContain('phượng');
    expect(bloomOf(10).name).toContain('hoa sữa');
  });

  it('chỉ một phần cây đổi màu, phần còn lại giữ màu xanh', () => {
    for (const month of [1, 5, 10]) {
      let changed = 0;
      for (let i = 0; i < 1000; i++) {
        const c = crownColor(i, month, '#5fb85a');
        if (c !== '#5fb85a') {
          changed++;
          expect(BLOOMS[month].colors).toContain(c);
        }
      }
      expect(changed / 1000).toBeGreaterThan(BLOOMS[month].share - 0.06);
      expect(changed / 1000).toBeLessThan(BLOOMS[month].share + 0.06);
    }
  });

  it('cùng cây cùng tháng thì cùng màu', () => {
    expect(crownColor(42, 6, '#4ea651')).toBe(crownColor(42, 6, '#4ea651'));
  });
});
