import { describe, expect, it } from 'vitest';
import { ME } from '../config/me';
import { ADJ, EDGES, PLACES, buildRoute, placeNode, planRide, rideAt, routeNodes, sampleRoute } from './roadGraph';

const commute = () => buildRoute(routeNodes(ME.home, ME.office, ME.commuteVia));

describe('lưới đường', () => {
  it('mọi địa điểm đều nằm trên một nút có đường', () => {
    for (const name of Object.keys(PLACES)) {
      expect(ADJ.has(placeNode(name)), name).toBe(true);
    }
  });

  it('các địa điểm trong cấu hình đều hợp lệ', () => {
    for (const name of [ME.home, ME.office, ME.cafe, ME.gym, ...ME.commuteVia, ...ME.cafeVia]) {
      expect(PLACES[name], name).toBeDefined();
    }
  });

  it('không có đường chạy xuyên qua hồ', () => {
    for (const e of EDGES) {
      const [a, b] = e.cells;
      expect((a === 'ho_tay' || a === 'ho_guom') && a === b).toBe(false);
    }
  });
});

describe('lộ trình đi làm', () => {
  it('đi liền mạch qua các nút kề nhau và không quay đầu', () => {
    const nodes = routeNodes(ME.home, ME.office, ME.commuteVia);
    expect(nodes[0]).toBe(placeNode(ME.home));
    expect(nodes[nodes.length - 1]).toBe(placeNode(ME.office));
    for (let k = 1; k < nodes.length; k++) {
      const linked = (ADJ.get(nodes[k - 1]) ?? []).some((ei) => EDGES[ei].a === nodes[k] || EDGES[ei].b === nodes[k]);
      expect(linked, `bước ${k}`).toBe(true);
      if (k >= 2) expect(nodes[k], `quay đầu ở bước ${k}`).not.toBe(nodes[k - 2]);
    }
  });

  it('đủ dài để 20 phút không quá chậm cũng không quá nhanh', () => {
    const route = commute();
    expect(route.length).toBeGreaterThan(1300);
    expect(route.length).toBeLessThan(3600);
  });

  it('điểm lấy mẫu nằm trên đường và hướng là véc-tơ đơn vị', () => {
    const route = commute();
    const p = { x: 0, z: 0, dx: 0, dz: 0 };
    for (let s = 0; s <= route.length; s += 37) {
      sampleRoute(route, s, p);
      expect(Math.hypot(p.dx, p.dz)).toBeCloseTo(1, 5);
      expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
    }
  });
});

describe('kế hoạch chuyến đi', () => {
  for (const [label, duration, rush] of [
    ['đi làm 20 phút giờ cao điểm', 1200, true],
    ['đi cà phê 10 phút', 600, false],
  ] as const) {
    it(`${label}: xuất phát ở đầu, tới nơi đúng giờ, không bao giờ lùi`, () => {
      const route = duration === 1200 ? commute() : buildRoute(routeNodes(ME.home, ME.cafe, ME.cafeVia));
      const plan = planRide(route, duration, 20812, rush);
      expect(rideAt(plan, 0).s).toBe(0);
      expect(rideAt(plan, 1).s).toBeCloseTo(route.length, 3);
      let prev = 0;
      let maxSpeed = 0;
      let stopped = 0;
      for (let k = 0; k <= 2400; k++) {
        const r = rideAt(plan, k / 2400);
        expect(r.s).toBeGreaterThanOrEqual(prev - 1e-6);
        prev = r.s;
        maxSpeed = Math.max(maxSpeed, r.speed);
        if (r.kind === 'light') stopped++;
      }
      expect(maxSpeed).toBeLessThan(9);
      expect(stopped).toBeGreaterThan(0);
      expect(plan.items[plan.items.length - 1].t1).toBe(duration);
    });
  }

  it('giờ cao điểm có đoạn tắc đường', () => {
    const plan = planRide(commute(), 1200, 20812, true);
    expect(plan.items.some((i) => i.kind === 'jam')).toBe(true);
  });
});
