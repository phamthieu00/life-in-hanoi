import { describe, expect, it } from 'vitest';
import { tripKm } from '../world/trips';
import { hanoi, hanoiMs } from './time';
import { fmtCount, yearSoFar } from './year';

const dayOf = (y: number, m: number, d: number) => hanoi(hanoiMs(y, m, d, 12)).dayIndex;
const num = (text: string) => Number(text.replace(/\./g, '').replace(',', '.'));

describe('tổng kết năm', () => {
  it('viết số kiểu Việt', () => {
    expect(fmtCount(987)).toBe('987');
    expect(fmtCount(1234.4)).toBe('1.234');
    expect(fmtCount(1234567)).toBe('1.234.567');
  });

  it('cả năm 2026: đủ 365 ngày, con số hợp lý', () => {
    const y = yearSoFar(dayOf(2026, 12, 31), tripKm);
    expect(y.year).toBe(2026);
    expect(y.days).toBe(365);
    expect(y.complete).toBe(true);
    const line = (id: string) => y.lines.find((l) => l.id === id)!;
    // Chừng 250 ngày đi làm, mỗi ngày quanh 8 – 11 tiếng ngồi máy.
    expect(num(line('code').value)).toBeGreaterThan(1800);
    expect(num(line('code').value)).toBeLessThan(3400);
    expect(num(line('coffee').value)).toBeGreaterThan(500);
    expect(num(line('coffee').value)).toBeLessThan(1400);
    expect(num(line('ride').value)).toBeGreaterThan(1500);
    expect(num(line('sleep').value)).toBeGreaterThan(5.5);
    expect(num(line('sleep').value)).toBeLessThan(9.5);
    expect(num(line('que').value)).toBeGreaterThan(3);
    expect(line('ride').note).toContain('Hà Nội – Sài Gòn');
  });

  it('giữa năm thì chỉ tính tới ngày đang xem', () => {
    const mid = yearSoFar(dayOf(2026, 6, 30), tripKm);
    const full = yearSoFar(dayOf(2026, 12, 31), tripKm);
    expect(mid.days).toBe(181);
    expect(mid.complete).toBe(false);
    const code = (y: typeof mid) => num(y.lines.find((l) => l.id === 'code')!.value);
    expect(code(mid)).toBeLessThan(code(full));
    expect(code(mid)).toBeGreaterThan(code(full) * 0.35);
  });

  it('ngày đầu năm vẫn ra kết quả', () => {
    const y = yearSoFar(dayOf(2027, 1, 1), tripKm);
    expect(y.year).toBe(2027);
    expect(y.days).toBe(1);
    expect(y.lines.length).toBeGreaterThan(2);
  });
});
