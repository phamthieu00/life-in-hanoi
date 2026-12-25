import { hash2 } from '../core/rng';

/**
 * Lưới đường của Hà Nội thu nhỏ. Trục x hướng đông, trục z hướng nam.
 * Nút (i, j) nằm ở (colX(i), ZS[j]); cột 13–14 là phía bên kia sông Hồng.
 */
export const XS = [-650, -540, -432, -320, -212, -100, 6, 118, 225, 338, 444, 550, 650];
export const ZS = [-438, -328, -222, -112, 0, 110, 215, 328, 438];
const EAST_XS = [800, 900];
const EAST_ROWS = [2, 3, 4, 5];
/** Hàng có cầu Long Biên bắc qua sông. */
export const BRIDGE_ROW = 3;
export const ROAD_HALF = 4.5;
/** Xe đi lệch phải tim đường bấy nhiêu. */
export const LANE = 2.3;

export const colX = (i: number) => (i < XS.length ? XS[i] : EAST_XS[i - XS.length]);
const nid = (i: number, j: number) => i + j * 16;
export const nodeI = (id: number) => id % 16;
export const nodeJ = (id: number) => Math.floor(id / 16);
export const nodePos = (id: number): [number, number] => [colX(nodeI(id)), ZS[nodeJ(id)]];

export type Cell = 'block' | 'ho_tay' | 'ho_guom' | 'park' | 'flag' | 'cbd' | 'river' | 'suburb' | 'none';

const key = (i: number, j: number) => `${i},${j}`;
const PARKS = new Set([key(0, 2), key(6, 5), key(3, 5), key(8, 1)]);
const CBD = new Set([key(10, 3), key(10, 4), key(11, 3), key(11, 4), key(10, 5), key(11, 5)]);

/** Loại ô phố nằm giữa các nút (i, j) – (i+1, j+1). */
export function cellAt(i: number, j: number): Cell {
  if (j < 0 || j >= ZS.length - 1 || i < 0) return 'none';
  if (i === 12) return 'river';
  if (i === 13) return j >= 2 && j <= 4 ? 'suburb' : 'none';
  if (i > 13) return 'none';
  if (i >= 2 && i <= 4 && j <= 1) return 'ho_tay';
  if (i === 9 && (j === 3 || j === 4)) return 'ho_guom';
  if (i === 7 && j === 3) return 'flag';
  if (PARKS.has(key(i, j))) return 'park';
  if (CBD.has(key(i, j))) return 'cbd';
  return 'block';
}

const isLake = (c: Cell) => c === 'ho_tay' || c === 'ho_guom';

export interface Edge {
  a: number;
  b: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  len: number;
  /** Đường chạy theo trục x (đông – tây). */
  horiz: boolean;
  /** Ô phố ở phía (-) và (+): đường ngang là bắc/nam, đường dọc là tây/đông. */
  cells: [Cell, Cell];
  bridge: boolean;
}

export const EDGES: Edge[] = [];
/** Danh sách cạnh nối tới mỗi nút. */
export const ADJ = new Map<number, number[]>();

function addEdge(i0: number, j0: number, i1: number, j1: number, cells: [Cell, Cell], bridge = false) {
  const a = nid(i0, j0);
  const b = nid(i1, j1);
  const [ax, az] = nodePos(a);
  const [bx, bz] = nodePos(b);
  const index = EDGES.length;
  EDGES.push({ a, b, ax, az, bx, bz, len: Math.hypot(bx - ax, bz - az), horiz: j0 === j1, cells, bridge });
  for (const n of [a, b]) {
    if (!ADJ.has(n)) ADJ.set(n, []);
    ADJ.get(n)!.push(index);
  }
}

