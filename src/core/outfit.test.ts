import { describe, expect, it } from 'vitest';
import { NO_OUTFIT, outfitFor, type OutfitInput } from './outfit';

const base: OutfitInput = { temp: 26, outdoors: true, street: true, riding: false, heat: 0, aqi: 60, bare: false };

describe('mặc theo thời tiết', () => {
  it('trời đẹp thì không khoác gì', () => {
    expect(outfitFor(base)).toEqual(NO_OUTFIT);
    expect(outfitFor({ ...base, temp: null })).toEqual(NO_OUTFIT);
  });

  it('rét thì áo phao quàng khăn ngoài đường, áo mỏng trong phòng', () => {
    expect(outfitFor({ ...base, temp: 12 })).toEqual({ jacket: 'puffer', scarf: true, mask: false });
    expect(outfitFor({ ...base, temp: 12, outdoors: false })).toEqual({ jacket: 'light', scarf: false, mask: false });
  });

  it('se lạnh thì chỉ khoác áo khi ra ngoài, đi xe thì khoác sớm hơn', () => {
    expect(outfitFor({ ...base, temp: 19 }).jacket).toBe('light');
    expect(outfitFor({ ...base, temp: 19, outdoors: false }).jacket).toBe('none');
    expect(outfitFor({ ...base, temp: 22 }).jacket).toBe('none');
    expect(outfitFor({ ...base, temp: 22, riding: true }).jacket).toBe('light');
    expect(outfitFor({ ...base, temp: 16, riding: true }).jacket).toBe('puffer');
  });

  it('nắng gắt đi xe thì áo chống nắng và khẩu trang', () => {
    expect(outfitFor({ ...base, temp: 37, heat: 0.8, riding: true })).toEqual({ jacket: 'sun', scarf: false, mask: true });
    expect(outfitFor({ ...base, temp: 37, heat: 0.8 }).jacket).toBe('none');
  });

  it('bụi mịn nhiều thì đeo khẩu trang khi ra đường', () => {
    expect(outfitFor({ ...base, aqi: 170 }).mask).toBe(true);
    expect(outfitFor({ ...base, aqi: 170, outdoors: false, street: false }).mask).toBe(false);
    // Ngồi quán vỉa hè thì bỏ khẩu trang ra để ăn.
    expect(outfitFor({ ...base, aqi: 170, street: false }).mask).toBe(false);
    expect(outfitFor({ ...base, aqi: 120 }).mask).toBe(false);
  });

  it('đang tập hoặc đang nằm thì không khoác gì', () => {
    expect(outfitFor({ ...base, temp: 10, aqi: 200, bare: true })).toEqual(NO_OUTFIT);
  });
});
