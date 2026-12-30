import { sunTimes } from './env';

/** Lời chào theo giờ Hà Nội, hiện trên màn hình mở đầu. */
export function greeting(hour: number): { emoji: string; text: string } {
  if (hour < 5) return { emoji: '🌙', text: 'Khuya rồi, Hà Nội đang ngủ' };
  if (hour < 10.5) return { emoji: '☀️', text: 'Chào buổi sáng' };
  if (hour < 13.5) return { emoji: '🍜', text: 'Buổi trưa ở Hà Nội' };
  if (hour < 17.5) return { emoji: '🌤️', text: 'Buổi chiều ở Hà Nội' };
  if (hour < 22) return { emoji: '🌆', text: 'Buổi tối ở Hà Nội' };
  return { emoji: '🌙', text: 'Đêm Hà Nội' };
}

const NIGHT = '#1d2150';
const DAWN = '#ff9e6d';
const DAY = '#74c6ff';
const DUSK = '#ff8a5c';
/** Bình minh và hoàng hôn kéo dài chừng này (giờ) về mỗi phía. */
const TWILIGHT = 0.9;

const pct = (hour: number) => `${Math.min(100, Math.max(0, (hour / 24) * 100)).toFixed(2)}%`;

/** Dải màu trời suốt 24 giờ của ngày thứ `doy` trong năm, viết thành `linear-gradient` cho thanh thời gian. */
export function skyStrip(doy: number): string {
  const { rise, set } = sunTimes(doy);
  const stops = [
    `${NIGHT} 0%`,
    `${NIGHT} ${pct(rise - TWILIGHT)}`,
    `${DAWN} ${pct(rise)}`,
    `${DAY} ${pct(rise + TWILIGHT)}`,
    `${DAY} ${pct(set - TWILIGHT)}`,
    `${DUSK} ${pct(set)}`,
    `${NIGHT} ${pct(set + TWILIGHT)}`,
    `${NIGHT} 100%`,
  ];
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}