(function build() {
  const NX = XS.length;
  const NZ = ZS.length;
  for (let j = 0; j < NZ; j++) {
    for (let i = 0; i < NX - 1; i++) {
      const north = cellAt(i, j - 1);
      const south = cellAt(i, j);
      if (isLake(north) && north === south) continue;
      addEdge(i, j, i + 1, j, [north, south]);
    }
  }
  for (let i = 0; i < NX; i++) {
    for (let j = 0; j < NZ - 1; j++) {
      const west = cellAt(i - 1, j);
      const east = cellAt(i, j);
      if (isLake(west) && west === east) continue;
      addEdge(i, j, i, j + 1, [west, east]);
    }
  }
  addEdge(12, BRIDGE_ROW, 13, BRIDGE_ROW, ['river', 'river'], true);
  for (const j of EAST_ROWS) addEdge(13, j, 14, j, [cellAt(13, j - 1), cellAt(13, j)]);
  for (let k = 0; k < EAST_ROWS.length - 1; k++) {
    const j = EAST_ROWS[k];
    addEdge(13, j, 13, j + 1, ['river', cellAt(13, j)]);
    addEdge(14, j, 14, j + 1, [cellAt(13, j), 'none']);
  }
})();

export interface Place {
  name: string;
  i: number;
  j: number;
}

/** Các khu có thể chọn làm nhà / văn phòng / quán cà phê, và các điểm đi qua. */
export const PLACES: Record<string, Place> = {
  cau_giay: { name: 'Cầu Giấy', i: 1, j: 4 },
  ba_dinh: { name: 'Ba Đình', i: 5, j: 3 },
  dong_da: { name: 'Đống Đa', i: 4, j: 6 },
  thanh_xuan: { name: 'Thanh Xuân', i: 2, j: 7 },
  ha_dong: { name: 'Hà Đông', i: 0, j: 7 },
  gym_thanh_xuan: { name: 'Thanh Xuân', i: 5, j: 7 },
  bia_thanh_xuan: { name: 'Thanh Xuân', i: 4, j: 7 },
  tay_ho: { name: 'Tây Hồ', i: 5, j: 1 },
  hoan_kiem: { name: 'Hoàn Kiếm', i: 10, j: 4 },
  hai_ba_trung: { name: 'Hai Bà Trưng', i: 9, j: 6 },
  hoang_mai: { name: 'Hoàng Mai', i: 8, j: 8 },
  long_bien: { name: 'Long Biên', i: 14, j: 3 },
  thu_le: { name: 'Thủ Lệ', i: 1, j: 2 },
  ho_tay_nam: { name: 'Hồ Tây (bờ nam)', i: 3, j: 2 },
  ho_tay_dong: { name: 'Hồ Tây (bờ đông)', i: 5, j: 2 },
  cot_co: { name: 'Cột cờ', i: 7, j: 4 },
  ho_guom_tay_nam: { name: 'Hồ Gươm (tây nam)', i: 9, j: 5 },
  ho_guom_tay_bac: { name: 'Hồ Gươm (tây bắc)', i: 9, j: 3 },
  ho_guom_dong_bac: { name: 'Hồ Gươm (đông bắc)', i: 10, j: 3 },
  dau_cau_long_bien: { name: 'Đầu cầu Long Biên', i: 12, j: 3 },
};

export function placeNode(name: string): number {
  const p = PLACES[name];
  if (!p) throw new Error(`Không có địa điểm "${name}" trong PLACES`);
  return nid(p.i, p.j);
}

/** Vị trí toà nhà của một địa điểm: lùi vào ô phố không phải hồ/sông cạnh nút. */
export function placeBuilding(name: string, size = 20): { x: number; z: number; sx: number; sz: number } {
  const p = PLACES[name];
  const [x, z] = nodePos(nid(p.i, p.j));
  const options: [number, number, Cell][] = [
    [1, 1, cellAt(p.i, p.j)],
    [-1, 1, cellAt(p.i - 1, p.j)],
    [1, -1, cellAt(p.i, p.j - 1)],
    [-1, -1, cellAt(p.i - 1, p.j - 1)],
  ];
  const ok = options.find(([, , c]) => c === 'cbd') ?? options.find(([, , c]) => c === 'block' || c === 'suburb') ?? options[0];
  const off = ROAD_HALF + 3 + size / 2;
  return { x: x + ok[0] * off, z: z + ok[1] * off, sx: ok[0], sz: ok[1] };
}

