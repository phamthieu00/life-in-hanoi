import { hash2 } from './rng';

/**
 * Nhịp bắn pháo hoa, tách khỏi phần vẽ để hình, tiếng nổ và ánh sáng hắt vào phòng cùng đọc một nguồn.
 * Mọi hàm ở đây là hàm thuần theo `t` (giây thật, lấy từ `fireClock`), không theo giờ mô phỏng: tua nhanh thì pháo vẫn nổ bình thường.
 */

/** Số bệ phóng, mỗi bệ bắn theo chu kỳ riêng. */
export const SHELLS = 8;
/** Thời gian viên đạn bay lên trước khi nổ (giây). */
export const RISE = 0.9;

export const FIRE_COLORS = ['#ff5964', '#ffd23f', '#7cff9b', '#6cc5ff', '#ff8fe0', '#ffffff', '#ffa94d'];

export const fireClock = (): number => performance.now() / 1000;

const periodOf = (s: number) => 3.0 + s * 0.19;

export interface Shell {
  /** Lần bắn thứ mấy của bệ này. */
  cycle: number;
  /** Số giây từ lúc phóng. */
  u: number;
  /** Số giây từ lúc nổ; âm là đang bay lên. */
  age: number;
  /** Chùm pháo tàn sau bấy nhiêu giây. */
  life: number;
}

export function shellAt(s: number, t: number): Shell {
  const period = periodOf(s);
  const local = t / period + s * 0.37;
  const cycle = Math.floor(local);
  const u = (local - cycle) * period;
  return { cycle, u, age: u - RISE, life: period - RISE };
}

export const shellColor = (s: number, cycle: number): string => FIRE_COLORS[Math.floor(hash2(cycle, s * 7 + 5) * FIRE_COLORS.length)];

/** Độ sáng (0 – 1) và màu của chùm đang sáng nhất, để hắt lên cửa sổ và cảnh vật. */
export function glowAt(t: number): { k: number; color: string } {
  let k = 0;
  let color = FIRE_COLORS[0];
  for (let s = 0; s < SHELLS; s++) {
    const shell = shellAt(s, t);
    if (shell.age < 0) continue;
    const mine = Math.exp(-shell.age * 2.6);
    if (mine > k) {
      k = mine;
      color = shellColor(s, shell.cycle);
    }
  }
  return { k, color };
}

/** Số chùm nổ trong khoảng (t0, t1], để phát tiếng nổ đúng lúc. */
export function burstsBetween(t0: number, t1: number): number {
  let n = 0;
  for (let s = 0; s < SHELLS; s++) {
    const period = periodOf(s);
    const at = (t: number) => Math.floor((t - RISE) / period + s * 0.37);
    n += Math.max(0, at(t1) - at(t0));
  }
  return n;
}
