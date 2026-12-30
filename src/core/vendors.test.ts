import { describe, expect, it } from 'vitest';
import { VENDOR_KINDS, basketOf, criesOf, flowersOf, vendorShare } from './vendors';

describe('hàng rong', () => {
  it('đêm khuya không ai ra phố', () => {
    for (const kind of VENDOR_KINDS) for (const h of [0, 2, 4, 22.5, 23.9]) expect(vendorShare(kind, h)).toBe(0);
  });

  it('bánh mì đông nhất lúc sáng sớm và chiều tối, thưa hơn buổi trưa', () => {
    expect(vendorShare('banhmi', 7)).toBe(1);
    expect(vendorShare('banhmi', 18)).toBe(1);
    expect(vendorShare('banhmi', 12)).toBeCloseTo(0.35);
  });

  it('gánh hàng tránh nắng trưa, xe hoa đi suốt ngày', () => {
    expect(vendorShare('ganh', 12.5)).toBeLessThan(vendorShare('ganh', 9));
    expect(vendorShare('flowers', 12.5)).toBe(1);
    expect(vendorShare('flowers', 19)).toBe(0);
  });

  it('mưa to thì về hết, mưa bụi vẫn đi', () => {
    for (const kind of VENDOR_KINDS) {
      expect(vendorShare(kind, 8, 0.9)).toBe(0);
      expect(vendorShare(kind, 8, 0.1)).toBe(vendorShare(kind, 8));
    }
  });

  it('luôn trong khoảng 0 – 1', () => {
    for (const kind of VENDOR_KINDS) {
      for (let h = 0; h < 24; h += 0.25) {
        const v = vendorShare(kind, h, 0.3);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });

  it('mùa nào hoa nấy, Tết thì đào quất', () => {
    expect(flowersOf(6).name).toBe('sen');
    expect(flowersOf(11).name).toBe('cúc họa mi');
    expect(flowersOf(2, 'tet').name).toBe('đào và quất');
    expect(flowersOf(12, 'noel').name).toBe('tuyết mai');
    for (let m = 1; m <= 12; m++) {
      expect(flowersOf(m).colors.length).toBeGreaterThan(1);
      expect(basketOf(m).colors.length).toBeGreaterThan(1);
    }
    expect(basketOf(6).name).toBe('vải thiều');
  });

  it('câu rao nhắc đúng món đang bán', () => {
    expect(criesOf('ganh', 6)[0]).toContain('vải thiều');
    expect(criesOf('flowers', 4)[0]).toContain('Loa kèn');
    expect(criesOf('banhmi', 4).length).toBeGreaterThan(1);
  });
});
