/**
 * Những thứ thay đổi theo từng ngày: bài tập, món ăn, việc buổi sáng, buổi tối.
 * Sửa danh sách và xác suất (0 – 1) ở đây; khung giờ chung nằm trong schedule.ts.
 */
export type GymFocus = 'push' | 'pull' | 'legs' | 'shoulders' | 'cardio';

/** Buổi tập theo thứ: 1 = thứ Hai … 5 = thứ Sáu. */
export const GYM_SPLIT: Record<number, GymFocus> = {
  1: 'push',
  2: 'pull',
  3: 'legs',
  4: 'shoulders',
  5: 'cardio',
};

export interface Dish {
  /** Tên món, viết thường để ghép vào câu: "Ăn cơm với …". */
  name: string;
  /** Dòng trạng thái lúc đang nấu. */
  cook: string;
  bubble: string;
  /** Món nước / mì: bày tô thay vì mâm cơm, và không mang đi làm được. */
  bowl?: boolean;
}

/** Các món tự nấu buổi tối (và buổi trưa ngày nghỉ). Xoay vòng, hết lượt mới lặp lại. */
export const HOME_DISHES: Dish[] = [
  { name: 'thịt kho trứng', cook: 'Kho thịt với trứng', bubble: 'Thơm nước dừa quá' },
  { name: 'đậu sốt cà chua', cook: 'Rán đậu, sốt cà chua', bubble: 'Đậu rán phải giòn mới ngon' },
  { name: 'gà rang gừng', cook: 'Rang gà với gừng', bubble: 'Trời này ăn gà gừng là chuẩn' },
  { name: 'thịt luộc, rau muống xào tỏi', cook: 'Luộc thịt, xào rau muống', bubble: 'Nhiều tỏi vào' },
  { name: 'mì trứng', cook: 'Nấu mì trứng cho nhanh', bubble: 'Mì hai trứng, sang rồi', bowl: true },
  { name: 'bò xào cần tỏi', cook: 'Xào bò với cần tỏi', bubble: 'Lửa to lên nào' },
  { name: 'cá sốt cà chua', cook: 'Rán cá, sốt cà chua', bubble: 'Mèo ơi, tí có phần' },
  { name: 'sườn xào chua ngọt', cook: 'Xào sườn chua ngọt', bubble: 'Nước sốt sánh lại rồi' },
  { name: 'trứng rán, canh rau ngót', cook: 'Rán trứng, nấu canh rau ngót', bubble: 'Đơn giản mà ngon' },
];

/** Món cho hộp cơm khi tối qua không có đồ ăn thừa mang đi được. */
export const QUICK_RICE: Dish = { name: 'cơm rang trứng', cook: 'Rang cơm với trứng', bubble: 'Cơm nguội rang là ngon nhất' };

/** Món quán ngoài (khớp biển hiệu "Phở bò · Bún chả" của quán vỉa hè). */
export const STREET_DISHES = ['phở bò', 'bún chả', 'phở bò tái lăn', 'phở gầu'];

/*
 * Xác suất trung bình. Những việc "thi thoảng" (từ 0.25 trở xuống) không bao giờ rơi vào hai ngày liền nhau.
 */

/** Bữa trưa ngày đi làm: đa số mang cơm, thi thoảng ăn ngoài (trừ hôm đã dậy nấu cơm). */
export const LUNCH_OUT_CHANCE = 0.2;
/** Sáng ngày đi làm dậy nấu cơm luôn. */
export const MORNING_COOK_CHANCE = 0.2;
/** Tối ngày đi làm ra ngoài (cà phê với bạn hoặc ăn tối ở quán). */
export const EVENING_OUT_CHANCE = 0.15;
/** Phải ở lại tăng ca. */
export const OVERTIME_CHANCE = 0.1;
/** Tối ở phòng: phần còn lại là vừa code vừa đọc sách. */
export const EVENING_CODE_ONLY_CHANCE = 0.4;
export const EVENING_READ_ONLY_CHANCE = 0.25;
/** Trước khi ngủ đọc sách thay vì xem phim (chỉ tính những tối chưa đọc sách). */
export const BED_READ_CHANCE = 0.45;

/** Việc lặt vặt buổi sáng: xác suất làm trong ngày. Thứ tự được xáo mỗi ngày. */
export const MORNING_CHANCES = {
  coffee: 0.95,
  water: 0.4,
  cat: 0.75,
  read: 0.35,
  news: 0.7,
} as const;
