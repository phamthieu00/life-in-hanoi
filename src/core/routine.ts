import {
  BED_READ_CHANCE,
  EVENING_CODE_ONLY_CHANCE,
  EVENING_OUT_CHANCE,
  EVENING_READ_ONLY_CHANCE,
  GYM_SPLIT,
  HOME_DISHES,
  LUNCH_OUT_CHANCE,
  MORNING_CHANCES,
  MORNING_COOK_CHANCE,
  OVERTIME_CHANCE,
  QUICK_RICE,
  STREET_DISHES,
  type Dish,
  type GymFocus,
} from '../config/routine';
import { BADMINTON_CHANCE, BEER_CHANCE, HOTPOT_MONTHS, LAKE_CHANCE } from '../config/schedule';
import { holidayName } from './holidays';
import { hash2, mulberry32, pick } from './rng';
import { nightShow } from './season';

/** Mỗi quyết định dùng một "muối" riêng để không dính vào nhau. */
const SALT = { lunchOut: 101, morningCook: 103, out: 107, outKind: 109, overtime: 113, evening: 127, bed: 131, street: 137, chores: 139, dish: 149, court: 151, night: 157 };

export type Evening = 'code' | 'read' | 'both';
export type Chore = keyof typeof MORNING_CHANCES | 'pack';

export interface Routine {
  gym: GymFocus;
  /** Trưa ngày đi làm ăn ngoài quán (nếu không thì mang cơm). */
  lunchOut: boolean;
  /** Món trong hộp cơm: đồ ăn tối qua, hoặc món vừa nấu buổi sáng. */
  bento: string;
  /** Sáng ngày đi làm có nấu cơm. */
  morningCook: boolean;
  /** Tối ngày đi làm ra ngoài: cà phê với bạn, ăn tối ở quán, hoặc không. */
  eveningOut: 'cafe' | 'dinner' | null;
  overtime: boolean;
  evening: Evening;
  /** Trước khi ngủ đọc sách thay vì xem phim. */
  bedRead: boolean;
  /** Món tối nay nấu ở nhà. */
  dinner: Dish;
  /** Món nấu buổi trưa ngày nghỉ, hoặc buổi sáng ngày đi làm. */
  dayMeal: Dish;
  /** Món quán nếu hôm nay ăn ngoài. */
  street: string;
}

/** Thứ trong tuần của một ngày: 0 = Chủ nhật … 6 = thứ Bảy. 1970-01-01 là thứ Năm. */
export const dowOf = (day: number) => (((day + 4) % 7) + 7) % 7;

/** Ngày phải đi làm: thứ Hai – thứ Sáu và không phải ngày lễ. */
export const isWorkday = (day: number) => dowOf(day) !== 0 && dowOf(day) !== 6 && !holidayName(day);

/**
 * Hôm nay có xảy ra không, tính trung bình đúng bằng `chance`.
 * Với việc "thi thoảng" (tối đa 0.25) thì không bao giờ rơi vào hai ngày liền nhau.
 */
export function sometimes(day: number, salt: number, chance: number): boolean {
  if (chance > 0.25) return hash2(day, salt) < chance;
  // Cần q(1 − q) = chance, vì chỉ tính khi hôm qua không trúng.
  const q = (1 - Math.sqrt(1 - 4 * chance)) / 2;
  return hash2(day, salt) < q && hash2(day - 1, salt) >= q;
}

function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  const rng = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Xoay vòng danh sách, dùng hết lượt mới lặp lại. Mỗi vòng chỉ xáo trong từng nhóm một phần ba,
 * nên thứ tự luôn đổi mà cùng một món không quay lại quá sớm.
 */
export function rotate<T>(items: readonly T[], turn: number, salt: number): T {
  const n = items.length;
  const size = Math.ceil(n / 3);
  const cycle = Math.floor(turn / n);
  const at = turn - cycle * n;
  const group = Math.floor(at / size);
  const mixed = shuffled(items.slice(group * size, (group + 1) * size), Math.floor(hash2(cycle * 3 + group, salt) * 2 ** 32));
  return mixed[at - group * size];
}

