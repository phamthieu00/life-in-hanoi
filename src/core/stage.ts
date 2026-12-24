import { Vector3 } from 'three';
import type { Scene, Spot } from '../config/schedule';
import type { Term } from '../terminal/engine';

/**
 * Trạng thái sân khấu dùng chung giữa Director, camera, các cảnh và giao diện.
 * Là đối tượng thường (không phải React state) vì thay đổi mỗi khung hình.
 */
export const stage = {
  /** Cảnh đang hiển thị. */
  scene: 'room' as Scene,
  /** Terminal mà nhân vật đang dùng (null nếu không ngồi máy). */
  term: null as Term | null,
  heroPos: new Vector3(),
  /** Hướng nhìn của nhân vật và tên chỗ đang đứng/ngồi (để ghế xoay theo). */
  heroYaw: 0,
  heroSpot: '',
  /** Cờ cho đạo cụ trong cảnh. */
  flags: {
    asleep: false,
    petting: false,
    cooking: false,
    eating: false,
    lounging: false,
    tea: false,
    noodles: false,
    packing: false,
    bento: false,
    friend: false,
  },
  /** Điểm camera nhìn vào và vị trí camera mong muốn. */
  focus: new Vector3(0, 1, 0),
  camPos: new Vector3(7, 5, 8),
  /** Đặt true để camera nhảy thẳng tới vị trí mới (khi đổi cảnh). */
  camSnap: true,
  /** Người xem vừa kéo/xoay camera lúc nào (giây, theo đồng hồ three). */
  userActiveAt: -1e9,
  status: '',
  bubble: '',
  ride: null as null | {
    mode: 'bike' | 'walk';
    from: Spot;
    to: Spot;
    /** Quãng đường đã đi và tổng quãng đường (đơn vị bản đồ). */
    s: number;
    total: number;
    speed: number;
    stopped: boolean;
    reason: 'light' | 'jam' | '';
  },
};
