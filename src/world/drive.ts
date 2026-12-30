import { ME } from '../config/me';
import { ADJ, BRIDGE_ROW, EDGES, LANE, PLACES, ROAD_HALF, XS, ZS, colX, nodePos, placeNode } from './roadGraph';
import { isSignalised } from './signals';
import { MAP_SCALE } from './trips';

/**
 * Tự lái xe máy quanh Hà Nội: vật lý kiểu arcade, xe luôn nằm trong lòng đường, và các điểm check-in.
 * Hướng `yaw` giống mọi chỗ khác: mũi xe là (sin yaw, cos yaw), yaw tăng là rẽ trái.
 */

/** Tốc độ tối đa (đơn vị bản đồ mỗi giây), khoảng 78 km/h trên đồng hồ. */
export const MAX_SPEED = 7.2;
const REVERSE = 2.4;
const ACCEL = 6.5;
const BRAKE = 15;
/** Nhả ga thì xe trôi chậm dần. */
const COAST = 2.2;
/** Tốc độ bẻ lái (rad/s) khi xe chạy đủ nhanh. */
const TURN = 2.2;
/** Xe được lấn ra cách tim đường tới đâu. */
const HALF = ROAD_HALF - 0.6;
/** Quá mức này thì đồng hồ báo đỏ. */
export const SPEED_LIMIT_KMH = 60;

export interface DriveState {
  x: number;
  z: number;
  yaw: number;
  speed: number;
}

