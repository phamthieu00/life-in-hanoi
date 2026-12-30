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
  /** Đang bắn pháo hoa gần đó. */
  fireworks?: boolean;
  /** Giông, 0 – 1. */
  storm?: number;
  /** Giữa hè, 0 – 1 (mùa ve kêu). */
  summer?: number;
  /** Bếp lửa ngoài sân đang cháy (nồi bánh chưng). */
  fire?: boolean;
  /** Radio trong phòng đang mở (lúc ngồi máy hoặc đọc sách). */
  radio?: boolean;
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
  cicadas: number;
  sizzle: number;
  purr: number;
  horns: number;
  passes: number;
  clinks: number;
  meows: number;
  /** Độ to của tiếng pháo hoa (0 – 1); dưới 0.5 là nghe từ trong nhà. */
  booms: number;
  /** Độ to của tiếng sấm (0 – 1); dưới 0.6 là nghe từ trong nhà. */
  thunder: number;
  /** Nhạc lo-fi từ chiếc radio trong phòng. */
  radio: number;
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
  cicadas: 0,
  sizzle: 0,
  purr: 0,
  horns: 0,
  passes: 0,
  clinks: 0,
  meows: 0,
  booms: 0,
  thunder: 0,
  radio: 0,
};

/** Tốc độ xe (đơn vị bản đồ mỗi giây) ứng với lúc chạy nhanh nhất. */
const TOP_SPEED = 5.5;
/** Trên quốc lộ thì chạy nhanh hơn. */
const TOP_SPEED_ROAD = 11;

/** Ve kêu to cỡ nào ở từng cảnh: chỗ nhiều cây thì ran, trong nhà chỉ vọng vào. */
const CICADAS: Record<string, number> = { que: 1, lake: 0.9, road: 0.6, lunch: 0.6, city: 0.45, beer: 0.4, room: 0.15, cafe: 0.15 };

/** Mùa ve: rộ từ giữa tháng 5 đến giữa tháng 8. */
export const cicadaSeason = (doy: number) => smoothstep(125, 150, doy) * (1 - smoothstep(215, 240, doy));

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
    case 'road': {
      outdoor = true;
      m.traffic = 0.3 + 0.2 * density;
      m.passes = 0.12 + 0.06 * density;
      m.horns = 0.02;
      m.crickets = 0.5 * night;
      if (i.ride) {
        m.rev = i.ride.stopped ? 0 : 0.3 + 0.7 * clamp(i.ride.speed / TOP_SPEED_ROAD);
        m.engine = i.ride.stopped ? 0.25 : 0.8 + 0.2 * m.rev;
      }
      break;
    }
    case 'que':
      outdoor = true;
      m.traffic = 0.02;
      m.room = 0.25;
      m.murmur = 0.1;
      m.crickets = 0.9 * night;
      m.sizzle = i.fire ? 0.3 : 0;
      break;
    case 'court':
      m.room = 0.7;
      m.office = 0.35;
      m.murmur = 0.25;
      m.traffic = 0.05 * density;
      break;
    case 'lake':
      outdoor = true;
      m.traffic = 0.12;
      m.murmur = 0.6;
      m.crickets = 0.25 * night;
      break;
    case 'beer':
      outdoor = true;
      m.traffic = 0.35 * (0.4 + 0.6 * density);
      m.murmur = 0.85;
      m.horns = 0.02 + 0.03 * density;
      m.passes = 0.03 + 0.05 * density;
      m.clinks = 0.2;
      m.sizzle = i.fire ? 0.12 : 0;
      break;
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
      m.radio = i.radio ? 1 : 0;
  }

  m.rain = rain ** 0.7 * (outdoor ? 1 : 0.4);
  m.rainCutoff = outdoor ? 6500 : 1200;
  m.crickets *= 1 - rain;
  m.cicadas = (CICADAS[i.scene] ?? 0) * clamp(i.summer ?? 0) * smoothstep(6, 8, i.hour) * (1 - smoothstep(17.5, 19, i.hour)) * (1 - rain);
  m.thunder = (i.storm ?? 0) > 0.5 ? (outdoor ? 1 : 0.5) : 0;
  m.booms = i.fireworks ? (outdoor ? 1 : 0.4) : 0;

  // Đang ngủ: gần như im lặng, chỉ còn chút hơi phòng và tiếng mưa rất xa.
  if (i.asleep) {
    const hush = 0.12;
    m.traffic *= hush;
    m.rain *= 0.3;
    m.rainCutoff = 600;
    m.room *= 0.15;
    m.crickets *= hush;
    m.cicadas *= hush;
    m.thunder *= 0.3;
    m.office = m.murmur = m.sizzle = m.purr = m.engine = m.radio = 0;
    m.horns = m.passes = m.clinks = m.meows = m.booms = 0;
  }
  return m;
}
