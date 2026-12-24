import { describe, expect, it } from 'vitest';
import { beatFor } from '../director/script';
import { resolve } from './schedule';
import { FIREWORKS_SECONDS, TET_DATES, isTetMidnight, parseSeasonOverride, seasonAt } from './season';
import { hanoiMs } from './time';

const at = (y: number, m: number, d: number, h = 12, min = 0, s = 0) => seasonAt(hanoiMs(y, m, d, h, min, s));

describe('mùa Noel', () => {
  it('bắt đầu 00:00 ngày 1/12 và kết thúc hết ngày 26/12 (giờ Hà Nội)', () => {
    expect(at(2026, 11, 30, 23, 59, 59)).toBeNull();
    expect(at(2026, 12, 1, 0, 0, 0)).toBe('noel');
    expect(at(2026, 12, 24, 10, 15)).toBe('noel');
    expect(at(2026, 12, 26, 23, 59, 59)).toBe('noel');
    expect(at(2026, 12, 27, 0, 0, 0)).toBeNull();
    expect(at(2026, 12, 31)).toBeNull();
  });

  it('năm nào cũng có, kể cả ngoài bảng ngày Tết', () => {
    for (const year of [2020, 2025, 2030, 2040]) expect(at(year, 12, 20)).toBe('noel');
  });

  it('tính theo ngày Hà Nội chứ không theo ngày UTC', () => {
    // 17:30 UTC ngày 30/11 đã là 00:30 ngày 1/12 ở Hà Nội.
    expect(seasonAt(Date.UTC(2026, 10, 30, 17, 30))).toBe('noel');
    expect(seasonAt(Date.UTC(2026, 10, 30, 16, 59))).toBeNull();
    // 17:00 UTC ngày 26/12 đã sang ngày 27/12 ở Hà Nội.
    expect(seasonAt(Date.UTC(2026, 11, 26, 16, 59, 59))).toBe('noel');
    expect(seasonAt(Date.UTC(2026, 11, 26, 17, 0))).toBeNull();
  });
});

describe('mùa Tết', () => {
  it('kéo dài từ 7 ngày trước tới hết 7 ngày sau mùng 1 (Tết 2027 là 06/02)', () => {
    expect(at(2027, 1, 29, 23, 59, 59)).toBeNull();
    expect(at(2027, 1, 30, 0, 0, 0)).toBe('tet');
    expect(at(2027, 2, 6, 10, 15)).toBe('tet');
    expect(at(2027, 2, 13, 23, 59, 59)).toBe('tet');
    expect(at(2027, 2, 14, 0, 0, 0)).toBeNull();
  });

  it('đúng cho mọi năm trong bảng', () => {
    expect(TET_DATES.map(([y]) => y)).toEqual([2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035]);
    for (const [y, m, d] of TET_DATES) {
      expect(at(y, m, d), `${y}`).toBe('tet');
      expect(seasonAt(hanoiMs(y, m, d) - 7 * 86400_000), `${y} -7`).toBe('tet');
      expect(seasonAt(hanoiMs(y, m, d) - 7 * 86400_000 - 1000), `${y} -8`).toBeNull();
      expect(seasonAt(hanoiMs(y, m, d, 23, 59, 59) + 7 * 86400_000), `${y} +7`).toBe('tet');
      expect(seasonAt(hanoiMs(y, m, d) + 8 * 86400_000), `${y} +8`).toBeNull();
    }
  });

  it('năm 2030 lấy ngày 02/02 theo lịch Việt Nam', () => {
    expect(TET_DATES.find(([y]) => y === 2030)).toEqual([2030, 2, 2]);
    expect(isTetMidnight(hanoiMs(2030, 2, 2, 0, 5))).toBe(true);
    expect(isTetMidnight(hanoiMs(2030, 2, 3, 0, 5))).toBe(false);
  });

  it('ngoài bảng thì không có Tết', () => {
    expect(at(2024, 2, 10)).toBeNull();
    expect(at(2036, 1, 28)).toBeNull();
  });

  it('ngày thường trong năm không có mùa nào', () => {
    expect(at(2026, 10, 15, 10, 15)).toBeNull();
    expect(at(2027, 6, 1)).toBeNull();
  });
});

