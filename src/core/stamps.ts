import type { Activity } from '../config/schedule';
import type { Season } from './season';

/**
 * Sổ tem: mỗi con tem ghi lại một khoảnh khắc người xem đã bắt gặp (đèn đỏ, cơn giông, pháo hoa, mùng một Tết…).
 * Phần này chỉ là luật thuần; việc theo dõi và lưu nằm ở `src/ui/Stamps.tsx` và `src/core/clock.ts`.
 */
export interface Moment {
  activity: Activity;
  /** Giờ trong ngày, 0 – 24. */
  hour: number;
  rain: number;
  storm: number;
  fog: number;
  /** Độ tối của trời, 0 – 1. */
  night: number;
  /** Mặt trời đang sát đường chân trời. */
  sunLow: boolean;
  fireworks: boolean;
  /** Tuần trăng, 0.5 là trăng tròn. */
  moon: number;
  season: Season | null;
  lunarDay: number;
  lunarMonth: number;
  /** Lý do xe đang dừng, rỗng nếu đang chạy hoặc không đi đường. */
  stop: 'light' | 'jam' | 'rest' | '';
  /** Số sự cố đã xử lý xong trong phiên này. */
  fixed: number;
  petting: boolean;
  /** Độ gắt của nắng nóng, 0 – 1. */
  heat: number;
  /** Vừa có hàng rong đi ngang gần nhân vật. */
  vendor: boolean;
  /** Chuồn chuồn đang bay thấp quanh nhân vật (trời sắp mưa). */
  dragonflies: boolean;
  /** Radio trong phòng đang phát. */
  radio: boolean;
}

export interface Stamp {
  id: string;
  emoji: string;
  name: string;
  /** Gợi ý cách tìm, hiện khi chưa có tem. */
  hint: string;
  /** Màu nền của con tem. */
  color: string;
  test: (m: Moment) => boolean;
}

const doing = (...list: Activity[]) => (m: Moment) => list.includes(m.activity);