export interface DriveInput {
  /** 1 là vặn hết ga, -1 là phanh rồi lùi. */
  throttle: number;
  /** 1 là bẻ hết lái sang phải. */
  steer: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Chênh lệch góc gọn trong (-π, π]. */
export const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Dải rộng `half` hai bên tim đường của từng đoạn phố, kéo dài thêm ở hai đầu để phủ kín ngã tư. */
const strips = (half: number): Rect[] =>
  EDGES.map((e) => ({
    x0: Math.min(e.ax, e.bx) - half,
    x1: Math.max(e.ax, e.bx) + half,
    z0: Math.min(e.az, e.bz) - half,
    z1: Math.max(e.az, e.bz) + half,
  }));

/** Lòng đường: chỗ xe được chạy. */
export const ROAD_RECTS = strips(HALF);
/** Máy quay chỉ đi sát tim đường, để tán cây và nhà hai bên không chắn mất xe, kể cả lúc rẽ. */
const CAM_RECTS = strips(1.6);

export interface Clamped {
  x: number;
  z: number;
  /** Điểm ban đầu nằm ngoài lòng đường bao xa. */
  off: number;
}

function nearestIn(rects: Rect[], x: number, z: number, out: Clamped): Clamped {
  let best = Infinity;
  for (const r of rects) {
    const cx = clamp(x, r.x0, r.x1);
    const cz = clamp(z, r.z0, r.z1);
    const d = (cx - x) ** 2 + (cz - z) ** 2;
    if (d < best) {
      best = d;
      out.x = cx;
      out.z = cz;
      if (d === 0) break;
    }
  }
  out.off = Math.sqrt(best);
  return out;
}

/** Điểm gần nhất nằm trong lòng đường. */
export const clampToRoads = (x: number, z: number, out: Clamped = { x: 0, z: 0, off: 0 }): Clamped => nearestIn(ROAD_RECTS, x, z, out);

/** Chỗ đặt máy quay gần điểm (x, z) nhất mà vẫn ở sát tim đường. */
export const cameraSpot = (x: number, z: number, out: Clamped = { x: 0, z: 0, off: 0 }): Clamped => nearestIn(CAM_RECTS, x, z, out);

const hitAt: Clamped = { x: 0, z: 0, off: 0 };

/**
 * Cho xe chạy thêm `dt` giây. Trả về mức va vào vỉa hè: 0 là không chạm, 1 là đâm thẳng.
 * Chạm chéo thì xe trượt dọc theo mép đường và tự nắn hướng theo, đâm thẳng thì mất gần hết tốc độ.
 */
export function stepDrive(s: DriveState, input: DriveInput, dt: number): number {
  const throttle = clamp(input.throttle, -1, 1);
  const steer = clamp(input.steer, -1, 1);
  let v = s.speed;
  if (throttle > 0.02) {
    if (v < 0) v = Math.min(0, v + BRAKE * dt);
    else {
      const top = MAX_SPEED * throttle;
      v = v < top ? Math.min(top, v + ACCEL * throttle * dt) : Math.max(top, v - COAST * dt);
    }
  } else if (throttle < -0.02) {
    if (v > 0) v = Math.max(0, v + BRAKE * throttle * dt);
    else v = Math.max(REVERSE * throttle, v + ACCEL * 0.6 * throttle * dt);
  } else v = v > 0 ? Math.max(0, v - COAST * dt) : Math.min(0, v + COAST * dt);

  // Đứng yên thì không quay được xe; chạy càng nhanh tay lái càng nặng. Lùi thì lái ngược lại.
  const grip = clamp(v / 2.2, -1, 1) * (1 - (0.3 * Math.abs(v)) / MAX_SPEED);
  s.yaw = angleDiff(s.yaw - steer * TURN * grip * dt, 0);

  const step = v * dt;
  clampToRoads(s.x + Math.sin(s.yaw) * step, s.z + Math.cos(s.yaw) * step, hitAt);
  let hit = 0;
  if (hitAt.off > 1e-5 && Math.abs(step) > 1e-6) {
    hit = Math.min(1, hitAt.off / Math.abs(step));
    v *= 1 - hit * Math.min(1, 12 * dt);
    const mx = (hitAt.x - s.x) * Math.sign(step);
    const mz = (hitAt.z - s.z) * Math.sign(step);
    if (Math.hypot(mx, mz) > 1e-4) s.yaw += angleDiff(Math.atan2(mx, mz), s.yaw) * Math.min(1, 4 * dt);
  }
  s.x = hitAt.x;
  s.z = hitAt.z;
  s.speed = v;
  return hit;
}

const JUNCTIONS = [...ADJ.keys()].filter(isSignalised).map((id) => {
  const [x, z] = nodePos(id);
  return { id, x, z };
});
const BOX = ROAD_HALF + 1;

/** Ngã ba, ngã tư có đèn mà điểm (x, z) đang nằm trong; -1 nếu đang ở giữa phố. */
export function junctionAt(x: number, z: number): number {
  for (const j of JUNCTIONS) if (Math.abs(x - j.x) < BOX && Math.abs(z - j.z) < BOX) return j.id;
  return -1;
}

/** Vừa vào ngã tư từ phía đông hoặc tây (đèn của hướng đông – tây), hay từ phía bắc hoặc nam. */
export function fromEastWest(node: number, x: number, z: number): boolean {
  const [nx, nz] = nodePos(node);
  return Math.abs(x - nx) > Math.abs(z - nz);
}

const DISTRICTS = ['cau_giay', 'ba_dinh', 'dong_da', 'thanh_xuan', 'ha_dong', 'tay_ho', 'hoan_kiem', 'hai_ba_trung', 'hoang_mai', 'long_bien'].map((key) => {
  const [x, z] = nodePos(placeNode(key));
  return { name: PLACES[key].name, x, z };
});
const BRIDGE = { x0: XS[XS.length - 1], x1: colX(XS.length), z: ZS[BRIDGE_ROW] };

/** Tên quận gần nhất, để hiện cạnh đồng hồ tốc độ. */
export function districtAt(x: number, z: number): string {
  if (x > BRIDGE.x0 + ROAD_HALF && x < BRIDGE.x1 - ROAD_HALF) return 'Cầu Long Biên';
  let best = DISTRICTS[0];
  let min = Infinity;
  for (const d of DISTRICTS) {
    const dist = (d.x - x) ** 2 + (d.z - z) ** 2;
    if (dist < min) {
      min = dist;
      best = d;
    }
  }
  return best.name;
}

export interface Checkpoint {
  id: string;
  emoji: string;
  name: string;
  x: number;
  z: number;
}

const at = (place: string) => {
  const [x, z] = nodePos(placeNode(place));
  return { x, z };
};

/** Các điểm trong "hộ chiếu Hà Nội": những chỗ quen trong ngày và vài địa danh. */
export const CHECKPOINTS: Checkpoint[] = [
  { id: 'home', emoji: '🏠', name: 'Phòng trọ', ...at(ME.home) },
  { id: 'beer', emoji: '🍺', name: 'Quán bia hơi', ...at(ME.beer) },
  { id: 'gym', emoji: '🏋️', name: 'Phòng gym', ...at(ME.gym) },
  { id: 'office', emoji: '🏢', name: 'Văn phòng', ...at(ME.office) },
  { id: 'court', emoji: '🏸', name: 'Sân cầu lông', ...at(ME.court) },
  { id: 'cafe', emoji: '☕', name: 'Quán cà phê quen', ...at(ME.cafe) },
  { id: 'ho_guom', emoji: '🐢', name: 'Hồ Gươm', ...at('ho_guom_tay_bac') },
  { id: 'ho_tay', emoji: '🌅', name: 'Hồ Tây', ...at('ho_tay_nam') },
  { id: 'cot_co', emoji: '🚩', name: 'Cột cờ Hà Nội', ...at('cot_co') },
  { id: 'thu_le', emoji: '🐘', name: 'Công viên Thủ Lệ', ...at('thu_le') },
  { id: 'cau', emoji: '🌉', name: 'Cầu Long Biên', x: (BRIDGE.x0 + BRIDGE.x1) / 2, z: BRIDGE.z },
  { id: 'ben_kia', emoji: '🌾', name: 'Bên kia sông Hồng', ...at('long_bien') },
];

/** Tới gần điểm chừng này thì tính là đã ghé. */
export const CHECK_RADIUS = 13;

export function checkpointAt(x: number, z: number): Checkpoint | null {
  return CHECKPOINTS.find((c) => Math.hypot(c.x - x, c.z - z) < CHECK_RADIUS) ?? null;
}

/** Đã ghé bao nhiêu điểm (bỏ qua mã cũ không còn trong danh sách). */
export const visited = (done: Readonly<Record<string, number>>) => CHECKPOINTS.filter((c) => done[c.id]).length;

/** Điểm chưa ghé gần nhất và khoảng cách tới đó (đơn vị bản đồ); null nếu đã ghé hết. */
export function nearestOpen(x: number, z: number, done: Readonly<Record<string, number>>): { cp: Checkpoint; dist: number } | null {
  let best: { cp: Checkpoint; dist: number } | null = null;
  for (const cp of CHECKPOINTS) {
    if (done[cp.id]) continue;
    const dist = Math.hypot(cp.x - x, cp.z - z);
    if (!best || dist < best.dist) best = { cp, dist };
  }
  return best;
}

/** Góc từ mũi xe tới một điểm, tính theo chiều kim đồng hồ: 0 là ngay trước mặt, dương là bên tay phải. */
export function bearing(s: DriveState, x: number, z: number): number {
  const dx = x - s.x;
  const dz = z - s.z;
  const ahead = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw);
  const right = -dx * Math.cos(s.yaw) + dz * Math.sin(s.yaw);
  return Math.atan2(right, ahead);
}

