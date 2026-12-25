import { clamp, hash2, smoothstep } from '../core/rng';
import { scheduleTrip, type RidePlan } from './roadGraph';

/** Quốc lộ từ Hà Nội về Ninh Bình. Quãng đường tính bằng đơn vị cảnh, đổi ra km chỉ để hiển thị. */
export const TRIP_KM = 95;
/** Tốc độ trung bình (đơn vị mỗi giây) và tốc độ tối đa cho phép khi xếp lịch dừng. */
const AVERAGE = 8;
const TOP = 14;
/** Dừng uống nước ở quãng này của chuyến đi, trong bấy nhiêu giây. */
const REST_AT = 0.52;
const REST_S = 12 * 60;
/** Vài cột đèn đỏ còn lại ở ngoại thành, tính theo phần đường kể từ Hà Nội. */
const LIGHTS = [0.012, 0.03, 0.055];

export interface Highway {
  plan: RidePlan;
  length: number;
  /** Quãng đường tại quán nước. */
  rest: number;
}

export function planHighway(duration: number, seed: number, toQue: boolean): Highway {
  const length = duration * AVERAGE;
  const rest = length * REST_AT;
  const lights = (toQue ? LIGHTS : LIGHTS.map((u) => 1 - u).reverse()).map((u, i) => ({ s: length * u, kind: 'light' as const, len: 0, dur: 20 + hash2(seed, i + 61) * 20 }));
  const events = [...lights, { s: rest, kind: 'rest' as const, len: 0, dur: REST_S }].sort((a, b) => a.s - b.s);
  return { plan: scheduleTrip(length, duration, events, 6, TOP), length, rest };
}

/** 0 ở Hà Nội, 1 ở Ninh Bình, tại phần đường `u` của chuyến đi. */
export const regionAt = (u: number, toQue: boolean): number => clamp(toQue ? u : 1 - u);

/** Mật độ nhà ven đường và núi đá vôi theo vị trí trên quốc lộ. */
export const houseChance = (region: number): number => 0.95 - 0.83 * smoothstep(0.06, 0.2, region);
export const karstChance = (region: number): number => 0.92 * smoothstep(0.5, 0.86, region);

/** Xe máy đi sát mép phải, nhường làn trong cho ô tô. */
export const RIDE_X = 3.4;
/** Quán nước nằm lùi vào lề chừng này. */
export const PULL_IN = 3.6;

/** Vị trí ngang của xe (âm là bên phải đường): tấp vào lề khi gần quán nước. */
export function laneX(s: number, rest: number): number {
  return -(RIDE_X + PULL_IN * (1 - smoothstep(6, 46, Math.abs(s - rest))));
}
