import { hash2 } from './rng';

/**
 * Mười hai mùa hoa của Hà Nội: mỗi tháng một phần cây ven đường đổi màu theo loài đang nở hoặc đang thay lá.
 * Những cây còn lại giữ màu xanh sẵn có.
 */
export interface Bloom {
  /** Dòng mô tả hiện trong bảng lịch. */
  name: string;
  emoji: string;
  /** Màu tán của những cây đang nở. */
  colors: readonly string[];
  /** Phần cây đổi màu, 0 – 1. */
  share: number;
}

export const BLOOMS: Readonly<Record<number, Bloom>> = {
  1: { name: 'Mùa bàng lá đỏ', emoji: '🍂', colors: ['#d9583b', '#e8843c', '#c9453a'], share: 0.24 },
  2: { name: 'Mùa hoa đào', emoji: '🌸', colors: ['#f6a5c0', '#f48fb1', '#ffc2d6'], share: 0.22 },
  3: { name: 'Mùa hoa sưa, hoa ban', emoji: '🌼', colors: ['#f7f4e8', '#fdfbf3', '#d9a8e6'], share: 0.26 },
  4: { name: 'Mùa cây thay lá', emoji: '🍃', colors: ['#e9c046', '#f0a93b', '#b7d968'], share: 0.24 },
  5: { name: 'Mùa phượng đỏ, bằng lăng tím', emoji: '🌺', colors: ['#ef3b36', '#f25a3c', '#b57edc', '#a06bd0'], share: 0.3 },
  6: { name: 'Mùa phượng đỏ, bằng lăng tím', emoji: '🌺', colors: ['#ef3b36', '#f25a3c', '#b57edc', '#a06bd0'], share: 0.3 },
  7: { name: 'Mùa muồng hoàng yến', emoji: '🌻', colors: ['#ffd23f', '#ffc21a', '#b57edc'], share: 0.18 },
  8: { name: 'Mùa sấu chín', emoji: '🌳', colors: ['#2f8f4e', '#3c9a48'], share: 0.2 },
  9: { name: 'Mùa cốm, lá chớm vàng', emoji: '🌾', colors: ['#c9c552', '#d8c95e'], share: 0.14 },
  10: { name: 'Mùa hoa sữa', emoji: '🤍', colors: ['#f1f3dc', '#e6ecc8', '#f8f8ea'], share: 0.26 },
  11: { name: 'Mùa lá vàng', emoji: '🍁', colors: ['#e8b33f', '#d98e32', '#f0c95a'], share: 0.3 },
  12: { name: 'Mùa bàng lá đỏ', emoji: '🍂', colors: ['#d9583b', '#e8843c', '#c9453a'], share: 0.26 },
};

export const bloomOf = (month: number): Bloom => BLOOMS[month] ?? BLOOMS[1];

/** Màu tán của cây thứ `index` trong tháng đó; `green` là màu xanh sẵn có của cây. */
export function crownColor(index: number, month: number, green: string): string {
  const bloom = bloomOf(month);
  // Cây nào nở thì cố định theo tháng, để cả tháng cảnh phố không nhảy màu.
  if (hash2(index, 900 + month) >= bloom.share) return green;
  return bloom.colors[Math.floor(hash2(index, 950 + month) * bloom.colors.length)];
}
