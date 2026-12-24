import { describe, expect, it } from 'vitest';
import { holidayName, lunarToSolar } from './holidays';
import { resolve } from './schedule';
import { hanoi, hanoiMs } from './time';

const day = (y: number, m: number, d: number) => hanoi(hanoiMs(y, m, d)).dayIndex;
const isOff = (y: number, m: number, d: number) => holidayName(day(y, m, d)) !== null;

describe('âm lịch Việt Nam', () => {
  it('đổi đúng mùng 1 Tết và Giỗ Tổ', () => {
    expect(lunarToSolar(1, 1, 2026)).toBe(day(2026, 2, 17));
    expect(lunarToSolar(1, 1, 2027)).toBe(day(2027, 2, 6));
    // 2030: Tết Việt Nam sớm hơn lịch Trung Quốc một ngày.
    expect(lunarToSolar(1, 1, 2030)).toBe(day(2030, 2, 2));
    expect(lunarToSolar(10, 3, 2027)).toBe(day(2027, 4, 16));
  });
});

describe('ngày nghỉ lễ', () => {
  it('Tết 2027 nghỉ liền 04/02 – 10/02 như thông báo', () => {
    expect(isOff(2027, 2, 3)).toBe(false);
    for (let d = 4; d <= 10; d++) expect(isOff(2027, 2, d), `${d}/2`).toBe(true);
    expect(isOff(2027, 2, 11)).toBe(false);
  });

  it('Quốc khánh 2027 nghỉ 02/09 và 03/09', () => {
    expect(isOff(2027, 9, 1)).toBe(false);
    expect(isOff(2027, 9, 2)).toBe(true);
    expect(isOff(2027, 9, 3)).toBe(true);
  });

  it('các ngày lễ còn lại và nghỉ bù khi trùng cuối tuần', () => {
    expect(isOff(2027, 1, 1)).toBe(true);
    expect(isOff(2027, 4, 16)).toBe(true);
    expect(isOff(2027, 4, 30)).toBe(true);
    expect(isOff(2027, 5, 3)).toBe(true); // 1/5 rơi vào thứ Bảy
    expect(isOff(2027, 11, 24)).toBe(true);
    expect(isOff(2026, 4, 27)).toBe(true); // Giỗ Tổ rơi vào Chủ nhật
    expect(isOff(2026, 12, 24)).toBe(false);
  });

  it('ngày lễ thì không đi làm', () => {
    const r = resolve(hanoiMs(2027, 4, 30, 10, 0));
    expect(r.weekend).toBe(true);
    expect(r.holiday).toContain('30/4');
    expect(r.plan.some((s) => s.activity === 'work' || s.activity === 'gym')).toBe(false);
  });
});
