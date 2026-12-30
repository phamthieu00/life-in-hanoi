import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../core/rng';
import { clampToRoads, junctionAt } from './drive';
import { KERBS, RIDERS, STOP_RADIUS, makeFare, priceOf, randomStop, stopOn } from './fares';
import { EDGES, ROAD_HALF, XS, ZS } from './roadGraph';

describe('chỗ đón trả khách', () => {
  it('xe tấp vào bên phải, khách đứng trên vỉa hè phía ngoài và quay mặt ra đường', () => {
    // Đoạn phố ngang đầu tiên, đi về phía đông: tay phải là phía nam (z lớn hơn).
    const edge = EDGES.findIndex((e) => e.horiz && !e.bridge);
    const e = EDGES[edge];
    const east = stopOn(edge, 0.5, e.bx > e.ax);
    expect(east.z).toBeGreaterThan(e.az);
    expect(east.pz - e.az).toBeGreaterThan(ROAD_HALF);
    expect(Math.cos(east.face)).toBeCloseTo(-1);
    const west = stopOn(edge, 0.5, e.bx < e.ax);
    expect(west.z).toBeLessThan(e.az);
    expect(Math.cos(west.face)).toBeCloseTo(1);
  });

  it('điểm dừng nào cũng nằm trong lòng đường, ngoài ngã tư, còn khách thì đứng ngoài lòng đường', () => {
    const rnd = mulberry32(3);
    for (let i = 0; i < 400; i++) {
      const s = randomStop(rnd);
      expect(clampToRoads(s.x, s.z).off).toBe(0);
      expect(junctionAt(s.x, s.z)).toBe(-1);
      expect(clampToRoads(s.px, s.pz).off).toBeGreaterThan(1);
      expect(Math.hypot(s.px - s.x, s.pz - s.z)).toBeLessThan(STOP_RADIUS);
      expect(s.district).not.toBe('');
    }
  });

  it('không cho khách đứng chờ ở phía hồ, sông hay trên cầu', () => {
    expect(KERBS.length).toBeGreaterThan(200);
    for (const k of KERBS) {
      const e = EDGES[k.edge];
      expect(e.bridge).toBe(false);
      const s = stopOn(k.edge, 0.5, k.fwd);
      // Hồ Tây chiếm các ô (2..4, 0..1): không có khách nào đứng trong lòng hồ.
      const inHoTay = s.px > XS[2] + ROAD_HALF && s.px < XS[5] - ROAD_HALF && s.pz > ZS[0] + ROAD_HALF && s.pz < ZS[2] - ROAD_HALF;
      expect(inHoTay).toBe(false);
      // Sông Hồng nằm giữa cột cuối cùng và bờ bên kia.
      expect(s.px > XS[12] + ROAD_HALF && s.px < 800 - ROAD_HALF).toBe(false);
    }
  });
});

describe('cuốc xe', () => {
  it('đón gần, chở xa, giá theo quãng đường', () => {
    const rnd = mulberry32(11);
    for (let i = 0; i < 200; i++) {
      const x = -600 + rnd() * 1200;
      const z = -400 + rnd() * 800;
      const f = makeFare(x, z, rnd, i);
      const toPickup = Math.abs(f.from.x - x) + Math.abs(f.from.z - z);
      expect(toPickup).toBeGreaterThanOrEqual(110);
      expect(toPickup).toBeLessThanOrEqual(380);
      expect(f.km).toBeGreaterThanOrEqual(0.84);
      expect(f.km).toBeLessThanOrEqual(2.46);
      expect(f.price).toBe(priceOf(f.km));
      expect(RIDERS).toContain(f.rider);
    }
  });

  it('mở cuốc 12 nghìn, mỗi cây số thêm 11 nghìn', () => {
    expect(priceOf(0)).toBe(12);
    expect(priceOf(1)).toBe(23);
    expect(priceOf(2.5)).toBe(40);
  });
});
