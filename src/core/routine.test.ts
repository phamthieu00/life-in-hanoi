import { describe, expect, it } from 'vitest';
import { GYM_SPLIT, HOME_DISHES } from '../config/routine';
import { dowOf, isWorkday, morningChores, nightOf, rotate, routineOf, sometimes } from './routine';

const FIRST = Date.UTC(2026, 11, 21) / 86400_000; // thứ Hai
const DAYS = Array.from({ length: 2000 }, (_, i) => FIRST + i);

describe('lựa chọn theo ngày', () => {
  it('cùng một ngày luôn cho cùng kết quả', () => {
    for (const day of DAYS.slice(0, 50)) expect(routineOf(day)).toEqual(routineOf(day));
  });

  it('buổi tập theo thứ trong tuần', () => {
    expect(dowOf(FIRST)).toBe(1);
    for (let i = 0; i < 5; i++) expect(routineOf(FIRST + i).gym).toBe(GYM_SPLIT[i + 1]);
    expect(new Set(Object.values(GYM_SPLIT)).size).toBe(5);
  });

  it('việc thi thoảng đúng tỉ lệ và không rơi vào hai ngày liền nhau', () => {
    const hits = DAYS.map((d) => sometimes(d, 101, 0.2));
    const rate = hits.filter(Boolean).length / hits.length;
    expect(Math.abs(rate - 0.2)).toBeLessThan(0.04);
    hits.forEach((h, i) => expect(h && hits[i - 1]).toBeFalsy());
  });

  it('món ăn xoay đủ một vòng và không lặp lại trong ba ngày', () => {
    const turns = Array.from({ length: 900 }, (_, i) => rotate(HOME_DISHES, i, 149));
    for (let c = 0; c < 100; c++) expect(new Set(turns.slice(c * 9, c * 9 + 9)).size).toBe(9);
    turns.forEach((dish, i) => expect(turns.slice(Math.max(0, i - 6), i)).not.toContain(dish));
  });

  it('cơm hộp là đồ ăn tối qua, hoặc món vừa nấu buổi sáng', () => {
    for (const day of DAYS.filter(isWorkday)) {
      const today = routineOf(day);
      const last = routineOf(day - 1);
      if (today.morningCook) {
        expect(today.bento).toBe(today.dayMeal.name);
        expect(today.lunchOut).toBe(false);
      } else if (last.eveningOut === 'dinner' || nightOf(day - 1) === 'beer' || last.dinner.bowl) expect(today.bento).toBe('cơm rang trứng');
      else expect(today.bento).toBe(last.dinner.name);
    }
  });

  it('ngày nghỉ không tăng ca, không ăn trưa ngoài', () => {
    for (const day of DAYS.filter((d) => !isWorkday(d))) {
      expect(routineOf(day)).toMatchObject({ overtime: false, lunchOut: false, eveningOut: null, morningCook: false });
    }
  });

  it('việc buổi sáng: không trùng, đổi thứ tự, xếp cơm hộp sau cùng', () => {
    const seen = new Set<string>();
    let coffee = 0;
    for (const day of DAYS) {
      const chores = morningChores(day, true);
      expect(new Set(chores).size).toBe(chores.length);
      expect(chores.length).toBeGreaterThan(1);
      expect(chores[chores.length - 1]).toBe('pack');
      seen.add(chores.join());
      if (chores.includes('coffee')) coffee++;
    }
    expect(seen.size).toBeGreaterThan(40);
    expect(Math.abs(coffee / DAYS.length - 0.95)).toBeLessThan(0.03);
  });
});
