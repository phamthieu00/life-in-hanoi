/**
 * Thư viện dáng của nhân vật. Mỗi dáng là một hàm của thời gian trả về góc các khớp.
 * Quy ước: nhân vật nhìn về +z; xoay quanh trục x với góc âm là đưa tay/chân ra trước.
 */
export type PoseName =
  | 'stand'
  | 'walk'
  | 'sit'
  | 'type'
  | 'think'
  | 'drinkSit'
  | 'drinkStand'
  | 'panic'
  | 'cheer'
  | 'ride'
  | 'rideStop'
  | 'sleep'
  | 'brush'
  | 'cook'
  | 'eat'
  | 'water'
  | 'pet'
  | 'lounge'
  | 'phone'
  | 'stretch'
  | 'curl'
  | 'squat'
  | 'press'
  | 'row'
  | 'overhead'
  | 'crunch'
  | 'run'
  | 'read'
  | 'talk'
  | 'wrap'
  | 'offer'
  | 'watch'
  | 'racket'
  | 'toast'
  | 'strum';

export interface Pose {
  /** Độ cao hông. */
  y: number;
  /** Thân: ngả trước/sau, xoay, nghiêng. */
  lean: number;
  twist: number;
  roll: number;
  hx: number;
  hy: number;
  hz: number;
  /** Tay trái/phải: vai (x, z) và khuỷu. */
  alx: number;
  alz: number;
  fl: number;
  arx: number;
  arz: number;
  fr: number;
  /** Chân trái/phải: đùi (x, z) và gối. */
  llx: number;
  llz: number;
  sl: number;
  lrx: number;
  lrz: number;
  sr: number;
}

export const STAND_Y = 0.52;

export function blankPose(): Pose {
  return {
    y: STAND_Y,
    lean: 0,
    twist: 0,
    roll: 0,
    hx: 0,
    hy: 0,
    hz: 0,
    alx: 0,
    alz: 0.1,
    fl: -0.1,
    arx: 0,
    arz: -0.1,
    fr: -0.1,
    llx: 0,
    llz: 0,
    sl: 0,
    lrx: 0,
    lrz: 0,
    sr: 0,
  };
}

/** Xung 0 → 1 → 0 lặp lại: mỗi `period` giây có một lần kéo dài `hold` giây. */
function pulse(t: number, period: number, hold: number): number {
  const x = ((t % period) + period) % period;
  if (x > hold) return 0;
  const u = x / hold;
  return Math.sin(Math.PI * u) ** 0.6;
}

function seated(p: Pose, seat: number) {
  p.y = seat;
  p.llx = p.lrx = -1.5;
  p.sl = p.sr = 1.5;
}

/** Các dáng không rảnh tay để vẫy: đang lái, đang ngủ, đang tập, đang hoảng. */
const BUSY = new Set<PoseName>(['ride', 'rideStop', 'sleep', 'panic', 'cheer', 'press', 'crunch', 'row', 'overhead', 'curl', 'squat', 'run', 'racket', 'toast', 'strum']);
export const canWave = (pose: PoseName): boolean => !BUSY.has(pose);

/** Đè động tác vẫy tay phải lên dáng đang có. `toViewer`: hướng người xem so với hướng mặt (radian). */
export function wave(p: Pose, t: number, toViewer: number): void {
  p.arx = -0.25;
  p.arz = -2.35 + Math.sin(t * 11) * 0.12;
  p.fr = -0.35 + Math.sin(t * 11) * 0.3;
  p.hy = Math.max(-1.15, Math.min(1.15, toViewer - p.twist));
  p.hx = -0.08;
  p.hz = 0.08;
}

export interface PoseInput {
  /** Độ cao hông khi ngồi. */
  seat: number;
  /** 0 – 1: đang gõ phím mạnh cỡ nào. */
  typing: number;
  /** Pha bước chân (radian). Bỏ trống thì bước đều theo thời gian. */
  step?: number | null;
  /** Vung vợt: -1 lấy đà, 0 chạm cầu, 1 thu vợt; null là đang chờ cầu. */
  swing?: number | null;
  /** Tốc độ chạy trên sân. */
  pace?: number;
}

