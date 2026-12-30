import { describe, expect, it } from 'vitest';
import { dragonfliesLow, fallingAt, firefliesOut, kitesUp, lanternsUp, rainbowAfter } from './ambient';

describe('fallingAt', () => {
  it('cánh đào dịp Tết dù rơi vào tháng 1', () => {
    expect(fallingAt(1, 'tet')).toBe('petals');
    expect(fallingAt(1, null)).toBeNull();
  });

  it('cánh hoa mùa xuân, lá vàng mùa thu, mùa khác không có gì', () => {
    expect(fallingAt(3, null)).toBe('petals');
    expect(fallingAt(10, 'cohoa')).toBe('leaves');
    expect(fallingAt(11, null)).toBe('leaves');
    expect(fallingAt(6, null)).toBeNull();
    expect(fallingAt(12, 'noel')).toBeNull();
  });
});

describe('kitesUp', () => {
  it('chỉ có diều chiều mùa hè', () => {
    expect(kitesUp(16.5, 6)).toBe(true);
    expect(kitesUp(12, 6)).toBe(false);
    expect(kitesUp(19, 6)).toBe(false);
    expect(kitesUp(16.5, 12)).toBe(false);
  });
});

describe('lanternsUp, firefliesOut', () => {
  it('đèn trời chỉ thả dịp Tết và Trung Thu', () => {
    expect(lanternsUp('tet')).toBe(true);
    expect(lanternsUp('trungthu')).toBe(true);
    expect(lanternsUp('noel')).toBe(false);
    expect(lanternsUp(null)).toBe(false);
  });

  it('đom đóm chỉ có vào mùa ấm', () => {
    expect(firefliesOut(6)).toBe(true);
    expect(firefliesOut(1)).toBe(false);
  });
});

describe('dragonfliesLow', () => {
  it('chỉ bay thấp vào ngày ấm, ban ngày, lúc sắp mưa', () => {
    expect(dragonfliesLow(1, 6, 0)).toBe(1);
    expect(dragonfliesLow(0.6, 9, 0.2)).toBe(0.6);
    expect(dragonfliesLow(0, 6, 0)).toBe(0);
    expect(dragonfliesLow(1, 12, 0)).toBe(0);
    expect(dragonfliesLow(1, 6, 0.9)).toBe(0);
  });
});

describe('rainbowAfter', () => {
  it('chỉ có khi vừa tạnh mưa và trời còn nắng', () => {
    expect(rainbowAfter(0.6, 0, 0.4, 0)).toBe(1);
    // Đang mưa, chưa từng mưa, ban đêm, giữa trưa, sương mù.
    expect(rainbowAfter(0.6, 0.5, 0.4, 0)).toBe(0);
    expect(rainbowAfter(0, 0, 0.4, 0)).toBe(0);
    expect(rainbowAfter(0.6, 0, -0.3, 0)).toBe(0);
    expect(rainbowAfter(0.6, 0, 0.95, 0)).toBe(0);
    expect(rainbowAfter(0.6, 0, 0.4, 0.8)).toBe(0);
  });
});
