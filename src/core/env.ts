import { Color, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from './rng';

/**
 * Môi trường dùng chung (trời, nắng, mưa). Sky cập nhật mỗi khung hình,
 * các thành phần khác chỉ đọc trong useFrame nên không cần React state.
 */
export const env = {
  secOfDay: 12 * 3600,
  doy: 1,
  /** Độ cao mặt trời quy ước: 1 giữa trưa, 0 lúc mọc/lặn, -1 nửa đêm. */
  alt: 1,
  /** 0 ban ngày → 1 ban đêm. */
  night: 0,
  /** Hướng tới nguồn sáng chính (mặt trời hoặc mặt trăng). */
  lightDir: new Vector3(0.3, 1, 0.4).normalize(),
  sunDir: new Vector3(0.3, 1, 0.4).normalize(),
  skyTop: new Color('#3f9cf0'),
  skyHorizon: new Color('#bfe6ff'),
  lightColor: new Color('#fff3dc'),
  lightIntensity: 2.6,
  ambient: 1.5,
  /** Cường độ mưa đã làm mượt, 0 – 1. */
  rain: 0,
  rainTarget: 0,
  temp: null as number | null,
  lampsOn: false,
};

/** Giờ mặt trời mọc/lặn gần đúng ở Hà Nội (giờ thập phân). */
export function sunTimes(doy: number): { rise: number; set: number } {
  const dayLength = 12 + 1.45 * Math.sin((2 * Math.PI * (doy - 80)) / 365);
  return { rise: 12 - dayLength / 2 - 0.1, set: 12 + dayLength / 2 - 0.1 };
}

interface Stop {
  a: number;
  top: Color;
  hor: Color;
  light: Color;
  li: number;
  amb: number;
}

const stop = (a: number, top: string, hor: string, light: string, li: number, amb: number): Stop => ({
  a,
  top: new Color(top),
  hor: new Color(hor),
  light: new Color(light),
  li,
  amb,
});

const STOPS: Stop[] = [
  stop(-1.0, '#060a1c', '#121a3a', '#93a8ee', 0.7, 0.62),
  stop(-0.25, '#0b1130', '#1c2552', '#93a8ee', 0.7, 0.66),
  stop(-0.06, '#2b2f6e', '#e07a5f', '#ffb08a', 0.7, 0.85),
  stop(0.06, '#5a8fd6', '#ffc48c', '#ffc890', 1.4, 0.95),
  stop(0.3, '#3f9cf0', '#bfe6ff', '#fff3dc', 1.95, 1.1),
  stop(1.0, '#3893ee', '#c9ecff', '#ffffff', 2.05, 1.15),
];

const RAIN_TOP = new Color('#77818f');
const RAIN_HOR = new Color('#a9b2bc');

export function updateEnv(secOfDay: number, doy: number, dt: number): void {
  const h = secOfDay / 3600;
  const { rise, set } = sunTimes(doy);
  env.secOfDay = secOfDay;
  env.doy = doy;

  let alt: number;
  if (h >= rise && h <= set) {
    const a = (Math.PI * (h - rise)) / (set - rise);
    alt = Math.sin(a);
    env.sunDir.set(Math.cos(a), Math.max(0.16, Math.sin(a)), 0.45).normalize();
    env.lightDir.copy(env.sunDir);
  } else {
    const nightLength = 24 - (set - rise);
    const tn = ((h - set + 24) % 24) / nightLength;
    alt = -Math.sin(Math.PI * tn);
    env.sunDir.set(-Math.cos(Math.PI * tn), -0.4, 0.45).normalize();
    env.lightDir.set(0.45 * Math.cos(Math.PI * tn), 0.9, -0.4).normalize();
  }
  env.alt = alt;
  env.night = 1 - smoothstep(-0.12, 0.1, alt);
  env.lampsOn = env.night > 0.35;

  let i = 0;
  while (i < STOPS.length - 2 && alt > STOPS[i + 1].a) i++;
  const s0 = STOPS[i];
  const s1 = STOPS[i + 1];
  const t = clamp((alt - s0.a) / (s1.a - s0.a));
  env.skyTop.copy(s0.top).lerp(s1.top, t);
  env.skyHorizon.copy(s0.hor).lerp(s1.hor, t);
  env.lightColor.copy(s0.light).lerp(s1.light, t);
  env.lightIntensity = lerp(s0.li, s1.li, t);
  env.ambient = lerp(s0.amb, s1.amb, t);

  // Mưa: làm mượt rồi kéo màu trời về xám.
  const k = 1 - Math.exp(-dt * 0.8);
  env.rain += (env.rainTarget - env.rain) * k;
  if (env.rain > 0.01) {
    const grey = env.rain * 0.75 * (1 - env.night * 0.6);
    env.skyTop.lerp(RAIN_TOP, grey);
    env.skyHorizon.lerp(RAIN_HOR, grey);
    env.lightIntensity *= 1 - 0.45 * env.rain;
  }
}
