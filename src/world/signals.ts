import { ADJ, sampleRoute, type RidePlan, type Route } from './roadGraph';

/** Đèn tín hiệu ở các ngã ba, ngã tư. Hai hướng đông–tây và bắc–nam thay phiên nhau. */
export type SignalColor = 'red' | 'yellow' | 'green';

const GREEN = 20;
const YELLOW = 3;
/** Cả hai hướng cùng đỏ một lát để xe trong ngã tư đi hết. */
const ALL_RED = 4;
export const CYCLE = 2 * (GREEN + YELLOW + ALL_RED);
/** Trước khi nhân vật được đi, hướng cắt ngang đã đỏ được bấy nhiêu giây. */
const CLEAR = 6;
/** Nhân vật cách vạch dừng bao xa thì đèn phía trước bám theo chuyến đi. */
const AHEAD = 90;

export const isSignalised = (node: number) => (ADJ.get(node)?.length ?? 0) >= 3;

/** Màu đèn theo chu kỳ, `t` tính bằng giây thật. `horiz`: đèn cho xe chạy theo hướng đông–tây. */
export function cycleColor(node: number, horiz: boolean, t: number): SignalColor {
  const shift = ((node * 7919) % CYCLE) + (horiz ? 0 : CYCLE / 2);
  const x = (((t + shift) % CYCLE) + CYCLE) % CYCLE;
  if (x < GREEN) return 'green';
  return x < GREEN + YELLOW ? 'yellow' : 'red';
}

export interface HeroSignal {
  node: number;
  /** Hướng nhân vật đang đi tới ngã tư. */
  horiz: boolean;
  color: SignalColor;
  /** Đèn của hướng cắt ngang. */
  cross: SignalColor;
}

/**
 * Đèn ngay trước mặt nhân vật, khớp với kế hoạch chuyến đi: đỏ khi phải dừng, xanh khi được đi.
 * `s` là quãng đường đã đi, `t` là số giây từ lúc xuất phát.
 */
export function heroSignal(route: Route, plan: RidePlan, s: number, t: number): HeroSignal | null {
  for (let k = 0; k < route.nodes.length; k++) {
    // Giữ màu cho tới khi đã qua hết ngã tư. Bỏ qua điểm xuất phát.
    if (route.nodeS[k] <= 0 || route.nodeS[k] < s - 5.5) continue;
    const node = route.nodes[k];
    if (!isSignalised(node)) continue;
    if (route.nodeS[k] - s > AHEAD) return null;
    const dir = sampleRoute(route, route.nodeS[k] - 10, { x: 0, z: 0, dx: 0, dz: 0 });
    const horiz = Math.abs(dir.dx) > Math.abs(dir.dz);
    const stop = plan.items.find((i) => i.kind === 'light' && i.s0 < route.nodeS[k] && i.s0 > route.nodeS[k] - 20);
    if (!stop || t >= stop.t1) return { node, horiz, color: 'green', cross: 'red' };
    // Hướng cắt ngang phải vàng rồi đỏ trước, để xe trong ngã tư đi hết rồi nhân vật mới được đi.
    const left = stop.t1 - t;
    const cross = left > CLEAR + YELLOW ? 'green' : left > CLEAR ? 'yellow' : 'red';
    return { node, horiz, color: 'red', cross };
  }
  return null;
}

/** Director ghi đè đèn trước mặt nhân vật vào đây, mô hình đèn và xe cộ đọc ra. */
export const override: { current: HeroSignal | null } = { current: null };

export function signalColor(node: number, horiz: boolean, t: number): SignalColor {
  const o = override.current;
  if (o && o.node === node) {
    return o.horiz === horiz ? o.color : o.cross;
  }
  return cycleColor(node, horiz, t);
}
