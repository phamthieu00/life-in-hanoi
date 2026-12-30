import { describe, expect, it } from 'vitest';
import { MIN_GAP, STRIKE_S, lightningAt, strikeIn, thunderBetween, thunderDelay } from './lightning';
import { hanoi, hanoiMs } from './time';
import { HEAT_TEMP, SOON_MINUTES, fromCode, parseForced, rainJustNow, simulated, simulatedSoon, soonFrom } from './weather';

const HOUR = 3600_000;
const YEAR = Array.from({ length: 365 * 24 }, (_, i) => hanoiMs(2027, 1, 1) + i * HOUR);

describe('thời tiết mô phỏng', () => {
  it('mọi giá trị nằm trong khoảng hợp lệ', () => {
    for (const ms of YEAR) {
      const w = simulated(ms);
      for (const k of ['rain', 'fog', 'storm'] as const) {
        expect(w[k]).toBeGreaterThanOrEqual(0);
        expect(w[k]).toBeLessThanOrEqual(1);
      }
      expect(w.temp).toBeGreaterThan(8);
      expect(w.temp).toBeLessThan(41);
    }
  });

  it('sương mù chỉ có buổi sáng tháng 12 – 4', () => {
    const foggy = YEAR.filter((ms) => simulated(ms).fog > 0).map(hanoi);
    expect(foggy.length).toBeGreaterThan(20);
    for (const t of foggy) {
      expect([12, 1, 2, 3, 4]).toContain(t.month);
      expect(t.secOfDay / 3600).toBeLessThan(10);
    }
  });

  it('giông chỉ có chiều tối tháng 5 – 9, và giông thì mưa to', () => {
    const stormy = YEAR.filter((ms) => simulated(ms).storm > 0);
    expect(stormy.length).toBeGreaterThan(20);
    for (const ms of stormy) {
      const t = hanoi(ms);
      expect(t.month).toBeGreaterThanOrEqual(5);
      expect(t.month).toBeLessThanOrEqual(9);
      expect(t.secOfDay / 3600).toBeGreaterThanOrEqual(13);
      expect(simulated(ms).rain).toBeGreaterThan(0.7);
    }
  });

  it('có những ngày nắng nóng, chỉ vào mùa hè và ban ngày', () => {
    const hot = YEAR.filter((ms) => simulated(ms).temp >= HEAT_TEMP).map(hanoi);
    expect(hot.length).toBeGreaterThan(10);
    for (const t of hot) {
      expect(t.month).toBeGreaterThanOrEqual(5);
      expect(t.month).toBeLessThanOrEqual(8);
      expect(t.secOfDay / 3600).toBeGreaterThan(9);
      expect(t.secOfDay / 3600).toBeLessThan(21);
    }
  });
});

describe('mã thời tiết và tham số địa chỉ', () => {
  it('đọc mã của Open-Meteo', () => {
    expect(fromCode(0, 0)).toEqual({ rain: 0, fog: 0, storm: 0 });
    expect(fromCode(45, 0)).toEqual({ rain: 0, fog: 1, storm: 0 });
    expect(fromCode(48, 0).fog).toBe(1);
    expect(fromCode(61, 0.3)).toEqual({ rain: 0.4, fog: 0, storm: 0 });
    for (const code of [95, 96, 99]) {
      const w = fromCode(code, 0);
      expect(w.storm).toBe(1);
      expect(w.rain).toBeGreaterThan(0.5);
    }
  });

  it('?weather= và ?rain= ép được, giá trị lạ thì bỏ qua', () => {
    expect(parseForced('?weather=fog')).toEqual({ rain: 0, fog: 1, storm: 0 });
    expect(parseForced('?weather=storm')).toMatchObject({ storm: 1 });
    expect(parseForced('?weather=heat')!.temp).toBeGreaterThanOrEqual(HEAT_TEMP);
    expect(parseForced('?weather=clear')).toMatchObject({ rain: 0, fog: 0, storm: 0 });
    expect(parseForced('?weather=tuyet')).toEqual({});
    expect(parseForced('')).toEqual({});
    expect(parseForced('?rain=0.5')).toEqual({ rain: 0.5 });
    expect(parseForced('?rain=9')).toEqual({ rain: 1 });
    // Ép tạnh thì cũng hết giông.
    expect(parseForced('?rain=0')).toEqual({ rain: 0, storm: 0 });
    expect(parseForced('?weather=fog&rain=1')).toEqual({ rain: 1, fog: 1, storm: 0 });
  });
});