/** Chỗ xuất phát: ngay cạnh ngã tư của một địa điểm, đi đúng làn bên phải, quay mũi về phía trung tâm. */
export function startPose(place: string): DriveState {
  const node = placeNode(place);
  const [nx, nz] = nodePos(node);
  let best = { dx: 0, dz: 1, score: Infinity };
  for (const i of ADJ.get(node) ?? []) {
    const e = EDGES[i];
    const [ox, oz] = nodePos(e.a === node ? e.b : e.a);
    const score = Math.hypot(ox - 100, oz);
    if (score < best.score) best = { dx: Math.sign(ox - nx), dz: Math.sign(oz - nz), score };
  }
  const out = ROAD_HALF + 5;
  return { x: nx + best.dx * out - best.dz * LANE, z: nz + best.dz * out + best.dx * LANE, yaw: Math.atan2(best.dx, best.dz), speed: 0 };
}

export const kmhOf = (speed: number) => Math.abs(speed) * 3.6 * MAP_SCALE;
export const kmOf = (units: number) => (units * MAP_SCALE) / 1000;

const comma = (n: number, digits: number) => n.toFixed(digits).replace('.', ',');

/** Khoảng cách cho dễ đọc: dưới một cây số thì tính bằng mét, làm tròn chục. */
export function fmtDist(units: number): string {
  const m = units * MAP_SCALE;
  return m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${comma(m / 1000, 1)} km`;
}

export const fmtKm = (km: number) => `${comma(km, km < 100 ? 1 : 0)} km`;