const other = (e: Edge, n: number) => (e.a === n ? e.b : e.a);

/** Đường ngắn nhất giữa hai nút. `banned`: không được đi nút này ở bước đầu tiên (tránh quay đầu). */
export function shortestPath(from: number, to: number, banned = -1): number[] {
  const dist = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const done = new Set<number>();
  for (;;) {
    let cur = -1;
    let best = Infinity;
    for (const [n, d] of dist) {
      if (!done.has(n) && d < best) {
        best = d;
        cur = n;
      }
    }
    if (cur < 0 || cur === to) break;
    done.add(cur);
    for (const ei of ADJ.get(cur) ?? []) {
      const e = EDGES[ei];
      const nb = other(e, cur);
      if (cur === from && nb === banned) continue;
      const d = best + e.len;
      if (d < (dist.get(nb) ?? Infinity)) {
        dist.set(nb, d);
        prev.set(nb, cur);
      }
    }
  }
  if (from !== to && !prev.has(to)) throw new Error('Không tìm được đường đi');
  const path = [to];
  while (path[0] !== from) path.unshift(prev.get(path[0])!);
  return path;
}

/** Chuỗi nút đi từ `from` tới `to`, lần lượt qua các điểm `via`. */
export function routeNodes(from: string, to: string, via: string[] = []): number[] {
  const stops = [from, ...via, to].map(placeNode);
  let path = [stops[0]];
  for (let k = 1; k < stops.length; k++) {
    const start = path[path.length - 1];
    if (start === stops[k]) continue;
    const leg = shortestPath(start, stops[k], path.length > 1 ? path[path.length - 2] : -1);
    path = path.concat(leg.slice(1));
  }
  return path;
}

export interface Route {
  nodes: number[];
  /** Các đỉnh của đường đi (đã lệch làn và bo góc) và quãng đường cộng dồn. */
  xs: number[];
  zs: number[];
  cum: number[];
  length: number;
  /** Quãng đường tại mỗi nút trên lộ trình. */
  nodeS: number[];
  turn: boolean[];
}

/** `lane`: đi lệch phải tim đường bao nhiêu. */
export function buildRoute(nodes: number[], lane = LANE): Route {
  const xs: number[] = [];
  const zs: number[] = [];
  const cum: number[] = [];
  const nodeS: number[] = [];
  const turn: boolean[] = [];
  const push = (x: number, z: number) => {
    const n = xs.length;
    cum.push(n === 0 ? 0 : cum[n - 1] + Math.hypot(x - xs[n - 1], z - zs[n - 1]));
    xs.push(x);
    zs.push(z);
  };
  const dir = (a: number, b: number): [number, number] => {
    const [ax, az] = nodePos(a);
    const [bx, bz] = nodePos(b);
    const l = Math.hypot(bx - ax, bz - az) || 1;
    return [(bx - ax) / l, (bz - az) / l];
  };
  const R = 6;
  for (let k = 0; k < nodes.length; k++) {
    const [x, z] = nodePos(nodes[k]);
    const din = k > 0 ? dir(nodes[k - 1], nodes[k]) : dir(nodes[k], nodes[k + 1]);
    const dout = k < nodes.length - 1 ? dir(nodes[k], nodes[k + 1]) : din;
    // Bên phải của hướng (dx, dz) là (-dz, dx).
    const rin: [number, number] = [-din[1], din[0]];
    const rout: [number, number] = [-dout[1], dout[0]];
    const straight = din[0] * dout[0] + din[1] * dout[1] > 0.9;
    turn.push(!straight);
    if (straight) {
      push(x + rin[0] * lane, z + rin[1] * lane);
      nodeS.push(cum[cum.length - 1]);
      continue;
    }
    const cx = x + (rin[0] + rout[0]) * lane;
    const cz = z + (rin[1] + rout[1]) * lane;
    const p0: [number, number] = [cx - din[0] * R, cz - din[1] * R];
    const p2: [number, number] = [cx + dout[0] * R, cz + dout[1] * R];
    for (let q = 0; q <= 8; q++) {
      const t = q / 8;
      const u = 1 - t;
      push(u * u * p0[0] + 2 * u * t * cx + t * t * p2[0], u * u * p0[1] + 2 * u * t * cz + t * t * p2[1]);
      if (q === 4) nodeS.push(cum[cum.length - 1]);
    }
  }
  return { nodes, xs, zs, cum, length: cum[cum.length - 1], nodeS, turn };
}

