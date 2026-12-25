import { describe, expect, it } from 'vitest';
import { beatFor } from '../director/script';
import { resolve } from './schedule';
import { FIREWORKS_SECONDS, TET_DATES, fireworksAt, flagText, isTetMidnight, parseSeasonOverride, seasonAt } from './season';
import { lunarToSolar } from './holidays';
import { hanoi, hanoiMs } from './time';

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

describe('Trung Thu và cờ hoa', () => {
  it('Trung Thu đúng ngày rằm tháng 8 âm lịch, từ 7 ngày trước đến hết ngày rằm', () => {
    for (const [y, m, d] of [
      [2025, 10, 6],
      [2026, 9, 25],
      [2027, 9, 15],
      [2028, 10, 3],
    ]) {
      const full = hanoiMs(y, m, d);
      expect(seasonAt(full + 20 * 3600_000), `${y}`).toBe('trungthu');
      expect(seasonAt(full + 86400_000 - 1000), `${y}`).toBe('trungthu');
      expect(seasonAt(full + 86400_000), `${y} +1`).toBeNull();
      expect(seasonAt(full - 7 * 86400_000), `${y} -7`).toBe('trungthu');
      expect(seasonAt(full - 7 * 86400_000 - 1000), `${y} -8`).not.toBe('trungthu');
    }
  });

  it('cờ hoa đúng ba đợt, mỗi đợt một câu', () => {
    const spans: [number, number, number, number, string][] = [
      [4, 29, 5, 1, '30/4'],
      [8, 30, 9, 3, '2/9'],
      [10, 9, 10, 10, '10/10'],
    ];
    for (const [m0, d0, m1, d1, word] of spans) {
      const from = hanoiMs(2027, m0, d0);
      const to = hanoiMs(2027, m1, d1, 23, 59, 59);
      for (const ms of [from, to]) {
        expect(seasonAt(ms)).toBe('cohoa');
        expect(flagText(ms)).toContain(word);
      }
      expect(seasonAt(from - 1000)).not.toBe('cohoa');
      expect(seasonAt(to + 1000)).not.toBe('cohoa');
    }
  });

  it('trùng nhau thì cờ hoa thắng', () => {
    // Quét nhiều năm để chắc chắn có năm trùng.
    let clash = 0;
    for (let y = 2025; y <= 2060; y++) {
      const full = lunarToSolar(15, 8, y);
      for (let d = full - 7; d <= full; d++) {
        const t = hanoi(d * 86400_000);
        const n = t.month * 100 + t.day;
        const flags = (n >= 830 && n <= 903) || n === 1009 || n === 1010;
        if (flags) clash++;
        expect(seasonAt(d * 86400_000)).toBe(flags ? 'cohoa' : 'trungthu');
      }
    }
    expect(clash).toBeGreaterThan(0);
  });

  it('nhận giá trị ép mới', () => {
    expect(parseSeasonOverride('?season=trungthu')).toBe('trungthu');
    expect(parseSeasonOverride('?season=cohoa')).toBe('cohoa');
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

describe('pháo hoa', () => {
  const fire = (y: number, m: number, d: number, h: number, min = 0, s = 0) => fireworksAt(hanoiMs(y, m, d, h, min, s));

  it.each([
    ['Tết Dương lịch', 1, 1, 0, 'duonglich', 'Chúc mừng năm mới 2027!'],
    ['30/4', 4, 30, 21, 'thongnhat', 'Mừng ngày Thống nhất 30/4!'],
    ['2/9', 9, 2, 21, 'quockhanh', 'Mừng Quốc khánh 2/9!'],
    ['10/10', 10, 10, 21, 'thudo', 'Mừng Giải phóng Thủ đô 10/10!'],
    ['Tết Nguyên đán', 2, 6, 0, 'tet', 'Chúc mừng năm mới!'],
  ] as const)('%s: đúng 15 phút, đúng lời chúc, hôm trước và hôm sau không bắn', (_name, m, d, h, key, greeting) => {
    const start = hanoiMs(2027, m, d, h);
    expect(fireworksAt(start - 1000)).toBeNull();
    expect(fireworksAt(start)).toMatchObject({ key, greeting });
    expect(fireworksAt(start + 899_000)?.key).toBe(key);
    expect(fireworksAt(start + 900_000)).toBeNull();
    for (const off of [-1, 1]) expect(fireworksAt(start + off * 86400_000 + 60_000)).toBeNull();
  });

  it('giao thừa Âm lịch có ở mọi năm trong bảng, các dịp Dương lịch thì năm nào cũng có', () => {
    for (const [y, m, d] of TET_DATES) expect(fire(y, m, d, 0, 5)?.key, `${y}`).toBe('tet');
    for (const y of [2024, 2030, 2040]) {
      expect(fire(y, 1, 1, 0, 1)?.greeting).toContain(String(y));
      expect(fire(y, 9, 2, 21, 5)?.key).toBe('quockhanh');
    }
  });

  it('cả năm chỉ bắn đúng năm buổi', () => {
    const days = new Set<string>();
    for (let ms = hanoiMs(2027, 1, 1); ms < hanoiMs(2028, 1, 1); ms += 300_000) {
      const show = fireworksAt(ms);
      if (show) days.add(show.key);
    }
    expect([...days].sort()).toEqual(['duonglich', 'quockhanh', 'tet', 'thongnhat', 'thudo']);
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
    expect(bubbles(2027, 2, 6, 3, 0)).toEqual(['💤']);
  });
});
