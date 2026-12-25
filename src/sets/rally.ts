import { hash2, lerp, smoothstep } from '../core/rng';

/**
 * Trận cầu lông đánh đôi, suy ra hoàn toàn từ thời gian: quả cầu và cả bốn người đọc chung các hàm này
 * nên cú vung vợt luôn khớp với lúc chạm cầu. Sân dài theo trục x, lưới ở x = 0.
 * Người 0, 1 ở bên trái (nhìn về +x), người 2, 3 ở bên phải.
 */
export const HIT_S = 1.25;
export const NET_Y = 1.12;
/** Nhân vật chuyển dáng trễ một nhịp ngắn, nên vung vợt sớm lên chừng này giây. */
const LEAD = 0.09;
const SWING_S = 0.42;

const BASE: [x: number, z: number][] = [
  [-2.7, 1.15],
  [-2.7, -1.15],
  [2.7, -1.15],
  [2.7, 1.15],
];

export interface Shot {
  /** Ai đánh cú này (0 – 3). */
  who: number;
  /** Chỗ vợt chạm cầu. */
  p: [number, number, number];
}

/** Cú đánh thứ `k`, xảy ra đúng lúc t = k × HIT_S. Hai bên đánh luân phiên. */
export function shot(k: number): Shot {
  const side = ((k % 2) + 2) % 2;
  const m = Math.floor(k / 2);
  // Trong ba cú liền của một bên, mỗi người chắc chắn được đánh một cú.
  const turn = ((m % 3) + 3) % 3;
  const mate = turn === 2 ? (hash2(m, 7 + side) < 0.5 ? 0 : 1) : turn;
  const who = side * 2 + mate;
  const [x, z] = BASE[who];
  return { who, p: [x + (hash2(k, 11) - 0.5) * 2.2, 1.62 + hash2(k, 13) * 0.14, z + (hash2(k, 17) - 0.5) * 1.5] };
}

/** Vị trí quả cầu. Bay chậm dần về cuối như cầu thật. */
export function shuttle(t: number): [number, number, number] {
  const k = Math.floor(t / HIT_S);
  const u = t / HIT_S - k;
  const a = shot(k).p;
  const b = shot(k + 1).p;
  const e = u * (1.5 - 0.5 * u);
  const high = 0.8 + hash2(k, 19) * 1.3;
  return [lerp(a[0], b[0], e), lerp(a[1], b[1], e) + 4 * high * e * (1 - e), lerp(a[2], b[2], e)];
}

const FAR = 9;

function near(who: number, k: number, dir: 1 | -1): number | null {
  for (let i = 0; i < FAR; i++) if (shot(k + dir * i).who === who) return k + dir * i;
  return null;
}

/** Chỗ đứng để vợt bên tay phải chạm đúng quả cầu. */
function stance(who: number, k: number | null): [number, number] {
  if (k === null) return BASE[who];
  const { p } = shot(k);
  const s = who < 2 ? 1 : -1;
  return [p[0] - 0.3 * s, p[2] - 0.32 * s];
}

export interface PlayerState {
  x: number;
  z: number;
  /** -1 → 0 → 1 quanh lúc chạm cầu; null khi không vung vợt. */
  swing: number | null;
  /** Tốc độ di chuyển (đơn vị/giây). */
  pace: number;
}

function spot(who: number, t: number): [number, number] {
  const k = Math.floor(t / HIT_S);
  const last = near(who, k, -1);
  const next = near(who, k + 1, 1);
  const from = stance(who, last);
  const to = stance(who, next);
  const home = BASE[who];
  const t0 = (last ?? k - FAR) * HIT_S;
  const t1 = (next ?? k + FAR) * HIT_S;
  const u = (t - t0) / (t1 - t0);
  // Đánh xong lùi về giữa ô của mình, rồi mới chạy tới chỗ cầu rơi.
  const [a, b, e] = u < 0.5 ? [from, home, smoothstep(0, 0.42, u)] : [home, to, smoothstep(0.55, 0.96, u)];
  return [lerp(a[0], b[0], e), lerp(a[1], b[1], e)];
}

export function player(who: number, t: number): PlayerState {
  const [x, z] = spot(who, t);
  const [x2, z2] = spot(who, t + 0.05);
  const k = Math.round((t + LEAD) / HIT_S);
  const off = (t + LEAD - k * HIT_S) / SWING_S;
  return { x, z, swing: shot(k).who === who && Math.abs(off) < 1 ? off : null, pace: Math.hypot(x2 - x, z2 - z) / 0.05 };
}

export const facing = (who: number): number => (who < 2 ? Math.PI / 2 : -Math.PI / 2);
