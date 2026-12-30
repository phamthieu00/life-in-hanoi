import { smoothstep } from './rng';
import type { Season } from './season';

/**
 * Hàng rong trên phố: xe đạp chở hoa, xe đẩy bánh mì và gánh hàng.
 * Phần này chỉ là luật thuần (giờ nào ra phố, mùa nào bán gì); hình vẽ nằm ở `src/world/Vendors.tsx`.
 */
export const VENDOR_KINDS = ['flowers', 'banhmi', 'ganh'] as const;
export type VendorKind = (typeof VENDOR_KINDS)[number];

/** 1 trong khoảng [from, to], dốc dần nửa tiếng ở hai đầu. */
const span = (hour: number, from: number, to: number) => smoothstep(from - 0.5, from, hour) * (1 - smoothstep(to, to + 0.5, hour));

/**
 * Bao nhiêu phần hàng rong đang ở ngoài phố (0 – 1).
 * Bánh mì đông nhất lúc sáng sớm và chiều tối, xe hoa đi suốt ngày, gánh hàng tránh nắng trưa. Mưa to thì ai cũng trú.
 */
export function vendorShare(kind: VendorKind, hour: number, rain = 0): number {
  const dry = 1 - smoothstep(0.2, 0.6, rain);
  if (kind === 'banhmi') return Math.max(span(hour, 5.5, 9.5), 0.35 * span(hour, 9.5, 15.5), span(hour, 15.5, 20.5)) * dry;
  if (kind === 'flowers') return span(hour, 6, 18) * dry;
  return span(hour, 6.5, 19) * (1 - 0.6 * span(hour, 11.5, 13.5)) * dry;
}

export interface Goods {
  /** Tên hàng, viết thường để ghép vào câu rao. */
  name: string;
  /** Màu của hàng trên xe hoặc trong thúng, pha lẫn vào nhau. */
  colors: readonly string[];
}

/** Hoa trên xe đạp theo tháng: mười hai mùa hoa của Hà Nội. */
const FLOWERS: readonly Goods[] = [
  { name: 'đào Nhật Tân', colors: ['#ff8fb1', '#ffc2d4', '#ff6f91'] },
  { name: 'đào muộn và violet', colors: ['#ff8fb1', '#b39ddb', '#ffc2d4'] },
  { name: 'hoa bưởi', colors: ['#ffffff', '#f6f3e4', '#cfe8b0'] },
  { name: 'loa kèn', colors: ['#ffffff', '#f4f7e8', '#a8d08d'] },
  { name: 'hoa hồng', colors: ['#e63946', '#ff8fab', '#ffd166'] },
  { name: 'sen', colors: ['#ff9ec4', '#ffd6e6', '#7fb069'] },
  { name: 'sen', colors: ['#ff9ec4', '#ffd6e6', '#7fb069'] },
  { name: 'hướng dương', colors: ['#ffc300', '#ffd60a', '#b5651d'] },
  { name: 'cúc vàng', colors: ['#ffd23f', '#ffb703', '#fff3b0'] },
  { name: 'thạch thảo', colors: ['#b39ddb', '#9575cd', '#e1d5f5'] },
  { name: 'cúc họa mi', colors: ['#ffffff', '#fff7cc', '#ffe066'] },
  { name: 'tuyết mai', colors: ['#ffffff', '#f2f2f2', '#f7d6e0'] },
];

/** Dịp Tết thì xe nào cũng chở đào với quất. */
const TET_FLOWERS: Goods = { name: 'đào và quất', colors: ['#ff8fb1', '#ffc2d4', '#ff9f1c'] };

export const flowersOf = (month: number, season: Season | null = null): Goods => (season === 'tet' ? TET_FLOWERS : FLOWERS[(((month - 1) % 12) + 12) % 12]);

/** Hàng trong thúng theo tháng: quả nào mùa nấy. */
const BASKETS: readonly Goods[] = [
  { name: 'cam Canh', colors: ['#ff9f1c', '#ffbf69'] },
  { name: 'táo ta', colors: ['#a7c957', '#d4e09b'] },
  { name: 'roi', colors: ['#f7c6c7', '#f4978e'] },
  { name: 'dâu tằm', colors: ['#7b2d4f', '#b23a63'] },
  { name: 'mận hậu', colors: ['#9d2f4f', '#c9556f'] },
  { name: 'vải thiều', colors: ['#d7263d', '#f46036'] },
  { name: 'nhãn lồng', colors: ['#c9a66b', '#b08d57'] },
  { name: 'na', colors: ['#8fb26b', '#a9c77e'] },
  { name: 'cốm làng Vòng', colors: ['#b5d99c', '#8fbf6f'] },
  { name: 'hồng', colors: ['#f3722c', '#f8961e'] },
  { name: 'bưởi Diễn', colors: ['#f2d16b', '#e9c46a'] },
  { name: 'cam Canh', colors: ['#ff9f1c', '#ffbf69'] },
];

export const basketOf = (month: number): Goods => BASKETS[(((month - 1) % 12) + 12) % 12];

const up = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Câu rao khi người xem bấm vào một hàng rong. */
export function criesOf(kind: VendorKind, month: number, season: Season | null = null): string[] {
  if (kind === 'banhmi') return ['Bánh mì nóng giòn đây!', '🥖 Pa-tê, trứng, chả đủ cả', 'Mười lăm nghìn một cái nhé'];
  if (kind === 'flowers') {
    const f = flowersOf(month, season);
    return [`💐 ${up(f.name)} đây`, 'Hoa mới cắt sáng nay đấy', 'Lấy một bó về cắm cho tươi nhà'];
  }
  const b = basketOf(month);
  return [`Ai mua ${b.name} không?`, `🧺 ${up(b.name)} đầu mùa đây`, 'Mua mở hàng cho cô đi cháu'];
}
