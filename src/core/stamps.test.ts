import { describe, expect, it } from 'vitest';
import { HOLD_TICKS, STAMPS, advance, matching, parseAlbum, type Moment } from './stamps';

const base: Moment = { activity: 'relax', hour: 14, rain: 0, storm: 0, fog: 0, night: 0, sunLow: false, fireworks: false, moon: 0.2, season: null, lunarDay: 9, lunarMonth: 5, stop: '', fixed: 0, petting: false, heat: 0, vendor: false, dragonflies: false, radio: false };

describe('STAMPS', () => {
  it('mã không trùng, đủ 30 tem cho lưới 6 × 5', () => {
    expect(new Set(STAMPS.map((s) => s.id)).size).toBe(STAMPS.length);
    expect(STAMPS).toHaveLength(30);
  });

  it('một buổi chiều bình thường không được tem nào', () => {
    expect(matching(base)).toEqual([]);
  });

  it('nhận đúng tem theo khoảnh khắc', () => {
    expect(matching({ ...base, activity: 'sleep', hour: 2.5, night: 1 })).toEqual(['cu-dem']);
    expect(matching({ ...base, activity: 'sleep', hour: 23.8, night: 1 })).toEqual([]);
    expect(matching({ ...base, activity: 'ride', stop: 'light' })).toEqual(['den-do']);
    expect(matching({ ...base, activity: 'lakewalk', hour: 21.1, night: 1, fireworks: true })).toEqual(['pho-di-bo', 'phao-hoa']);
    expect(matching({ ...base, night: 1, hour: 22, moon: 0.51 })).toEqual(['trang-ram']);
    expect(matching({ ...base, night: 0, hour: 12, moon: 0.5 })).toEqual([]);
    expect(matching({ ...base, activity: 'chuctet', lunarDay: 1, lunarMonth: 1, season: 'tet' })).toEqual(['tet']);
    expect(matching({ ...base, hour: 17.6, sunLow: true, night: 0.2 })).toEqual(['hoang-hon']);
    // Mặt trời thấp buổi sáng là bình minh, không phải hoàng hôn.
    expect(matching({ ...base, hour: 6, sunLow: true, night: 0.2 })).toEqual(['binh-minh']);
  });

  it('tem chụp ảnh không tự rơi vào tay', () => {
    expect(STAMPS.find((s) => s.id === 'buu-thiep')!.test(base)).toBe(false);
  });
});

describe('advance', () => {
  it('phải giữ đủ số lần kiểm tra liên tiếp', () => {
    const holds = new Map<string, number>();
    const have = new Set<string>();
    for (let i = 1; i < HOLD_TICKS; i++) expect(advance(holds, ['mua'], have)).toEqual([]);
    expect(advance(holds, ['mua'], have)).toEqual(['mua']);
  });

  it('đứt quãng thì đếm lại từ đầu, tem đã có thì bỏ qua', () => {
    const holds = new Map<string, number>();
    advance(holds, ['mua'], new Set());
    advance(holds, [], new Set());
    expect(holds.size).toBe(0);
    for (let i = 0; i < HOLD_TICKS * 2; i++) expect(advance(holds, ['mua'], new Set(['mua']))).toEqual([]);
  });
});

describe('parseAlbum', () => {
  it('chịu được dữ liệu hỏng', () => {
    expect(parseAlbum(null)).toEqual({});
    expect(parseAlbum('{oops')).toEqual({});
    expect(parseAlbum('[1,2]')).toEqual({});
    expect(parseAlbum('{"mua": 123, "la": 5, "giong": "x"}')).toEqual({ mua: 123 });
  });

  it('tem của đợt mới: bình minh, nắng nóng, chuồn chuồn, hàng rong, radio, tăng ca', () => {
    expect(matching({ ...base, sunLow: true, hour: 6 })).toContain('binh-minh');
    expect(matching({ ...base, sunLow: true, hour: 18 })).not.toContain('binh-minh');
    expect(matching({ ...base, heat: 0.8 })).toContain('nang-nong');
    expect(matching({ ...base, dragonflies: true })).toContain('chuon-chuon');
    expect(matching({ ...base, vendor: true })).toContain('hang-rong');
    expect(matching({ ...base, radio: true })).toContain('lo-fi');
    expect(matching({ ...base, activity: 'work', hour: 19.5 })).toContain('tang-ca');
    expect(matching({ ...base, activity: 'work', hour: 18.8 })).not.toContain('tang-ca');
    expect(matching(base)).toEqual([]);
  });
});