export const STAMPS: readonly Stamp[] = [
  { id: 'cu-dem', emoji: '🦉', name: 'Cú đêm', hint: 'Ghé thăm lúc nửa đêm về sáng, khi cả phố đã ngủ', color: '#5b6ee1', test: (m) => m.activity === 'sleep' && m.hour < 5 },
  { id: 'gym', emoji: '🏋️', name: 'Dậy sớm', hint: 'Xem một buổi tập lúc sáng sớm ngày đi làm', color: '#f94f8a', test: doing('gym') },
  { id: 'den-do', emoji: '🚦', name: 'Đèn đỏ', hint: 'Bắt gặp lúc đang dừng chờ đèn đỏ', color: '#ff6b6b', test: (m) => m.stop === 'light' },
  { id: 'tac-duong', emoji: '🚗', name: 'Giờ cao điểm', hint: 'Kẹt giữa dòng xe lúc đi làm hoặc tan tầm', color: '#ff9e80', test: (m) => m.stop === 'jam' },
  { id: 'su-co', emoji: '🔥', name: 'Lính cứu hoả', hint: 'Chứng kiến một sự cố production được xử lý xong', color: '#e76f51', test: (m) => m.fixed > 0 },
  { id: 'pho', emoji: '🍜', name: 'Phở vỉa hè', hint: 'Hôm nào không mang cơm thì ra quán', color: '#ffd166', test: doing('lunch', 'dinnerout') },
  { id: 'tu-nau', emoji: '🍳', name: 'Tự nấu', hint: 'Có mặt lúc đang đứng bếp', color: '#f4a261', test: doing('cook') },
  { id: 'con-sen', emoji: '🐱', name: 'Con sen', hint: 'Buổi sáng thường có vài phút chơi với mèo', color: '#57cc99', test: (m) => m.petting },
  { id: 'ca-phe', emoji: '☕', name: 'Cà phê', hint: 'Cuối tuần hay ngồi quán quen ở Tây Hồ', color: '#b08968', test: doing('cafe') },
  { id: 'cau-long', emoji: '🏸', name: 'Sân cầu', hint: 'Sáng Chủ nhật, bảy rưỡi', color: '#2a9d8f', test: doing('badminton') },
  { id: 'pho-di-bo', emoji: '🍦', name: 'Phố đi bộ', hint: 'Tối ngày nghỉ dạo quanh Hồ Gươm', color: '#48bfe3', test: doing('lakewalk') },
  { id: 'dzo', emoji: '🍻', name: 'Dzô!', hint: 'Tối ngày nghỉ ra quán với bạn', color: '#ffb703', test: doing('beer') },
  { id: 'mua', emoji: '🌧️', name: 'Áo mưa', hint: 'Gặp một cơn mưa', color: '#7aa5d2', test: (m) => m.rain > 0.3 },
  { id: 'giong', emoji: '⛈️', name: 'Sấm chớp', hint: 'Chiều tối mùa hè hay có giông', color: '#6d6a9c', test: (m) => m.storm > 0.5 },
  { id: 'suong', emoji: '🌫️', name: 'Sương sớm', hint: 'Sáng mùa đông và mùa xuân, trời hay mù', color: '#a9b4c2', test: (m) => m.fog > 0.3 },
  { id: 'hoang-hon', emoji: '🌇', name: 'Hoàng hôn', hint: 'Đúng lúc mặt trời sắp lặn', color: '#ff8c61', test: (m) => m.sunLow && m.hour > 15 && m.night < 0.6 },
  { id: 'trang-ram', emoji: '🌕', name: 'Đêm rằm', hint: 'Một đêm trăng tròn', color: '#3d4a8a', test: (m) => m.night > 0.6 && Math.abs(m.moon - 0.5) < 0.035 },
  { id: 'phao-hoa', emoji: '🎆', name: 'Pháo hoa', hint: 'Giao thừa, hoặc 21:00 các ngày 30/4, 2/9, 10/10', color: '#7b2cbf', test: (m) => m.fireworks },
  { id: 've-que', emoji: '🛣️', name: 'Đường về quê', hint: 'Sáng ngày đầu kỳ nghỉ Tết', color: '#e9483d', test: doing('roadtrip') },
  { id: 'banh-chung', emoji: '🌿', name: 'Nồi bánh chưng', hint: 'Những ngày giáp Tết ở quê', color: '#4a9a4f', test: doing('banhchung') },
  { id: 'tet', emoji: '🧧', name: 'Mùng một Tết', hint: 'Ngày đầu năm âm lịch', color: '#e63946', test: (m) => m.lunarMonth === 1 && m.lunarDay === 1 },
  { id: 'trung-thu', emoji: '🥮', name: 'Trung Thu', hint: 'Tuần trước rằm tháng Tám', color: '#f2a65a', test: (m) => m.season === 'trungthu' },
  { id: 'noel', emoji: '🎄', name: 'Giáng sinh', hint: 'Tháng Mười Hai, trước ngày 26', color: '#2d936c', test: (m) => m.season === 'noel' },
  { id: 'binh-minh', emoji: '🌅', name: 'Bình minh', hint: 'Đúng lúc mặt trời vừa lên', color: '#ffb86b', test: (m) => m.sunLow && m.hour < 9 && m.night < 0.6 },
  { id: 'nang-nong', emoji: '🥵', name: 'Nắng đổ lửa', hint: 'Một buổi trưa hè từ 35 độ trở lên', color: '#f77f00', test: (m) => m.heat > 0.5 },
  { id: 'chuon-chuon', emoji: '🌦️', name: 'Chuồn chuồn bay thấp', hint: 'Ngày hè, ngoài trời, chừng nửa tiếng trước cơn mưa', color: '#6fb1a0', test: (m) => m.dragonflies },
  { id: 'hang-rong', emoji: '🧺', name: 'Hàng rong', hint: 'Gặp một gánh hàng, xe hoa hay xe bánh mì trên phố', color: '#c9a66b', test: (m) => m.vendor },
  { id: 'lo-fi', emoji: '📻', name: 'Lo-fi', hint: 'Tối ở phòng, lúc ngồi máy hoặc đọc sách có mở radio', color: '#9b5de5', test: (m) => m.radio },
  { id: 'tang-ca', emoji: '🌃', name: 'Tăng ca', hint: 'Thi thoảng phải ở lại văn phòng tới tối', color: '#3a5a8c', test: (m) => m.activity === 'work' && m.hour > 19.1 },
  { id: 'buu-thiep', emoji: '📸', name: 'Bưu tá', hint: 'Chụp một tấm bưu thiếp', color: '#3d9bff', test: () => false },
];

/** Các tem mà khoảnh khắc này xứng đáng nhận. */
export const matching = (m: Moment): string[] => STAMPS.filter((s) => s.test(m)).map((s) => s.id);

/** Phải bắt gặp liên tục chừng này lần kiểm tra mới được tem, để kéo lướt qua thanh thời gian không tính. */
export const HOLD_TICKS = 4;

/**
 * Cập nhật bộ đếm giữ của từng tem sau một lần kiểm tra và trả về những tem vừa đủ điều kiện.
 * `have` là các tem đã có: không đếm lại.
 */
export function advance(holds: Map<string, number>, now: readonly string[], have: ReadonlySet<string>): string[] {
  const won: string[] = [];
  for (const id of [...holds.keys()]) if (!now.includes(id)) holds.delete(id);
  for (const id of now) {
    if (have.has(id)) continue;
    const n = (holds.get(id) ?? 0) + 1;
    if (n >= HOLD_TICKS) {
      holds.delete(id);
      won.push(id);
    } else holds.set(id, n);
  }
  return won;
}

/** Đọc sổ tem đã lưu: bỏ qua mọi thứ không đúng dạng hoặc không còn trong danh sách. */
export function parseAlbum(raw: string | null): Record<string, number> {
  if (!raw) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return {};
    const out: Record<string, number> = {};
    for (const s of STAMPS) {
      const at = (data as Record<string, unknown>)[s.id];
      if (typeof at === 'number' && Number.isFinite(at)) out[s.id] = at;
    }
    return out;
  } catch {
    return {};
  }
}
