import { describe, expect, it } from 'vitest';
import { fallingAt, firefliesOut, kitesUp, lanternsUp } from './ambient';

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
