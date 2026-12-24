import { hash2 } from '../core/rng';
import { PLACES, ROAD_HALF, XS, ZS, buildRoute, nodeJ, placeBuilding, placeNode, routeNodes, scheduleTrip, type RidePlan, type Route } from './roadGraph';

/** Người đi bộ cách tim đường bấy nhiêu: trên vỉa hè, giữa hàng cây và mặt nhà. */
export const SIDEWALK = ROAD_HALF + 2.05;

/** Đường đi bộ từ cửa nhà này sang cửa nhà kia. Hai nhà cùng dãy phố thì đi thẳng trên vỉa hè trước cửa. */
export function walkRoute(from: string, to: string): Route {
  const a = placeBuilding(from, 12);
  const b = placeBuilding(to, 12);
  const j = PLACES[from].j;
  const path = routeNodes(from, to);
  if (a.sz !== b.sz || path.some((n) => nodeJ(n) !== j)) return buildRoute(path, SIDEWALK);

  const dir = b.x > a.x ? 1 : -1;
  const length = Math.abs(b.x - a.x);
  const z = ZS[j] + a.sz * SIDEWALK;
  // Các con phố phải băng qua, theo thứ tự gặp trên đường.
  const crossed = XS.map((x, i) => ({ node: placeNode(from) - PLACES[from].i + i, s: (x - a.x) * dir }))
    .filter((c) => c.s > 0 && c.s < length)
    .sort((p, q) => p.s - q.s);
  return {
    nodes: crossed.map((c) => c.node),
    xs: [a.x, b.x],
    zs: [z, z],
    cum: [0, length],
    length,
    nodeS: crossed.map((c) => c.s),
    turn: crossed.map(() => false),
  };
}

/** Kế hoạch đi bộ: tới mép vỉa hè gặp đèn đỏ thì đứng chờ, tổng thời gian đúng bằng `duration`. */
export function planWalk(route: Route, duration: number, seed: number): RidePlan {
  const curbs = route.nodeS
    .map((s, k) => ({ s: s - ROAD_HALF - 1.1, k }))
    .filter(({ s, k }) => !route.turn[k] && s > 2 && s < route.length - 8);
  // Đèn đầu tiên luôn phải chờ, các đèn sau thì tuỳ hôm.
  const stops = curbs.filter((c, i) => i === 0 || hash2(seed, c.k * 17) < 0.6);
  return scheduleTrip(
    route.length,
    duration,
    stops.map((c) => ({ s: c.s, kind: 'light' as const, len: 0, dur: 12 + hash2(seed, c.k * 7 + 1) * 12 })),
    0.7,
  );
}
