import type { Look } from '../character/Character';
import { districtAt, kmOf } from './drive';
import { EDGES, ROAD_HALF, type Cell } from './roadGraph';

/**
 * Chạy xe ôm lúc tự lái: khách vẫy bên vỉa hè, đón rồi chở tới một phố khác để nhận tiền.
 * Phần ở đây thuần tuý là tính toán (chỗ dừng, quãng đường, giá cuốc); phần chạy nằm ở `driveRun.ts`.
 */

/** Chỗ xe tấp vào và chỗ khách đứng trên vỉa hè ngay bên cạnh. */
export interface Stop {
  x: number;
  z: number;
  px: number;
  pz: number;
  /** Hướng khách quay mặt ra đường. */
  face: number;
  district: string;
}

export interface Rider {
  name: string;
  look: Look;
}

export interface Fare {
  id: number;
  rider: Rider;
  from: Stop;
  to: Stop;
  km: number;
  /** Giá cuốc, tính bằng nghìn đồng. */
  price: number;
}

export const RIDERS: Rider[] = [
  { name: 'chị Lan', look: { skin: '#f7cba6', hair: '#3a2a22', shirt: '#ff8fab', pants: '#3c4763', shoes: '#ffffff', hairStyle: 'long' } },
  { name: 'anh Tuấn', look: { skin: '#e8b48c', hair: '#1f1a1a', shirt: '#2a9d8f', pants: '#2b2d42', shoes: '#f4a261' } },
  { name: 'bác Hùng', look: { skin: '#e0a880', hair: '#9aa0a6', shirt: '#e9c46a', pants: '#5c4b3b', shoes: '#3a3a3a', glasses: true } },
  { name: 'em Mai', look: { skin: '#f9d5b5', hair: '#2b2431', shirt: '#b388eb', pants: '#f1f1f1', shoes: '#ff6b6b', hairStyle: 'bun' } },
  { name: 'cô Hoa', look: { skin: '#f2c29b', hair: '#4a3728', shirt: '#e76f51', pants: '#264653', shoes: '#ffffff', hairStyle: 'bun', glasses: true } },
  { name: 'bạn Minh', look: { skin: '#f7cba6', hair: '#2b2431', shirt: '#ffd23f', pants: '#457b9d', shoes: '#2b2d42', hairStyle: 'cap' } },
];

/** Dừng xe trong vòng chừng này quanh chỗ hẹn là đón / trả được khách. */
export const STOP_RADIUS = 9;
/** Xe phải chạy chậm hơn mức này mới tính là đã dừng. */
export const STOP_SPEED = 1.2;
/** Khách thưởng thêm khi cả cuốc không vượt đèn đỏ, không va vỉa hè. */
export const TIP = 5;
/** Mở cuốc 12 nghìn, mỗi cây số thêm 11 nghìn. */
export const priceOf = (km: number) => Math.round(12 + km * 11);

/** Xe tấp vào cách tim đường chừng này; khách đứng trên vỉa hè ngay phía ngoài. */
const KERB = ROAD_HALF - 1.4;
const WALK = ROAD_HALF + 1.2;
/** Bên tay phải phải là dãy phố có vỉa hè, không phải hồ, sông hay mép bản đồ. */
const STREET = new Set<Cell>(['block', 'cbd', 'suburb', 'park']);

/** Điểm dừng ở phần `t` (0 – 1) của một đoạn phố, đi theo chiều a → b (`fwd`) hoặc ngược lại. */
export function stopOn(edge: number, t: number, fwd: boolean): Stop {
  const e = EDGES[edge];
  const dir = fwd ? 1 : -1;
  const ux = ((e.bx - e.ax) / e.len) * dir;
  const uz = ((e.bz - e.az) / e.len) * dir;
  const cx = e.ax + (e.bx - e.ax) * t;
  const cz = e.az + (e.bz - e.az) * t;
  // Tay phải của hướng đi (ux, uz) là (-uz, ux).
  return { x: cx - uz * KERB, z: cz + ux * KERB, px: cx - uz * WALK, pz: cz + ux * WALK, face: Math.atan2(uz, -ux), district: districtAt(cx, cz) };
}

/** Mọi đoạn phố (kèm chiều đi) mà bên tay phải có vỉa hè để khách đứng chờ. */
export const KERBS: { edge: number; fwd: boolean }[] = EDGES.flatMap((e, edge) => {
  if (e.bridge || e.len < 60) return [];
  // `cells` là [bắc, nam] với đường ngang và [tây, đông] với đường dọc.
  const right = (fwd: boolean) => e.cells[e.horiz === fwd ? 1 : 0];
  return [true, false].filter((fwd) => STREET.has(right(fwd))).map((fwd) => ({ edge, fwd }));
});

export function randomStop(rnd: () => number): Stop {
  const k = KERBS[Math.min(KERBS.length - 1, Math.floor(rnd() * KERBS.length))];
  return stopOn(k.edge, 0.3 + rnd() * 0.4, k.fwd);
}

/** Quãng đường phải chạy trên lưới phố vuông vức (đơn vị bản đồ). */
const grid = (ax: number, az: number, bx: number, bz: number) => Math.abs(ax - bx) + Math.abs(az - bz);

/** Chọn điểm có khoảng cách tới (x, z) nằm trong [lo, hi]; thử vài chục lần không được thì lấy điểm gần khoảng đó nhất. */
function pick(x: number, z: number, lo: number, hi: number, rnd: () => number): Stop {
  let best: Stop | null = null;
  let miss = Infinity;
  for (let i = 0; i < 60; i++) {
    const s = randomStop(rnd);
    const d = grid(x, z, s.x, s.z);
    const off = d < lo ? lo - d : d > hi ? d - hi : 0;
    if (off < miss) {
      miss = off;
      best = s;
      if (off === 0) break;
    }
  }
  return best!;
}

/** Một cuốc mới cho xe đang ở (x, z): đón khách cách đó vài phố, chở tới một nơi xa hơn. */
export function makeFare(x: number, z: number, rnd: () => number, id: number): Fare {
  const from = pick(x, z, 110, 380, rnd);
  const to = pick(from.x, from.z, 280, 820, rnd);
  const km = kmOf(grid(from.x, from.z, to.x, to.z));
  return { id, rider: RIDERS[Math.min(RIDERS.length - 1, Math.floor(rnd() * RIDERS.length))], from, to, km, price: priceOf(km) };
}
