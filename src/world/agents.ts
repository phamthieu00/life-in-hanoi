import { mulberry32 } from '../core/rng';
import { ADJ, EDGES, ROAD_HALF, nodePos } from './roadGraph';
import { isSignalised, type SignalColor } from './signals';

/** Kích thước xe tính theo mét trên bản đồ, đã nhân tỉ lệ của mô hình. */
export interface Body {
  len: number;
  width: number;
}

/** Một chiếc xe chạy trên lưới đường: đang ở cạnh nào, chiều nào, đã đi được bao xa. */
export interface Agent {
  edge: number;
  fwd: boolean;
  t: number;
  speed: number;
  lane: number;
  body: Body;
  x: number;
  z: number;
  yaw: number;
  init: boolean;
}

/** Vật cản cùng chiều trên một đoạn đường (nhân vật chính và đám xe đứng quanh). */
export interface Obstacle {
  edge: number;
  fwd: boolean;
  /** Vị trí nhân vật trên cạnh; xe đã vượt qua mốc này thì không bị cản nữa. */
  t: number;
  lane: number;
  /** Đuôi vật cản cách nhân vật bao xa về phía sau, với xe máy và với xe lớn. */
  tailSmall: number;
  tailBig: number;
  width: number;
}

export type SignalAt = (node: number, horiz: boolean) => SignalColor;

/** Vạch dừng cách giữa ngã tư bấy nhiêu, nằm sau vạch kẻ cho người đi bộ. */
export const STOP_LINE = ROAD_HALF + 3.7;
/** Khoảng hở giữa hai xe nối đuôi, và giữa đầu xe với vạch dừng. */
const GAP = 0.6;
const BIG = 3;

export const rng = mulberry32(4242);
export const R = (a: number, b: number) => a + rng() * (b - a);

const endNode = (a: Agent) => (a.fwd ? EDGES[a.edge].b : EDGES[a.edge].a);
/** Vị trí tâm xe khi đầu xe vừa tới vạch dừng. */
export const stopAt = (a: Agent) => EDGES[a.edge].len - STOP_LINE - a.body.len / 2 - GAP / 2;
const sameTrack = (laneA: number, wA: number, laneB: number, wB: number) => Math.abs(laneA - laneB) < (wA + wB) / 2 + 0.1;

/** Chỗ (edge, fwd, t) có trống cho xe `a` không. */
export function isFree(a: Agent, edge: number, fwd: boolean, t: number, others: readonly Agent[]): boolean {
  return !others.some((o) => o !== a && o.edge === edge && o.fwd === fwd && sameTrack(a.lane, a.body.width, o.lane, o.body.width) && Math.abs(o.t - t) < (a.body.len + o.body.len) / 2 + GAP);
}

export function spawn(speed: [number, number], lane: [number, number], body: Body, others: readonly Agent[] = []): Agent {
  const a: Agent = { edge: 0, fwd: true, t: 0, speed: R(...speed), lane: R(...lane), body, x: 0, z: 0, yaw: 0, init: false };
  for (let tries = 0; tries < 30; tries++) {
    a.edge = Math.floor(rng() * EDGES.length);
    a.fwd = rng() < 0.5;
    a.t = rng() * stopAt(a);
    if (isFree(a, a.edge, a.fwd, a.t, others)) break;
  }
  return a;
}

/** Sang đoạn đường kế tiếp, ưu tiên lối vào đang trống. */
function turn(a: Agent, all: readonly Agent[]): void {
  const node = endNode(a);
  const options = (ADJ.get(node) ?? []).filter((i) => i !== a.edge);
  if (options.length === 0) a.fwd = !a.fwd;
  else {
    const free = options.filter((i) => isFree(a, i, EDGES[i].a === node, 0, all));
    const from = free.length > 0 ? free : options;
    a.edge = from[Math.floor(rng() * from.length)];
    a.fwd = EDGES[a.edge].a === node;
  }
  a.t = 0;
}

