import { ME } from '../config/me';
import type { Scene, Spot } from '../config/schedule';
import { PLACES } from '../world/roadGraph';

const placeName = (key: string) => PLACES[key]?.name ?? key;

const SPOT_LABEL: Record<Spot, () => string> = {
  home: () => `Phòng trọ · ${placeName(ME.home)}`,
  office: () => `Văn phòng · ${placeName(ME.office)}`,
  cafe: () => `Quán cà phê · ${placeName(ME.cafe)}`,
  gym: () => `Phòng gym · ${placeName(ME.gym)}`,
  que: () => `Ở quê · ${ME.que}`,
  court: () => `Nhà thi đấu · ${placeName(ME.court)}`,
  lake: () => 'Phố đi bộ · Hồ Gươm',
  beer: () => `Quán bia · ${placeName(ME.beer)}`,
};

/** Tên nơi diễn ra một cảnh, dùng trên thẻ trạng thái, bảng lịch, bưu thiếp. */
export function whereLabel(scene: Scene): string {
  if (scene === 'room') return SPOT_LABEL.home();
  if (scene === 'office') return SPOT_LABEL.office();
  if (scene === 'cafe') return SPOT_LABEL.cafe();
  if (scene === 'gym') return SPOT_LABEL.gym();
  if (scene === 'que' || scene === 'court' || scene === 'lake' || scene === 'beer') return SPOT_LABEL[scene]();
  if (scene === 'road') return `Quốc lộ 1A · Hà Nội – ${ME.que}`;
  if (scene === 'lunch') return `Quán ăn vỉa hè · ${placeName(ME.office)}`;
  return 'Trên đường phố Hà Nội';
}
