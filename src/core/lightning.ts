import { hash2 } from './rng';

/**
 * Nhịp sét khi có giông. Hàm thuần theo `t` (giây thật, lấy từ `fireClock`) nên ánh chớp, tia sét và tiếng sấm luôn khớp nhau.
 * Cố ý thưa: hai lần sét cách nhau ít nhất `MIN_GAP` giây và mỗi lần chỉ nháy tối đa hai cái, để người nhạy cảm với ánh sáng nháy vẫn xem được.
 */

export const MIN_GAP = 8;
/** Mỗi khung bấy nhiêu giây có nhiều nhất một lần sét. */
const SLOT = 14;
/** Một lần sét (kể cả nháy thứ hai) kéo dài bấy nhiêu giây. */
export const STRIKE_S = 0.9;
const SPREAD = SLOT - MIN_GAP - STRIKE_S;
const SECOND_FLASH = 0.24;

export interface Strike {
  /** Thời điểm chớp. */
  at: number;
  /** Số lần nháy: 1 hoặc 2. */
  flashes: 1 | 2;
  /** Khoảng cách: 0 rất gần → 1 rất xa. Xa thì mờ hơn và sấm tới muộn hơn. */
  far: number;
  /** Hướng lệch so với hướng nhìn, -1 – 1. */
  side: number;
  id: number;
}

/** Lần sét của khung thứ `slot`, null nếu khung đó yên. */
export function strikeIn(slot: number): Strike | null {
  if (hash2(slot, 211) < 0.2) return null;
  return {
    at: slot * SLOT + hash2(slot, 212) * SPREAD,
    flashes: hash2(slot, 213) < 0.5 ? 2 : 1,
    far: hash2(slot, 214),
    side: hash2(slot, 215) * 2 - 1,
    id: slot,
  };
}

/** Sét đang chớp tại `t`: độ sáng 0 – 1 và thông tin lần sét đó. */
export function lightningAt(t: number): { k: number; strike: Strike } | null {
  const strike = strikeIn(Math.floor(t / SLOT));
  if (!strike) return null;
  const age = t - strike.at;
  if (age < 0 || age > STRIKE_S) return null;
  const second = strike.flashes === 2 ? age - SECOND_FLASH : -1;
  const k = Math.max(Math.exp(-age * 11), second >= 0 ? 0.8 * Math.exp(-second * 7) : 0);
  return { k: k * (1 - 0.5 * strike.far), strike };
}

/** Sấm tới sau ánh chớp bấy nhiêu giây. */
export const thunderDelay = (s: Strike): number => 0.5 + s.far * 3;

/** Các tiếng sấm vang tới trong khoảng (t0, t1]. */
export function thunderBetween(t0: number, t1: number): Strike[] {
  const out: Strike[] = [];
  for (let slot = Math.floor(t0 / SLOT) - 1; slot <= Math.floor(t1 / SLOT); slot++) {
    const s = strikeIn(slot);
    if (!s) continue;
    const at = s.at + thunderDelay(s);
    if (at > t0 && at <= t1) out.push(s);
  }
  return out;
}