describe('giao thừa', () => {
  it('chỉ là 15 phút đầu của ngày mùng 1', () => {
    expect(FIREWORKS_SECONDS).toBe(15 * 60);
    expect(isTetMidnight(hanoiMs(2027, 2, 5, 23, 59, 59))).toBe(false);
    expect(isTetMidnight(hanoiMs(2027, 2, 6, 0, 0, 0))).toBe(true);
    expect(isTetMidnight(hanoiMs(2027, 2, 6, 0, 5))).toBe(true);
    expect(isTetMidnight(hanoiMs(2027, 2, 6, 0, 14, 59))).toBe(true);
    expect(isTetMidnight(hanoiMs(2027, 2, 6, 0, 15, 0))).toBe(false);
    expect(isTetMidnight(hanoiMs(2027, 2, 7, 0, 5))).toBe(false);
    expect(isTetMidnight(hanoiMs(2026, 12, 25, 0, 5))).toBe(false);
  });

  it('tính theo giờ Hà Nội', () => {
    // 17:05 UTC ngày 05/02/2027 là 00:05 ngày 06/02 ở Hà Nội.
    expect(isTetMidnight(Date.UTC(2027, 1, 5, 17, 5))).toBe(true);
    expect(isTetMidnight(Date.UTC(2027, 1, 6, 0, 5))).toBe(false);
  });
});

describe('ép mùa qua địa chỉ trang', () => {
  it('nhận noel, tet, none', () => {
    expect(parseSeasonOverride('?season=noel')).toBe('noel');
    expect(parseSeasonOverride('?t=2026-10-15T10:15&season=tet&speed=60')).toBe('tet');
    expect(parseSeasonOverride('?season=NONE')).toBe('none');
  });

  it('bỏ qua giá trị lạ hoặc thiếu', () => {
    expect(parseSeasonOverride('')).toBeNull();
    expect(parseSeasonOverride('?t=09:15')).toBeNull();
    expect(parseSeasonOverride('?season=halloween')).toBeNull();
  });
});

describe('câu thoại theo mùa', () => {
  const bubbles = (y: number, m: number, d: number, h: number, min = 0) => beatFor(resolve(hanoiMs(y, m, d, h, min))).bubbles;
  const festive = (list: string[]) => list.filter((b) => /Noel|Giáng sinh|Ho ho ho|Tết|năm mới|Năm mới|Lì xì|Bánh chưng|bánh chưng|Khai bút|cành đào|đầu năm|Cờ đỏ|cây thông|Ở nhà một mình|dây đèn|mùng|Lạnh thế này|Phố lên đèn/.test(b));

  it('ngày thường giữ nguyên các câu sẵn có', () => {
    const list = bubbles(2026, 10, 15, 23, 15);
    expect(list.length).toBeGreaterThan(0);
    expect(festive(list)).toEqual([]);
  });

  it('mùa Noel và Tết trộn thêm một hai câu, không bỏ câu cũ', () => {
    // 06:31 ngày đi làm luôn là lúc vừa dậy đi tập: câu thoại của đoạn này không đổi theo ngày.
    const plain = bubbles(2026, 10, 15, 6, 31);
    const noel = bubbles(2026, 12, 24, 6, 31);
    expect(noel.slice(0, plain.length)).toEqual(plain);
    expect(noel.length - plain.length).toBeGreaterThanOrEqual(1);
    expect(noel.length - plain.length).toBeLessThanOrEqual(2);
    expect(festive(noel).length).toBe(noel.length - plain.length);

    const tet = bubbles(2027, 2, 1, 6, 31);
    expect(tet.slice(0, plain.length)).toEqual(plain);
    expect(festive(tet).length).toBe(tet.length - plain.length);
    expect(festive(tet).length).toBeGreaterThanOrEqual(1);
  });

  it('lúc ngủ vẫn chỉ có 💤', () => {
    expect(bubbles(2026, 12, 25, 3, 0)).toEqual(['💤']);
    expect(bubbles(2027, 2, 6, 0, 5)).toEqual(['💤']);
  });
});