export function computePose(p: Pose, name: PoseName, t: number, inp: PoseInput): void {
  Object.assign(p, blankPose());
  const breathe = Math.sin(t * 1.8) * 0.012;
  p.lean = breathe;

  switch (name) {
    case 'stand':
      p.hy = Math.sin(t * 0.5) * 0.25;
      break;

    case 'walk': {
      const phase = inp.step ?? t * 9;
      const s = Math.sin(phase);
      p.y = STAND_Y + Math.abs(Math.cos(phase)) * 0.03;
      p.llx = s * 0.7;
      p.lrx = -s * 0.7;
      p.sl = Math.max(0, -s) * 0.9;
      p.sr = Math.max(0, s) * 0.9;
      p.alx = -s * 0.6;
      p.arx = s * 0.6;
      p.fl = p.fr = -0.4;
      p.lean = 0.06;
      break;
    }

    case 'run': {
      const phase = inp.step ?? t * 13;
      const s = Math.sin(phase);
      p.y = STAND_Y + Math.abs(Math.cos(phase)) * 0.06;
      p.llx = s * 0.95;
      p.lrx = -s * 0.95;
      p.sl = 0.25 + Math.max(0, -s) * 1.3;
      p.sr = 0.25 + Math.max(0, s) * 1.3;
      p.alx = -s * 0.8;
      p.arx = s * 0.8;
      p.fl = p.fr = -1.45;
      p.lean = 0.14;
      break;
    }

    case 'sit':
      seated(p, inp.seat);
      p.alx = p.arx = -0.55;
      p.fl = p.fr = -0.9;
      p.hy = Math.sin(t * 0.4) * 0.3;
      break;

    case 'type': {
      seated(p, inp.seat);
      const k = inp.typing;
      p.lean = 0.1 + breathe;
      p.alx = p.arx = -0.72;
      p.alz = -0.12;
      p.arz = 0.12;
      p.fl = -1.02 + Math.sin(t * 23) * 0.09 * k;
      p.fr = -1.02 + Math.sin(t * 23 + 2.1) * 0.09 * k;
      p.hx = 0.1 + Math.sin(t * 0.7) * 0.03;
      p.hy = Math.sin(t * 0.33) * 0.12;
      break;
    }

    case 'think':
      seated(p, inp.seat);
      p.alx = -0.55;
      p.fl = -0.9;
      p.arx = -0.95;
      p.arz = 0.25;
      p.fr = -2.25;
      p.hz = 0.16;
      p.hx = -0.08;
      p.hy = Math.sin(t * 0.6) * 0.1;
      break;

    case 'drinkSit':
    case 'drinkStand': {
      if (name === 'drinkSit') seated(p, inp.seat);
      const lift = pulse(t, 5.5, 2.6);
      p.alx = name === 'drinkSit' ? -0.55 : 0;
      p.fl = name === 'drinkSit' ? -0.9 : -0.1;
      p.arx = -0.55 - 0.5 * lift;
      p.arz = 0.1 * lift;
      p.fr = -1.05 - 1.2 * lift;
      p.hx = -0.18 * lift;
      p.hy = name === 'drinkStand' ? Math.sin(t * 0.4) * 0.3 * (1 - lift) : 0;
      break;
    }

    case 'panic': {
      seated(p, inp.seat);
      const w = Math.sin(t * 17);
      p.y = inp.seat + Math.abs(Math.sin(t * 9)) * 0.03;
      p.alz = 2.55 + w * 0.28;
      p.arz = -2.55 + w * 0.28;
      p.fl = p.fr = -0.5;
      p.hy = Math.sin(t * 13) * 0.4;
      p.hx = -0.1;
      p.lean = -0.08;
      break;
    }

    case 'cheer': {
      seated(p, inp.seat);
      const b = Math.abs(Math.sin(t * 7));
      p.y = inp.seat + b * 0.06;
      p.alz = 2.75 - b * 0.2;
      p.arz = -2.75 + b * 0.2;
      p.fl = p.fr = -0.15;
      p.hx = -0.25;
      p.lean = -0.1;
      break;
    }

    case 'ride':
    case 'rideStop':
      p.y = inp.seat;
      p.lean = 0.3;
      p.llx = p.lrx = -1.28;
      p.llz = 0.14;
      p.lrz = -0.14;
      p.sl = p.sr = 1.12;
      p.alx = p.arx = -1.5;
      p.alz = 0.12;
      p.arz = -0.12;
      p.fl = p.fr = -0.22;
      p.hx = -0.26 + Math.sin(t * 0.9) * 0.02;
      p.hy = Math.sin(t * 0.37) * 0.18;
      if (name === 'rideStop') {
        // Chống chân trái khi dừng đèn đỏ.
        p.llx = -0.35;
        p.llz = 0.42;
        p.sl = 0.2;
        p.hy = Math.sin(t * 0.8) * 0.5;
      }
      break;

    case 'sleep':
      p.alz = 0.3;
      p.arz = -0.3;
      p.fl = p.fr = -0.5;
      p.hy = 0.35;
      p.llz = 0.08;
      p.lrz = -0.08;
      p.lean = Math.sin(t * 1.1) * 0.02;
      break;

    case 'brush':
      p.arx = -1.0;
      p.arz = 0.35;
      p.fr = -2.05 + Math.sin(t * 19) * 0.12;
      p.alx = 0.1;
      p.alz = 0.5;
      p.fl = -1.3;
      p.hy = Math.sin(t * 19) * 0.03;
      break;

    case 'cook':
      p.lean = 0.12;
      p.arx = -0.85 + Math.sin(t * 4.5) * 0.12;
      p.arz = Math.cos(t * 4.5) * 0.16;
      p.fr = -0.85;
      p.alx = -0.4;
      p.fl = -1.1;
      p.hx = 0.22;
      break;

    case 'eat': {
      p.y = inp.seat;
      p.llx = p.lrx = -1.95;
      p.llz = 0.25;
      p.lrz = -0.25;
      p.sl = p.sr = 2.1;
      const bite = pulse(t, 3.4, 1.6);
      p.lean = 0.3 - 0.12 * bite;
      p.alx = -0.75;
      p.alz = -0.2;
      p.fl = -1.15;
      p.arx = -0.8 - 0.25 * bite;
      p.arz = 0.2;
      p.fr = -1.0 - 1.15 * bite;
      p.hx = 0.25 - 0.2 * bite;
      break;
    }

    case 'water':
      p.arx = -1.05 + Math.sin(t * 1.5) * 0.08;
      p.fr = -0.45;
      p.arz = -0.1;
      p.hx = 0.2;
      p.lean = 0.08;
      break;

    case 'pet':
      p.y = 0.3;
      p.llx = p.lrx = -2.1;
      p.llz = 0.2;
      p.lrz = -0.2;
      p.sl = p.sr = 2.3;
      p.lean = 0.38;
      p.arx = -1.15 + Math.sin(t * 4) * 0.14;
      p.fr = -0.35;
      p.alx = -0.6;
      p.fl = -1.2;
      p.hx = 0.2;
      break;

    case 'lounge':
      p.y = inp.seat;
      p.lean = -0.22;
      p.llx = p.lrx = -1.5;
      p.llz = 0.06;
      p.lrz = -0.06;
      p.sl = p.sr = 0.12;
      p.alx = p.arx = -0.45;
      p.alz = -0.15;
      p.arz = 0.15;
      p.fl = p.fr = -1.25;
      p.hx = 0.28;
      break;

    case 'phone':
      seated(p, inp.seat);
      p.arx = -0.6;
      p.arz = 0.2;
      p.fr = -1.95;
      p.alx = -0.5;
      p.fl = -0.9;
      p.hx = 0.3;
      p.hy = 0.12;
      break;

    case 'stretch': {
      const b = 0.5 + 0.5 * Math.sin(t * 1.6);
      p.alz = 2.2 + b * 0.6;
      p.arz = -2.2 - b * 0.6;
      p.fl = p.fr = -0.2;
      p.hx = -0.3 * b;
      p.lean = -0.12 * b;
      break;
    }

    case 'curl': {
      // Cuốn tạ luân phiên hai tay.
      const s = Math.sin(t * 2.4);
      p.alx = p.arx = -0.12;
      p.fl = -0.25 - 1.9 * Math.max(0, s);
      p.fr = -0.25 - 1.9 * Math.max(0, -s);
      p.llz = 0.08;
      p.lrz = -0.08;
      break;
    }

    case 'squat': {
      const d = 0.5 - 0.5 * Math.cos(t * 2);
      p.y = STAND_Y - 0.2 * d;
      p.lean = 0.45 * d;
      p.llx = p.lrx = -1.25 * d;
      p.sl = p.sr = 1.9 * d;
      p.llz = 0.14;
      p.lrz = -0.14;
      p.alx = p.arx = -0.3 - 0.5 * d;
      p.alz = 0.18;
      p.arz = -0.18;
      p.hx = -0.25 * d;
      break;
    }

    case 'press': {
      // Nằm ngửa trên ghế, đẩy tạ lên rồi hạ xuống ngực.
      const down = 0.5 - 0.5 * Math.cos(t * 2.2);
      p.alx = p.arx = -1.57 + 0.75 * down;
      p.alz = 0.1 + 0.55 * down;
      p.arz = -0.1 - 0.55 * down;
      p.fl = p.fr = -1.5 * down;
      p.llx = p.lrx = -0.45;
      p.sl = p.sr = 1.45;
      p.llz = 0.18;
      p.lrz = -0.18;
      break;
    }

    case 'row': {
      // Gập người kéo tạ về phía hông.
      const pull = 0.5 - 0.5 * Math.cos(t * 2.3);
      p.y = STAND_Y - 0.05;
      p.lean = 0.85;
      p.llx = p.lrx = -0.4;
      p.sl = p.sr = 0.65;
      p.llz = 0.1;
      p.lrz = -0.1;
      p.alx = p.arx = -0.85 + 1.25 * pull;
      p.alz = 0.12;
      p.arz = -0.12;
      p.fl = p.fr = -0.1 - 1.35 * pull;
      p.hx = -0.45;
      break;
    }

    case 'overhead': {
      // Đẩy tạ từ ngang vai lên quá đầu.
      const up = 0.5 - 0.5 * Math.cos(t * 2.1);
      p.alx = p.arx = -0.75 - 2.2 * up;
      p.alz = 0.3;
      p.arz = -0.3;
      p.fl = p.fr = -2.05 + 1.95 * up;
      p.llz = 0.1;
      p.lrz = -0.1;
      p.hx = -0.12 * up;
      break;
    }

    case 'crunch': {
      // Nằm ngửa trên thảm, co gối, tay để sau đầu, gập bụng.
      const up = 0.5 - 0.5 * Math.cos(t * 2.4);
      p.lean = 0.1 + 0.65 * up;
      p.llx = p.lrx = -0.95;
      p.sl = p.sr = 1.75;
      p.llz = 0.12;
      p.lrz = -0.12;
      p.alx = p.arx = -2.5;
      p.alz = 0.35;
      p.arz = -0.35;
      p.fl = p.fr = -1.9;
      p.hx = 0.2;
      break;
    }

    case 'read': {
      p.y = inp.seat;
      if (inp.seat > 0.5) {
        // Trên giường: duỗi chân, tựa lưng.
        p.lean = -0.2;
        p.llx = p.lrx = -1.5;
        p.llz = 0.06;
        p.lrz = -0.06;
        p.sl = p.sr = 0.12;
      } else {
        p.lean = 0.12;
        p.llx = p.lrx = -1.95;
        p.llz = 0.25;
        p.lrz = -0.25;
        p.sl = p.sr = 2.1;
      }
      // Thỉnh thoảng lật trang bằng tay trái.
      const turn = pulse(t, 9, 1.1);
      p.arx = -0.85;
      p.arz = 0.28;
      p.fr = -1.05;
      p.alx = -0.85 - 0.12 * turn;
      p.alz = -0.28 - 0.3 * turn;
      p.fl = -1.05 - 0.2 * turn;
      p.hx = 0.3;
      p.hy = Math.sin(t * 0.7) * 0.07;
      break;
    }

    case 'wrap': {
      // Ngồi bệt gói bánh: hai tay gấp lá, buộc lạt trước bụng.
      p.y = inp.seat;
      p.llx = p.lrx = -1.95;
      p.llz = 0.25;
      p.lrz = -0.25;
      p.sl = p.sr = 2.1;
      p.lean = 0.34;
      const w = Math.sin(t * 2.6);
      p.alx = -0.72 - 0.1 * w;
      p.arx = -0.72 + 0.1 * w;
      p.alz = -0.22 - 0.1 * Math.max(0, w);
      p.arz = 0.22 - 0.1 * Math.min(0, w);
      p.fl = -0.95 + 0.18 * w;
      p.fr = -0.95 - 0.18 * w;
      p.hx = 0.32 + 0.04 * Math.sin(t * 1.3);
      break;
    }

    case 'offer': {
      // Hai tay chắp trước ngực, cúi nhẹ theo nhịp.
      const bow = pulse(t, 4.6, 2.2);
      p.lean = 0.08 + 0.34 * bow;
      p.alx = p.arx = -0.82;
      p.alz = -0.3;
      p.arz = 0.3;
      p.fl = p.fr = -1.5;
      p.hx = 0.12 + 0.12 * bow;
      break;
    }

    case 'watch': {
      // Đứng ngửa mặt xem pháo hoa, thỉnh thoảng giơ tay chỉ.
      const point = pulse(t, 7.5, 2.8);
      p.hx = -0.36 + Math.sin(t * 0.8) * 0.05;
      p.hy = Math.sin(t * 0.5) * 0.28;
      p.lean = -0.05;
      p.arx = -2.3 * point;
      p.arz = -0.1 - 0.15 * point;
      p.fr = -0.12;
      p.llz = 0.06;
      p.lrz = -0.06;
      break;
    }

    case 'racket': {
      // Tay phải cầm vợt: chờ trước ngực, vòng ra sau đầu, vụt thẳng lên rồi thu về.
      const s = inp.swing ?? -1;
      const run = Math.min(1, (inp.pace ?? 0) / 2.2);
      const step = Math.sin(t * 13) * run;
      const ready: [number, number] = [-0.75, -1.3];
      const back: [number, number] = [-2.9, -1.9];
      const hit: [number, number] = [-2.75, -0.1];
      const after: [number, number] = [-1.0, -0.35];
      const [a, b, u] = s < -0.45 ? [ready, back, (s + 1) / 0.55] : s < 0 ? [back, hit, (s + 0.45) / 0.45] : s < 0.45 ? [hit, after, s / 0.45] : [after, ready, (s - 0.45) / 0.55];
      p.arx = a[0] + (b[0] - a[0]) * u;
      p.fr = a[1] + (b[1] - a[1]) * u;
      p.arz = -0.12;
      p.alx = -0.6;
      p.alz = 0.35 + 0.5 * Math.max(0, 1 - Math.abs(s));
      p.fl = -0.8;
      p.y = STAND_Y - 0.04 + (s > -0.4 && s < 0.4 ? 0.09 * (1 - Math.abs(s) / 0.4) : 0);
      p.lean = 0.14;
      p.twist = s > -0.6 && s < 0.8 ? 0.35 * Math.sin((s + 0.6) * 2.2) : 0;
      p.llx = -0.3 + step * 0.7;
      p.lrx = -0.3 - step * 0.7;
      p.sl = 0.55 + Math.max(0, -step) * 0.5;
      p.sr = 0.55 + Math.max(0, step) * 0.5;
      p.llz = 0.16;
      p.lrz = -0.16;
      p.hx = -0.22;
      break;
    }

    case 'toast': {
      // Ngồi ghế thấp, vươn tay cụng ly giữa bàn.
      p.y = inp.seat;
      p.llx = p.lrx = -1.95;
      p.llz = 0.25;
      p.lrz = -0.25;
      p.sl = p.sr = 2.1;
      p.lean = 0.3;
      p.arx = -1.75 + Math.sin(t * 9) * 0.06;
      p.arz = 0.15;
      p.fr = -0.35;
      p.alx = -0.5;
      p.fl = -1.1;
      p.hx = -0.2;
      break;
    }

    case 'strum':
      // Đứng gảy đàn ghi ta, đầu gật theo nhịp.
      p.alx = -0.95;
      p.alz = 0.62;
      p.fl = -1.35;
      p.arx = -0.42;
      p.arz = 0.18;
      p.fr = -1.45 + Math.sin(t * 9) * 0.22;
      p.hx = 0.1 + Math.abs(Math.sin(t * 4.5)) * 0.08;
      p.roll = Math.sin(t * 2.25) * 0.05;
      p.hz = -Math.sin(t * 2.25) * 0.06;
      break;

    case 'talk': {
      if (inp.seat > 0.5) seated(p, inp.seat);
      else {
        p.y = inp.seat;
        p.llx = p.lrx = -1.95;
        p.llz = 0.25;
        p.lrz = -0.25;
        p.sl = p.sr = 2.1;
      }
      p.lean = 0.12;
      p.alx = -0.7;
      p.fl = -1.1 + Math.sin(t * 3.1) * 0.25;
      p.arx = -0.75 + Math.sin(t * 2.3) * 0.15;
      p.fr = -1.2 + Math.sin(t * 2.7 + 1) * 0.3;
      p.hy = Math.sin(t * 0.9) * 0.3;
      p.hx = Math.sin(t * 5) * 0.04;
      break;
    }
  }
}