/** Cho mọi xe chạy thêm `dt` giây: dừng trước vạch khi đèn không xanh, không đâm vào xe phía trước. */
export function advance(all: readonly Agent[], dt: number, signal: SignalAt, obstacle: Obstacle | null = null): void {
  const tracks = new Map<number, Agent[]>();
  for (const a of all) {
    const key = a.edge * 2 + (a.fwd ? 1 : 0);
    const list = tracks.get(key);
    if (list) list.push(a);
    else tracks.set(key, [a]);
  }
  for (const [key, list] of tracks) {
    const edge = key >> 1;
    const fwd = (key & 1) === 1;
    // Xe đi đầu chạy trước, xe sau nhìn vị trí mới của xe trước.
    list.sort((p, q) => q.t - p.t);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const half = a.body.len / 2;
      let next = a.t + a.speed * dt;
      for (let k = 0; k < i; k++) {
        const lead = list[k];
        if (lead.edge !== edge || lead.fwd !== fwd) continue;
        if (sameTrack(a.lane, a.body.width, lead.lane, lead.body.width)) next = Math.min(next, lead.t - lead.body.len / 2 - half - GAP);
      }
      if (obstacle && obstacle.edge === edge && obstacle.fwd === fwd && a.t < obstacle.t && sameTrack(a.lane, a.body.width, obstacle.lane, obstacle.width)) {
        next = Math.min(next, obstacle.t - (a.body.len > BIG ? obstacle.tailBig : obstacle.tailSmall) - half);
      }
      // Chưa qua vạch mà đèn không xanh thì dừng; đã qua vạch thì đi nốt.
      const line = stopAt(a);
      if (a.t <= line && next > line) {
        const node = endNode(a);
        if (isSignalised(node) && signal(node, EDGES[edge].horiz) !== 'green') next = line;
      }
      a.t = Math.max(a.t, next);
      if (a.t > EDGES[edge].len) turn(a, all);
    }
  }
  for (const a of all) place(a, dt);
}

/** Cập nhật vị trí và hướng hiển thị, làm mượt khi rẽ. */
export function place(a: Agent, dt: number): void {
  const e = EDGES[a.edge];
  const dir = a.fwd ? 1 : -1;
  const dx = ((e.bx - e.ax) / e.len) * dir;
  const dz = ((e.bz - e.az) / e.len) * dir;
  const tx = (a.fwd ? e.ax : e.bx) + dx * a.t - dz * a.lane;
  const tz = (a.fwd ? e.az : e.bz) + dz * a.t + dx * a.lane;
  const yaw = Math.atan2(dx, dz);
  if (!a.init) {
    a.x = tx;
    a.z = tz;
    a.yaw = yaw;
    a.init = true;
    return;
  }
  const k = 1 - Math.exp(-dt * 5);
  a.x += (tx - a.x) * k;
  a.z += (tz - a.z) * k;
  const d = yaw - a.yaw;
  a.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * k;
}

/** Tìm đoạn đường và chiều chạy của một điểm đang đi theo hướng `yaw`. */
export function trackAt(x: number, z: number, yaw: number): { edge: number; fwd: boolean; t: number; lane: number } | null {
  const hx = Math.sin(yaw);
  const hz = Math.cos(yaw);
  for (let i = 0; i < EDGES.length; i++) {
    const e = EDGES[i];
    const ux = (e.bx - e.ax) / e.len;
    const uz = (e.bz - e.az) / e.len;
    const dot = ux * hx + uz * hz;
    if (Math.abs(dot) < 0.8) continue;
    const fwd = dot > 0;
    const [ox, oz] = nodePos(fwd ? e.a : e.b);
    const dx = fwd ? ux : -ux;
    const dz = fwd ? uz : -uz;
    const t = (x - ox) * dx + (z - oz) * dz;
    const lane = -(x - ox) * dz + (z - oz) * dx;
    if (t >= 0 && t <= e.len && lane > 0 && lane < ROAD_HALF) return { edge: i, fwd, t, lane };
  }
  return null;
}
