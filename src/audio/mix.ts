import { clamp, smoothstep } from '../core/rng';

/** Ảnh chụp trạng thái sân khấu mà phần âm thanh cần biết. */
export interface MixInput {
  scene: string;
  ride: null | { speed: number; stopped: boolean; jam: boolean };
  rain: number;
  night: number;
  /** Giờ trong ngày, dạng thập phân (0 – 24). */
  hour: number;
  asleep: boolean;
  cooking: boolean;
  petting: boolean;
  overview: boolean;
}

/**
 * Mức mong muốn của từng lớp âm thanh (0 – 1, chưa nhân hệ số âm lượng riêng của lớp)
 * và tần suất trung bình của các tiếng lẻ (lần mỗi giây).
 */
export interface Mix {
  traffic: number;
  engine: number;
  /** Độ rồ ga của xe máy: 0 nổ garanti → 1 chạy hết tốc độ. */
  rev: number;
  rain: number;
  /** Tần số cắt của tiếng mưa (Hz): ngoài trời trong trẻo, trong nhà nghe ù ù. */
  rainCutoff: number;
  room: number;
  office: number;
  murmur: number;
  crickets: number;
  sizzle: number;
  purr: number;
  horns: number;
  passes: number;
  clinks: number;
  meows: number;
}

export const SILENT: Mix = {
  traffic: 0,
  engine: 0,
  rev: 0,
  rain: 0,
  rainCutoff: 1200,
  room: 0,
  office: 0,
  murmur: 0,
  crickets: 0,
  sizzle: 0,
  purr: 0,
  horns: 0,
  passes: 0,
  clinks: 0,
  meows: 0,
};

/** Tốc độ xe (đơn vị bản đồ mỗi giây) ứng với lúc chạy nhanh nhất. */
const TOP_SPEED = 5.5;

const bell = (x: number, center: number, width: number) => Math.max(0, 1 - ((x - center) / width) ** 2);

/** Mật độ xe cộ theo giờ: 0.18 lúc nửa đêm, khoảng 0.65 ban ngày, 1 vào giờ cao điểm. */
export function trafficDensity(hour: number): number {
  const day = smoothstep(5, 6.5, hour) * (1 - smoothstep(21, 23.5, hour));
  const rush = Math.max(bell(hour, 8, 1.3), bell(hour, 18.2, 1.5));
  return 0.18 + 0.47 * day + 0.35 * rush * day;
}

export function computeMix(i: MixInput): Mix {
  const m: Mix = { ...SILENT };
  const density = trafficDensity(i.hour);
  const rain = clamp(i.rain);
  const night = clamp(i.night);

  // Toàn cảnh: chỉ một lớp nền thành phố thật nhẹ.
  if (i.overview) {
    m.traffic = 0.4 * (0.4 + 0.6 * density);
    return m;
  }

  let outdoor = false;
  switch (i.scene) {
    case 'city': {
      outdoor = true;
      const jam = i.ride?.jam ?? false;
      m.traffic = 0.5 + 0.5 * density + (jam ? 0.12 : 0);
      m.horns = 0.04 + 0.12 * density + (jam ? 0.22 : 0);
      m.passes = jam ? 0.04 : 0.05 + 0.15 * density;
      m.crickets = 0.3 * night * (1 - density);
      if (i.ride) {
        m.rev = i.ride.stopped ? 0 : 0.22 + 0.78 * clamp(i.ride.speed / TOP_SPEED);
        m.engine = i.ride.stopped ? 0.6 : 0.75 + 0.25 * m.rev;
      }
      break;
    }
    case 'lunch':
      outdoor = true;
      m.traffic = 0.5 * (0.4 + 0.6 * density);
      m.murmur = 0.45;
      m.horns = 0.03 + 0.05 * density;
      m.passes = 0.03 + 0.07 * density;
      m.clinks = 0.1;
      break;
    case 'cafe':
      m.murmur = 1;
      m.room = 0.4;
      m.traffic = 0.1 * density;
      m.clinks = 0.12;
      break;
    case 'office':
      m.office = 1;
      m.room = 0.5;
      m.murmur = 0.14;
      m.traffic = 0.05 * density;
      break;
    case 'gym':
      m.office = 0.75;
      m.room = 0.6;
      m.murmur = 0.12;
      m.traffic = 0.05 * density;
      break;
    default:
      // Phòng trọ.
      m.room = 1;
      m.traffic = 0.1 * density;
      m.crickets = 0.5 * night;
      m.sizzle = i.cooking ? 1 : 0;
      m.purr = i.petting ? 1 : 0;
      m.meows = i.petting ? 0.09 : 0;
  }

  m.rain = rain ** 0.7 * (outdoor ? 1 : 0.4);
  m.rainCutoff = outdoor ? 6500 : 1200;
  m.crickets *= 1 - rain;

  // Đang ngủ: gần như im lặng, chỉ còn chút hơi phòng và tiếng mưa rất xa.
  if (i.asleep) {
    const hush = 0.12;
    m.traffic *= hush;
    m.rain *= 0.3;
    m.rainCutoff = 600;
    m.room *= 0.15;
    m.crickets *= hush;
    m.office = m.murmur = m.sizzle = m.purr = m.engine = 0;
    m.horns = m.passes = m.clinks = m.meows = 0;
  }
  return m;
}
