import { Vector3 } from 'three';
import type { Scene, Spot } from '../config/schedule';
import type { Term } from '../terminal/engine';

/** Cảnh trong nhà kiểu nhà búp bê: không thấy đường chân trời, phía sau là phông trời (mây trôi, sao, trăng). */
const STUDIO = new Set<Scene>(['room', 'office', 'cafe', 'gym', 'court']);
export const isStudio = (scene: Scene): boolean => STUDIO.has(scene);

export type QueMode = '' | 'wrap' | 'boil' | 'feast' | 'greet' | 'tea' | 'watch' | 'sleep';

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
    /** Ở quê đang làm gì: quyết định đạo cụ và chỗ ngồi của cả nhà. */
    que: '' as QueMode,
    /** Trận cầu lông đang diễn ra; cả bàn đang nâng cốc. */
    rally: false,
    toast: false,
    /** Radio trong phòng đang mở: lúc ngồi máy ở nhà hoặc đọc sách. */
    radio: false,
  },
  /** Quốc lộ về quê: quãng đường đã đi, tổng quãng đường, chỗ quán nước, chiều đi và đồ buộc sau xe. Null khi không ở trên quốc lộ. */
  road: null as null | { s: number; length: number; rest: number; toQue: boolean; load: 'bag' | 'tet' | 'gifts' },
  /** Điểm camera nhìn vào và vị trí camera mong muốn. */
  focus: new Vector3(0, 1, 0),
  camPos: new Vector3(7, 5, 8),
  /** Đặt true để camera nhảy thẳng tới vị trí mới (khi đổi cảnh). */
  camSnap: true,
  /** Người xem vừa kéo/xoay camera lúc nào (giây, theo đồng hồ three). */
  userActiveAt: -1e9,
  status: '',
  bubble: '',
  /** Hàng rong vừa đi ngang gần nhân vật: loại gì, và còn tính tới lúc nào (giây, theo `realNow`). */
  vendor: { kind: '', until: 0 } as { kind: string; until: number },
  /** Bong bóng đang là một giấc mơ (vẽ kiểu đám mây suy nghĩ). */
  dream: false,
  ride: null as null | {
    mode: 'bike' | 'walk';
    from: Spot;
    to: Spot;
    /** Quãng đường đã đi và tổng quãng đường (đơn vị bản đồ). */
    s: number;
    total: number;
    speed: number;
    stopped: boolean;
    /** Tốc độ hiển thị, đã đổi sang km/h cho giống thật. */
    kmh: number;
    reason: 'light' | 'jam' | 'rest' | '';
  },
};
