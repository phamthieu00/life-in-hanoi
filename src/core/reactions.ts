import type { Object3D } from 'three';
import type { Activity } from '../config/schedule';

/**
 * Phản ứng khi người xem bấm vào nhân vật, con vật, đồ vật.
 * Tính theo giây thật (không theo giờ mô phỏng) để lúc tua nhanh vẫn kịp nhìn.
 */
export const realNow = (): number => performance.now() / 1000;

export const SAY_S = 2.8;

export interface Said {
  text: string;
  until: number;
  /** Vật đang nói: bong bóng bám theo nó. */
  anchor: Object3D;
  lift: number;
}

export const reactions = {
  /** Câu đang nói của nhân vật phụ hoặc đồ vật; mỗi lúc chỉ một câu. */
  said: null as Said | null,
  /** Câu trả lời của nhân vật chính. */
  hero: null as { text: string; until: number } | null,
  /** Người xem đã bấm trúng thứ gì đó (để gợi ý lần đầu tự biến mất). */
  tapped: false,
};

export function say(anchor: Object3D, text: string, lift: number): void {
  reactions.said = { anchor, text, lift, until: realNow() + SAY_S };
}

export function heroSay(text: string): void {
  reactions.hero = { text, until: realNow() + SAY_S };
}

/** Chọn lần lượt để bấm liên tiếp không nghe lại đúng câu vừa rồi. */
export const pick = <T>(list: readonly T[], n: number): T => list[((n % list.length) + list.length) % list.length];

/** Kéo camera quá chừng này điểm ảnh thì không tính là bấm. */
export const TAP_SLOP = 6;
export const isTap = (delta: number): boolean => delta <= TAP_SLOP;

export const HERO_LINES: Record<Activity, readonly string[]> = {
  sleep: ['🤫 Suỵt…'],
  morning: ['Chào buổi sáng!', 'Đợi mình chút, chưa tỉnh hẳn 😪'],
  gym: ['Còn một hiệp nữa thôi!', 'Tập cùng không? 💪'],
  ride: ['📯 Bíp bíp!'],
  walk: ['Chào bạn! Đi bộ cho khoẻ', 'Mình đang vội chút nhé 👋'],
  work: ['Đang on-call, chào nhanh nhé 👋', 'Đợi pipeline xanh đã!', 'Bug này lạ lắm…'],
  lunch: ['Ăn trưa chưa? 🍜', 'Quán này ngon lắm!'],
  bento: ['Cơm nhà nấu đấy 🍱', 'Ăn trưa chưa?'],
  dinnerout: ['Ngồi xuống ăn cùng đi!', 'Tối nay khỏi rửa bát 😋'],
  cook: ['Sắp xong rồi, thơm chưa?', 'Nhà có gì ăn nấy 🍳'],
  homecode: ['Nốt dòng này rồi nghỉ', 'Side project, đừng hỏi bao giờ xong 😅'],
  read: ['Đang đoạn hay! 📖', 'Đọc nốt chương này đã'],
  movie: ['Đừng kể trước nội dung nhé 🎬', 'Xem cùng không?'],
  cafe: ['Cà phê không? ☕', 'Chỗ này ngồi thích thật'],
  relax: ['Hôm nay nghỉ mà 😌', 'Chào bạn! 👋'],
  roadtrip: ['📯 Bíp bíp!'],
  banhchung: ['Gói thử một cái không?', 'Buộc lạt phải chặt tay 🎍'],
  quemeal: ['Mời cả nhà ăn cơm!', 'Cơm mẹ nấu là nhất 🍚'],
  chuctet: ['Chúc mừng năm mới! 🧧', 'Năm mới an khang nhé!'],
  quetea: ['Vào làm chén trà! 🍵', 'Ở quê yên thật'],
  badminton: ['🏸 Vào làm séc không?', 'Đỡ được quả này không!'],
  lakewalk: ['Đi dạo cùng không? 🍦', 'Hồ Gươm đông vui ghê'],
  beer: ['Dzô! 🍻', 'Ngồi xuống làm cốc!'],
  giaothua: ['Sắp giao thừa rồi! 🎆', 'Chúc mừng năm mới!'],
};

export interface HeroState {
  activity: Activity;
  /** Đang ngồi trên xe (xuống xe nghỉ chân thì không tính). */
  driving: boolean;
  /** Terminal đang có sự cố. */
  incident: boolean;
}

export interface HeroReply {
  text: string;
  wave: boolean;
  horn: boolean;
}

/** Nhân vật đáp lại một cú bấm. Null: đang xử lý sự cố, không ngắt. */
export function heroReply(s: HeroState, n: number): HeroReply | null {
  if (s.incident) return null;
  if (s.driving) return { text: '📯 Bíp bíp!', wave: false, horn: true };
  if (s.activity === 'roadtrip') return { text: 'Nghỉ chân tí rồi đi tiếp 🥤', wave: true, horn: false };
  return { text: pick(HERO_LINES[s.activity], n), wave: s.activity !== 'sleep', horn: false };
}
