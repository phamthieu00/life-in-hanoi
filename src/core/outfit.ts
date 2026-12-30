import { MASK_AQI } from './air';

/**
 * Mặc gì theo thời tiết: trời rét thì áo phao quàng khăn, se lạnh thì áo khoác mỏng,
 * nắng gắt mà phải đi xe thì áo chống nắng kín mít, bụi mịn nhiều thì đeo khẩu trang.
 */
export type Jacket = 'none' | 'light' | 'puffer' | 'sun';

export interface Outfit {
  jacket: Jacket;
  scarf: boolean;
  mask: boolean;
}

export interface OutfitInput {
  /** Nhiệt độ ngoài trời, null nếu chưa biết. */
  temp: number | null;
  /** Đang ở ngoài trời (đi đường, quán vỉa hè, bờ hồ, sân nhà ở quê). */
  outdoors: boolean;
  /** Đang đi lại ngoài phố (đi xe, đi bộ, dạo hồ): lúc ngồi ăn uống thì bỏ khẩu trang ra. */
  street: boolean;
  /** Đang ngồi trên xe máy. */
  riding: boolean;
  /** Độ gắt của nắng nóng, 0 – 1 (xem `env.heat`). */
  heat: number;
  aqi: number;
  /** Đang vận động hoặc đang nằm: không khoác thêm gì. */
  bare: boolean;
}

/** Từ bấy nhiêu độ trở xuống là rét: áo phao, ra đường thêm khăn. */
export const COLD_TEMP = 15;
/** Se lạnh: ra đường khoác áo mỏng. */
export const COOL_TEMP = 21;
/** Đi xe thì gió tạt, nên khoác áo sớm hơn vài độ. */
const WIND_CHILL = 2;

export const NO_OUTFIT: Outfit = { jacket: 'none', scarf: false, mask: false };

export function outfitFor(i: OutfitInput): Outfit {
  if (i.bare) return NO_OUTFIT;
  const temp = i.temp ?? 25;
  const felt = i.riding ? temp - WIND_CHILL : temp;
  let jacket: Jacket = 'none';
  // Nhà ở Hà Nội không có sưởi: trời rét thì trong phòng cũng mặc áo khoác.
  if (felt <= COLD_TEMP) jacket = i.outdoors ? 'puffer' : 'light';
  else if (felt <= COOL_TEMP && i.outdoors) jacket = 'light';
  else if (i.riding && i.heat > 0.25) jacket = 'sun';
  return {
    jacket,
    scarf: jacket === 'puffer',
    mask: i.street && (i.aqi >= MASK_AQI || jacket === 'sun'),
  };
}

/** Màu từng loại áo khoác. */
export const JACKET_COLORS: Record<Exclude<Jacket, 'none'>, string> = {
  light: '#2a9d8f',
  puffer: '#46598f',
  sun: '#cfd8e3',
};
