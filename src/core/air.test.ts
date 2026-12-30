import { describe, expect, it } from 'vitest';
import { MASK_AQI, airLevel, hazeOf, parseForcedAqi, simulatedAqi } from './air';
import { hanoiMs } from './time';

describe('chất lượng không khí', () => {
  it('xếp mức theo thang AQI', () => {
    expect(airLevel(0).id).toBe('good');
    expect(airLevel(50).id).toBe('good');
    expect(airLevel(51).id).toBe('moderate');
    expect(airLevel(150).id).toBe('sensitive');
    expect(airLevel(MASK_AQI).id).toBe('unhealthy');
    expect(airLevel(250).id).toBe('very');
    expect(airLevel(480).id).toBe('hazard');
    expect(airLevel(170).label).toBe('Xấu');
  });

  it('mô phỏng luôn nằm trong khoảng hợp lý và cùng thời điểm thì cùng kết quả', () => {
    for (let d = 0; d < 365; d += 3) {
      for (const h of [2, 8, 14, 20]) {
        const ms = hanoiMs(2026, 1, 1, h) + d * 86_400_000;
        const aqi = simulatedAqi(ms);
        expect(aqi).toBeGreaterThanOrEqual(12);
        expect(aqi).toBeLessThanOrEqual(320);
        expect(simulatedAqi(ms)).toBe(aqi);
      }
    }
  });

  it('mùa đông bụi hơn mùa hè', () => {
    const mean = (month: number) => {
      let sum = 0;
      for (let day = 1; day <= 28; day++) sum += simulatedAqi(hanoiMs(2026, month, day, 9));
      return sum / 28;
    };
    expect(mean(1)).toBeGreaterThan(mean(7) + 40);
    expect(mean(1)).toBeGreaterThan(110);
    expect(mean(7)).toBeLessThan(90);
  });

  it('trời chỉ mờ khi không khí kém', () => {
    expect(hazeOf(60)).toBe(0);
    expect(hazeOf(100)).toBe(0);
    expect(hazeOf(175)).toBeCloseTo(0.5, 1);
    expect(hazeOf(300)).toBe(1);
  });

  it('đọc ?aqi= trên URL', () => {
    expect(parseForcedAqi('?aqi=180')).toBe(180);
    expect(parseForcedAqi('?aqi=9999')).toBe(500);
    expect(parseForcedAqi('?aqi=')).toBeNull();
    expect(parseForcedAqi('?aqi=abc')).toBeNull();
    expect(parseForcedAqi('?t=09:00')).toBeNull();
  });
});
