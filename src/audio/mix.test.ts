import { describe, expect, it } from 'vitest';
import { cicadaSeason, computeMix, trafficDensity, type MixInput } from './mix';

const base: MixInput = {
  scene: 'room',
  ride: null,
  rain: 0,
  night: 0,
  hour: 10,
  asleep: false,
  cooking: false,
  petting: false,
  overview: false,
};

const CONTINUOUS = ['traffic', 'engine', 'rain', 'room', 'office', 'murmur', 'crickets', 'cicadas', 'sizzle', 'purr'] as const;
const ONE_SHOTS = ['horns', 'passes', 'clinks', 'meows'] as const;

describe('mức trộn âm thanh', () => {
  it('giờ cao điểm đông xe hơn ban ngày, ban ngày đông hơn nửa đêm', () => {
    expect(trafficDensity(8)).toBeGreaterThan(trafficDensity(13));
    expect(trafficDensity(18.2)).toBeGreaterThan(trafficDensity(13));
    expect(trafficDensity(13)).toBeGreaterThan(trafficDensity(3));
  });

  it('mọi mức nằm trong khoảng hợp lệ ở mọi cảnh', () => {
    for (const scene of ['room', 'office', 'cafe', 'lunch', 'gym', 'city', 'road', 'que', 'court', 'lake', 'beer']) {
      for (const hour of [3, 8, 13, 18, 22]) {
        const m = computeMix({ ...base, scene, hour, rain: 1, night: hour < 6 || hour > 19 ? 1 : 0, ride: scene === 'city' || scene === 'road' ? { speed: 9, stopped: false, jam: true } : null, fireworks: true, fire: true, storm: 1, summer: 1 });
        expect(m.booms).toBeGreaterThan(0);
        expect(m.booms).toBeLessThanOrEqual(1);
        for (const k of CONTINUOUS) {
          expect(m[k]).toBeGreaterThanOrEqual(0);
          expect(m[k]).toBeLessThanOrEqual(1.2);
        }
        expect(m.rev).toBeLessThanOrEqual(1);
        for (const k of ONE_SHOTS) expect(m[k]).toBeLessThan(0.5);
      }
    }
  });

  it('đi xe: máy nổ, chạy nhanh thì rồ ga hơn, dừng đèn đỏ thì nổ garanti', () => {
    const slow = computeMix({ ...base, scene: 'city', ride: { speed: 1, stopped: false, jam: false } });
    const quick = computeMix({ ...base, scene: 'city', ride: { speed: 5, stopped: false, jam: false } });
    const idle = computeMix({ ...base, scene: 'city', ride: { speed: 0, stopped: true, jam: false } });
    expect(quick.rev).toBeGreaterThan(slow.rev);
    expect(quick.engine).toBeGreaterThan(idle.engine);
    expect(idle.rev).toBe(0);
    expect(idle.engine).toBeGreaterThan(0);
  });

  it('ve chỉ kêu ban ngày mùa hè, trời mưa thì im', () => {
    const que = { ...base, scene: 'que', hour: 11 };
    expect(computeMix({ ...que, summer: 1 }).cicadas).toBeGreaterThan(0.8);
    expect(computeMix({ ...que, summer: 0 }).cicadas).toBe(0);
    expect(computeMix({ ...que, summer: 1, rain: 1 }).cicadas).toBe(0);
    expect(computeMix({ ...que, summer: 1, hour: 21 }).cicadas).toBe(0);
    expect(cicadaSeason(180)).toBe(1);
    expect(cicadaSeason(20)).toBe(0);
    expect(cicadaSeason(300)).toBe(0);
  });

  it('có giông mới có sấm, trong nhà nghe nhỏ hơn', () => {
    expect(computeMix({ ...base, scene: 'city' }).thunder).toBe(0);
    const out = computeMix({ ...base, scene: 'city', storm: 1 }).thunder;
    expect(out).toBeGreaterThan(computeMix({ ...base, scene: 'room', storm: 1 }).thunder);
    expect(computeMix({ ...base, scene: 'room', storm: 1, asleep: true }).thunder).toBeLessThan(0.3);
  });

  it('tắc đường thì còi nhiều hơn', () => {
    const free = computeMix({ ...base, scene: 'city', ride: { speed: 4, stopped: false, jam: false } });
    const jam = computeMix({ ...base, scene: 'city', ride: { speed: 0.3, stopped: false, jam: true } });
    expect(jam.horns).toBeGreaterThan(free.horns * 2);
  });

  it('mưa ngoài trời to và trong, trong nhà nhỏ và ù', () => {
    const out = computeMix({ ...base, scene: 'lunch', rain: 1 });
    const inside = computeMix({ ...base, scene: 'office', rain: 1 });
    expect(out.rain).toBeGreaterThan(inside.rain * 2);
    expect(out.rainCutoff).toBeGreaterThan(inside.rainCutoff * 3);
    expect(computeMix({ ...base, scene: 'lunch' }).rain).toBe(0);
  });

  it('đang ngủ gần như im lặng và không có tiếng lẻ', () => {
    const awake = computeMix({ ...base, hour: 3, night: 1, rain: 1 });
    const asleep = computeMix({ ...base, hour: 3, night: 1, rain: 1, asleep: true });
    const total = (m: typeof awake) => CONTINUOUS.reduce((sum, k) => sum + m[k], 0);
    expect(total(asleep)).toBeLessThan(total(awake) * 0.3);
    for (const k of ONE_SHOTS) expect(asleep[k]).toBe(0);
  });

  it('toàn cảnh chỉ còn lớp nền thành phố', () => {
    const m = computeMix({ ...base, scene: 'city', overview: true, rain: 1, night: 1, cooking: true, petting: true, ride: { speed: 4, stopped: false, jam: true } });
    expect(m.traffic).toBeGreaterThan(0);
    for (const k of CONTINUOUS) if (k !== 'traffic') expect(m[k]).toBe(0);
    for (const k of ONE_SHOTS) expect(m[k]).toBe(0);
  });

  it('pháo hoa: ngoài trời to, trong nhà nghe ù, đang ngủ thì không nghe', () => {
    const at = (scene: string, asleep = false) => computeMix({ ...base, scene, asleep, fireworks: true }).booms;
    expect(at('que')).toBe(1);
    expect(at('room')).toBeLessThan(0.5);
    expect(at('room')).toBeGreaterThan(0);
    expect(at('que', true)).toBe(0);
    expect(computeMix({ ...base, scene: 'que' }).booms).toBe(0);
  });

  it('đêm ở phòng có tiếng dế, trời mưa thì dế im', () => {
    expect(computeMix({ ...base, hour: 22, night: 1 }).crickets).toBeGreaterThan(0);
    expect(computeMix({ ...base, hour: 22, night: 1, rain: 1 }).crickets).toBe(0);
    expect(computeMix({ ...base, hour: 12, night: 0 }).crickets).toBe(0);
  });

  it('radio chỉ phát trong phòng, lúc còn thức', () => {
    expect(computeMix({ ...base, scene: 'room', radio: true }).radio).toBe(1);
    expect(computeMix({ ...base, scene: 'room' }).radio).toBe(0);
    expect(computeMix({ ...base, scene: 'room', radio: true, asleep: true }).radio).toBe(0);
    expect(computeMix({ ...base, scene: 'office', radio: true }).radio).toBe(0);
    expect(computeMix({ ...base, scene: 'room', radio: true, overview: true }).radio).toBe(0);
  });
});
