import { describe, expect, it } from 'vitest';
import { lunarToSolar, solarToLunar } from './holidays';
import { calendarPage, canChi, leftLabel, lunarLabel, lunarLine, upcoming } from './lunar';
import { TET_DATES } from './season';

const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86400_000;

describe('solarToLunar', () => {
  it('mùng 1 Tết trong bảng là 1/1 âm lịch của đúng năm đó', () => {
    for (const [y, m, d] of TET_DATES) expect(solarToLunar(day(y, m, d)), `${y}`).toEqual({ day: 1, month: 1, year: y, leap: false });
  });

  it('hôm trước Tết vẫn là tháng Chạp năm cũ', () => {
    const eve = solarToLunar(day(2027, 2, 5));
    expect(eve.month).toBe(12);
    expect(eve.year).toBe(2026);
    expect(eve.day).toBeGreaterThanOrEqual(29);
  });

  it('đi rồi về qua lunarToSolar cho mọi ngày không nhuận trong mười năm', () => {
    for (let d = day(2025, 1, 1); d < day(2035, 12, 31); d += 3) {
      const l = solarToLunar(d);
      expect(l.day).toBeGreaterThanOrEqual(1);
      expect(l.day).toBeLessThanOrEqual(30);
      if (!l.leap) expect(lunarToSolar(l.day, l.month, l.year), `ngày ${d}`).toBe(d);
    }
  });

  it('năm 2025 nhuận tháng 6', () => {
    // 25/07/2025 là mùng 1 tháng 6 nhuận năm Ất Tỵ.
    expect(solarToLunar(day(2025, 7, 25))).toEqual({ day: 1, month: 6, year: 2025, leap: true });
    expect(solarToLunar(day(2025, 6, 25))).toEqual({ day: 1, month: 6, year: 2025, leap: false });
  });
});

describe('cách gọi ngày âm', () => {
  it('can chi theo năm', () => {
    expect(canChi(2026)).toBe('Bính Ngọ');
    expect(canChi(2027)).toBe('Đinh Mùi');
    expect(canChi(2024)).toBe('Giáp Thìn');
  });

  it('mùng, rằm, Giêng, Chạp', () => {
    expect(lunarLabel({ day: 3, month: 1, year: 2027, leap: false })).toBe('mùng 3 tháng Giêng');
    expect(lunarLabel({ day: 15, month: 8, year: 2027, leap: false })).toBe('rằm tháng 8');
    expect(lunarLabel({ day: 23, month: 12, year: 2026, leap: false })).toBe('23 tháng Chạp');
    expect(lunarLabel({ day: 12, month: 6, year: 2025, leap: true })).toBe('12 tháng 6 nhuận');
    expect(lunarLine(day(2027, 2, 6))).toBe('mùng 1 tháng Giêng · Đinh Mùi');
  });
});

describe('upcoming', () => {
  it('cuối tháng 12: Tết Dương lịch trước, rồi Tết Nguyên đán', () => {
    const [first, tet] = upcoming(day(2026, 12, 30));
    expect(first).toMatchObject({ name: 'Tết Dương lịch', left: 2 });
    expect(tet).toMatchObject({ name: 'Tết Nguyên đán', left: 38 });
  });

  it('đúng ngày thì còn 0 ngày và không lặp lại', () => {
    const list = upcoming(day(2027, 2, 6));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Tết Nguyên đán', left: 0 });
    expect(leftLabel(0)).toBe('hôm nay');
    expect(leftLabel(1)).toBe('ngày mai');
    expect(leftLabel(38)).toBe('còn 38 ngày');
  });

  it('ngày nào cũng có ít nhất một dịp phía trước', () => {
    for (let d = day(2026, 1, 1); d < day(2028, 1, 1); d += 5) {
      const list = upcoming(d);
      expect(list.length).toBeGreaterThanOrEqual(1);
      for (const o of list) expect(o.left).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('calendarPage', () => {
  it('ngày thường: in thứ, ngày dương và ngày âm', () => {
    const p = calendarPage(day(2026, 12, 30));
    expect(p.head).toBe('THÁNG 12 · 2026');
    expect(p.day).toBe(30);
    expect(p.weekday).toBe('THỨ TƯ');
    expect(p.lunarDay).toBe(22);
    expect(p.lunarLine).toBe('tháng 11 · năm Bính Ngọ');
    expect(p.red).toBe(false);
    expect(p.note).toBe('');
  });

  it('Chủ nhật và ngày lễ in đỏ, có ghi tên dịp', () => {
    expect(calendarPage(day(2026, 12, 27)).red).toBe(true);
    const tet = calendarPage(day(2027, 2, 6));
    expect(tet.red).toBe(true);
    expect(tet.lunarDay).toBe(1);
    expect(tet.lunarLine).toBe('tháng Giêng · năm Đinh Mùi');
    expect(tet.note).not.toBe('');
    // Giáng sinh không được nghỉ nhưng vẫn ghi trên tờ lịch.
    const noel = calendarPage(day(2026, 12, 25));
    expect(noel.note).toBe('Giáng sinh');
    expect(noel.red).toBe(false);
  });
});