export interface RoutePoint {
  x: number;
  z: number;
  dx: number;
  dz: number;
}

/** Vị trí và hướng tại quãng đường `s` trên lộ trình. */
export function sampleRoute(route: Route, s: number, out: RoutePoint): RoutePoint {
  const { xs, zs, cum } = route;
  const v = Math.min(Math.max(s, 0), route.length);
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= v) lo = mid;
    else hi = mid;
  }
  const seg = cum[hi] - cum[lo] || 1;
  const t = (v - cum[lo]) / seg;
  out.x = xs[lo] + (xs[hi] - xs[lo]) * t;
  out.z = zs[lo] + (zs[hi] - zs[lo]) * t;
  out.dx = (xs[hi] - xs[lo]) / seg;
  out.dz = (zs[hi] - zs[lo]) / seg;
  return out;
}

/** `rest`: dừng nghỉ dọc đường khi đi xa. */
export type RideKind = 'move' | 'light' | 'jam' | 'rest';

interface RideItem {
  kind: RideKind;
  t0: number;
  t1: number;
  s0: number;
  s1: number;
}

export interface RidePlan {
  duration: number;
  /** Số giây để tăng tốc hoặc giảm tốc. */
  ramp: number;
  items: RideItem[];
  /** Quãng đường tại các vạch dừng đèn đỏ. */
  lights: number[];
}

interface TripEvent {
  s: number;
  kind: RideKind;
  len: number;
  dur: number;
}

/**
 * Lên kế hoạch cho chuyến đi: chạy, dừng đèn đỏ, nhích từng chút khi tắc đường,
 * sao cho tổng thời gian đúng bằng `duration` giây.
 */
export function planRide(route: Route, duration: number, seed: number, rush: boolean): RidePlan {
  const L = route.length;
  // Chọn các ngã tư phải dừng đèn đỏ.
  const wanted = Math.max(1, Math.min(7, Math.round(duration / 190)));
  const candidates: { s: number; score: number }[] = [];
  for (let k = 1; k < route.nodes.length - 1; k++) {
    const s = route.nodeS[k] - (route.turn[k] ? 14 : 9.6);
    if (s < 25 || s > L - 25) continue;
    // Chỉ dừng ở ngã ba, ngã tư: nơi có cột đèn.
    if ((ADJ.get(route.nodes[k])?.length ?? 0) < 3) continue;
    candidates.push({ s, score: hash2(seed, k * 31) + (route.turn[k] ? 0.25 : 0) });
  }
  candidates.sort((a, b) => b.score - a.score);
  const lights: number[] = [];
  for (const c of candidates) {
    if (lights.length >= wanted) break;
    if (lights.every((s) => Math.abs(s - c.s) > 60)) lights.push(c.s);
  }
  lights.sort((a, b) => a - b);

  // Điểm mốc: [quãng đường, loại đoạn dừng/nhích bắt đầu tại đó, độ dài, thời gian].
  const events: TripEvent[] = lights.map((s, i) => ({
    s,
    kind: 'light' as const,
    len: 0,
    dur: 22 + hash2(seed, i * 7 + 3) * 20,
  }));
  if (rush) {
    const marks = [0, ...lights, L];
    const gaps = marks
      .slice(1)
      .map((m, i) => ({ from: marks[i], to: m }))
      .filter((g) => g.to - g.from > 120)
      .sort((a, b) => b.to - b.from - (a.to - a.from))
      .slice(0, 2);
    for (const g of gaps) {
      events.push({ s: (g.from + g.to) / 2 - 20, kind: 'jam', len: 40, dur: 85 });
    }
    events.sort((a, b) => a.s - b.s);
  }
  return scheduleTrip(L, duration, events);
}