/** Tháng này đi ăn lẩu hay uống bia hơi. */
export const isHotpot = (month: number): boolean => HOTPOT_MONTHS.includes(month);

/** Tối nay ra ngoài đâu (chế độ tự động). Tối có pháo hoa thì ra Hồ Gươm xem, kể cả ngày đi làm. */
export function nightOf(day: number): 'lake' | 'beer' | null {
  if (nightShow(day)) return 'lake';
  if (isWorkday(day)) return null;
  const h = hash2(day, SALT.night);
  return h < LAKE_CHANCE ? 'lake' : h < LAKE_CHANCE + BEER_CHANCE ? 'beer' : null;
}

/** Sáng nay đi đánh cầu lông (chế độ tự động): chỉ Chủ nhật. */
export const badmintonOn = (day: number): boolean => dowOf(day) === 0 && hash2(day, SALT.court) < BADMINTON_CHANCE;

const eveningOutOf = (day: number): Routine['eveningOut'] =>
  isWorkday(day) && !nightShow(day) && sometimes(day, SALT.out, EVENING_OUT_CHANCE) ? (hash2(day, SALT.outKind) < 0.5 ? 'cafe' : 'dinner') : null;

// Hai lượt mỗi ngày (trưa, tối) trên cùng một vòng xoay nên trưa và tối không trùng món.
const dayMealOf = (day: number) => {
  const dish = rotate(HOME_DISHES, day * 2, SALT.dish);
  // Sáng ngày đi làm nấu để mang đi, nên không nấu mì.
  return dish.bowl && isWorkday(day) ? QUICK_RICE : dish;
};
const dinnerOf = (day: number) => rotate(HOME_DISHES, day * 2 + 1, SALT.dish);

/** Những lựa chọn riêng của một ngày. Hàm thuần: tua lại ngày cũ sẽ thấy đúng như trước. */
export function routineOf(day: number): Routine {
  const work = isWorkday(day);
  const eveningOut = eveningOutOf(day);
  const morningCook = work && sometimes(day, SALT.morningCook, MORNING_COOK_CHANCE);
  const e = hash2(day, SALT.evening);
  // Cơm hộp: món vừa nấu sáng nay, không thì đồ ăn tối qua. Tối qua ăn mì hoặc ăn ngoài thì rang cơm.
  const source = morningCook ? dayMealOf(day) : eveningOutOf(day - 1) === 'dinner' || nightOf(day - 1) === 'beer' ? null : dinnerOf(day - 1);
  return {
    gym: GYM_SPLIT[dowOf(day)] ?? 'cardio',
    // Đã dậy nấu cơm thì mang đi, không ăn ngoài.
    lunchOut: work && !morningCook && sometimes(day, SALT.lunchOut, LUNCH_OUT_CHANCE),
    bento: source && !source.bowl ? source.name : QUICK_RICE.name,
    morningCook,
    eveningOut,
    overtime: work && !eveningOut && !nightShow(day) && sometimes(day, SALT.overtime, OVERTIME_CHANCE),
    evening: e < EVENING_CODE_ONLY_CHANCE ? 'code' : e < EVENING_CODE_ONLY_CHANCE + EVENING_READ_ONLY_CHANCE ? 'read' : 'both',
    bedRead: hash2(day, SALT.bed) < BED_READ_CHANCE,
    dayMeal: dayMealOf(day),
    dinner: dinnerOf(day),
    street: pick(STREET_DISHES, hash2(day, SALT.street)),
  };
}

/** Việc lặt vặt buổi sáng theo thứ tự của hôm nay. `pack`: xếp cơm hộp, luôn làm sau cùng. */
export function morningChores(day: number, pack: boolean): Chore[] {
  const names = Object.keys(MORNING_CHANCES) as (keyof typeof MORNING_CHANCES)[];
  const today: Chore[] = shuffled(
    names.filter((name, i) => hash2(day * 7 + i, SALT.chores) < MORNING_CHANCES[name]),
    Math.floor(hash2(day, SALT.chores + 1) * 2 ** 32),
  );
  if (today.length === 0) today.push('coffee');
  if (pack) today.push('pack');
  return today;
}