describe('sét', () => {
  const strikes = Array.from({ length: 5000 }, (_, i) => strikeIn(i)).filter((s) => s !== null);

  it('hai lần sét cách nhau ít nhất 8 giây, mỗi lần tối đa hai nháy', () => {
    expect(strikes.length).toBeGreaterThan(3000);
    for (let i = 1; i < strikes.length; i++) expect(strikes[i].at - (strikes[i - 1].at + STRIKE_S)).toBeGreaterThanOrEqual(MIN_GAP - 1e-6);
    for (const s of strikes) expect(s.flashes).toBeLessThanOrEqual(2);
  });

  it('số lần sáng bừng lên đếm được trong bất kỳ giây nào không quá hai', () => {
    const rises: number[] = [];
    let last = 0;
    for (let t = 0; t < 3000; t += 0.01) {
      const k = lightningAt(t)?.k ?? 0;
      expect(k).toBeLessThanOrEqual(1);
      if (k > last + 0.1) rises.push(t);
      last = k;
    }
    expect(rises.length).toBeGreaterThan(100);
    for (let i = 2; i < rises.length; i++) expect(rises[i] - rises[i - 2]).toBeGreaterThan(1);
  });

  it('mỗi lần sét có đúng một tiếng sấm, tới sau ánh chớp', () => {
    let n = 0;
    for (let t = 0; t < 14 * 300; t += 0.08) n += thunderBetween(t, t + 0.08).length;
    const expected = strikes.filter((s) => s.at + thunderDelay(s) <= 14 * 300).length;
    expect(Math.abs(n - expected)).toBeLessThanOrEqual(1);
    for (const s of strikes) expect(thunderDelay(s)).toBeGreaterThan(0);
  });
});

describe('sắp mưa', () => {
  const STEP = 5 * 60_000;
  const SUMMER = Array.from({ length: 60 * 288 }, (_, i) => hanoiMs(2027, 6, 1) + i * STEP);

  it('đang mưa thì không còn là "sắp mưa"', () => {
    for (const ms of SUMMER) if (simulated(ms).rain > 0) expect(simulatedSoon(ms)).toBe(0);
  });

  it('báo trước mọi cơn mưa, và chỉ báo khi mưa thật sự tới', () => {
    let warned = 0;
    for (let i = 1; i < SUMMER.length; i++) {
      const ms = SUMMER[i];
      const starts = simulated(ms).rain > 0 && simulated(SUMMER[i - 1]).rain === 0;
      if (starts) expect(simulatedSoon(SUMMER[i - 1])).toBe(1);
      const soon = simulatedSoon(ms);
      expect(soon).toBeGreaterThanOrEqual(0);
      expect(soon).toBeLessThanOrEqual(1);
      if (soon > 0) {
        warned++;
        let rains = false;
        for (let lead = 5; lead <= SOON_MINUTES; lead += 5) rains ||= simulated(ms + lead * 60_000).rain > 0;
        expect(rains).toBe(true);
      }
    }
    expect(warned).toBeGreaterThan(20);
  });

  it('càng gần cơn mưa càng rõ', () => {
    const start = SUMMER.findIndex((ms, i) => i > 8 && simulated(ms).rain > 0 && SUMMER.slice(i - 8, i).every((m) => simulated(m).rain === 0));
    expect(start).toBeGreaterThan(0);
    expect(simulatedSoon(SUMMER[start - 1])).toBeGreaterThan(simulatedSoon(SUMMER[start - 6]));
  });

  it('dự báo thật: bỏ khung 15 phút hiện tại, chỉ xét ba khung sau', () => {
    expect(soonFrom([0, 0, 0, 0])).toBe(0);
    expect(soonFrom([2, 0, 0, 0])).toBe(0);
    expect(soonFrom([0, 0, 0.4, 0])).toBe(1);
    expect(soonFrom([0, 0.05, 0, 0])).toBe(0);
    expect(soonFrom([])).toBe(0);
  });
});

describe('vừa tạnh mưa', () => {
  const STEP = 5 * 60_000;
  const SUMMER = Array.from({ length: 40 * 288 }, (_, i) => hanoiMs(2027, 6, 1) + i * STEP);

  it('ngay sau cơn mưa thì còn nhớ, quá nửa tiếng thì quên', () => {
    let ends = 0;
    for (let i = 1; i < SUMMER.length - 12; i++) {
      const ended = simulated(SUMMER[i]).rain === 0 && simulated(SUMMER[i - 1]).rain > 0;
      if (!ended) continue;
      ends++;
      expect(rainJustNow(SUMMER[i], false)).toBeGreaterThan(0.2);
      // Nửa tiếng sau, nếu trong lúc đó không mưa lại.
      const dry = SUMMER.slice(i, i + 7).every((ms) => simulated(ms).rain === 0);
      if (dry) expect(rainJustNow(SUMMER[i + 6], false)).toBe(0);
    }
    expect(ends).toBeGreaterThan(10);
  });

  it('không mưa thì không có gì để nhớ', () => {
    const dry = SUMMER.find((ms, i) => i > 12 && SUMMER.slice(i - 12, i + 1).every((m) => simulated(m).rain === 0))!;
    expect(rainJustNow(dry, false)).toBe(0);
  });
});

describe('ép nhiệt độ qua URL', () => {
  it('đọc ?temp= và giữ trong khoảng hợp lý', () => {
    expect(parseForced('?temp=12').temp).toBe(12);
    expect(parseForced('?temp=99').temp).toBe(45);
    expect(parseForced('?temp=').temp).toBeUndefined();
    expect(parseForced('?weather=heat&temp=20').temp).toBe(20);
    expect(parseForced('?weather=fog').temp).toBeUndefined();
  });
});