/** Xếp các lần dừng (đã sắp theo quãng đường) vào chuyến đi dài `L`, tổng thời gian đúng bằng `duration`. `top`: tốc độ tối đa lúc chạy. */
export function scheduleTrip(L: number, duration: number, events: TripEvent[], ramp = 4, top = 5.5): RidePlan {
  // Nếu dừng nhiều quá khiến lúc chạy phải phóng nhanh thì rút ngắn thời gian dừng.
  const moveLen = L - events.reduce((sum, e) => sum + e.len, 0);
  let fixed = events.reduce((sum, e) => sum + e.dur, 0);
  const maxFixed = Math.max(0, duration - moveLen / top);
  const shrink = fixed > maxFixed ? maxFixed / fixed : 1;
  fixed *= shrink;
  const moveTime = duration - fixed;

  const items: RideItem[] = [];
  let t = 0;
  let s = 0;
  const move = (to: number) => {
    if (to <= s) return;
    const dt = (moveTime * (to - s)) / moveLen;
    items.push({ kind: 'move', t0: t, t1: t + dt, s0: s, s1: to });
    t += dt;
    s = to;
  };
  for (const e of events) {
    move(e.s);
    const dt = e.dur * shrink;
    items.push({ kind: e.kind, t0: t, t1: t + dt, s0: s, s1: s + e.len });
    t += dt;
    s += e.len;
  }
  move(L);
  items[items.length - 1].t1 = duration;
  return { duration, ramp, items, lights: events.filter((e) => e.kind === 'light').map((e) => e.s) };
}

function posAt(plan: RidePlan, t: number): { s: number; kind: RideKind } {
  const { items } = plan;
  let it = items[items.length - 1];
  for (const cand of items) {
    if (t < cand.t1) {
      it = cand;
      break;
    }
  }
  const span = it.t1 - it.t0 || 1;
  const u = Math.min(1, Math.max(0, (t - it.t0) / span));
  if (it.kind === 'light' || it.kind === 'rest') return { s: it.s0, kind: it.kind };
  if (it.kind === 'jam') {
    // Nhích – dừng – nhích.
    const f = u + (Math.sin(u * Math.PI * 8) / (Math.PI * 8)) * 0.95;
    return { s: it.s0 + (it.s1 - it.s0) * f, kind: it.kind };
  }
  // Tăng tốc, chạy đều, giảm tốc.
  const a = Math.min(0.3, plan.ramp / span);
  let f: number;
  if (u < a) f = (u * u) / (2 * a * (1 - a));
  else if (u <= 1 - a) f = (u - a / 2) / (1 - a);
  else f = 1 - ((1 - u) * (1 - u)) / (2 * a * (1 - a));
  return { s: it.s0 + (it.s1 - it.s0) * f, kind: it.kind };
}

export interface RideState {
  s: number;
  speed: number;
  kind: RideKind;
}

/** Trạng thái chuyến đi tại tiến độ `u` (0 → 1). */
export function rideAt(plan: RidePlan, u: number): RideState {
  const t = Math.min(1, Math.max(0, u)) * plan.duration;
  const here = posAt(plan, t);
  const ahead = posAt(plan, Math.min(plan.duration, t + 0.2));
  return { s: here.s, speed: Math.max(0, (ahead.s - here.s) / 0.2), kind: here.kind };
}
