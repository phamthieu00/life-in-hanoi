import { create } from 'zustand';
import { WEEKEND_MODES, type WeekendMode } from './schedule';
import { parseHanoi } from './time';

interface AppState {
  /** Mốc thời gian thật và thời gian mô phỏng tương ứng; giờ mô phỏng = anchorSim + (thật - anchorReal) × speed. */
  anchorReal: number;
  anchorSim: number;
  speed: number;
  weekend: WeekendMode;
  overview: boolean;
  termOpen: boolean;
  /** Người xem đã bật âm thanh (nhớ qua các lần mở trang). */
  sound: boolean;
  hudHidden: boolean;
  helpOpen: boolean;
  /** Bảng lịch trong ngày đang mở. */
  planOpen: boolean;
  /** Chế độ điện ảnh: ẩn giao diện, máy quay lượn chậm quanh cảnh. */
  cinema: boolean;
  /** Bưu thiếp vừa chụp (địa chỉ blob của ảnh và tên file gợi ý), null khi không mở. */
  photo: { url: string; name: string } | null;
  setSpeed: (speed: number) => void;
  jumpTo: (ms: number) => void;
  goLive: () => void;
  setWeekend: (mode: WeekendMode) => void;
  setOverview: (on: boolean) => void;
  setTermOpen: (on: boolean) => void;
  setSound: (on: boolean) => void;
  setHudHidden: (on: boolean) => void;
  setHelpOpen: (on: boolean) => void;
  setPlanOpen: (on: boolean) => void;
  setCinema: (on: boolean) => void;
  setPhoto: (photo: { url: string; name: string } | null) => void;
}

function savedSound(): boolean {
  try {
    return window.localStorage.getItem('sound') === '1';
  } catch {
    return false;
  }
}

function initial(): Pick<AppState, 'anchorReal' | 'anchorSim' | 'speed' | 'weekend'> {
  const now = Date.now();
  let anchorSim = now;
  let speed = 1;
  let weekend: WeekendMode = 'auto';
  if (typeof window !== 'undefined') {
    const q = new URLSearchParams(window.location.search);
    const t = q.get('t');
    if (t) anchorSim = parseHanoi(t, now) ?? now;
    const sp = Number(q.get('speed'));
    if (Number.isFinite(sp) && sp > 0) speed = Math.min(sp, 3600);
    const w = q.get('weekend') ?? window.localStorage.getItem('weekend');
    weekend = WEEKEND_MODES.find((mode) => mode === w) ?? 'auto';
  }
  return { anchorReal: now, anchorSim, speed, weekend };
}

export const useApp = create<AppState>((set, get) => ({
  ...initial(),
  overview: false,
  termOpen: false,
  sound: savedSound(),
  hudHidden: false,
  helpOpen: false,
  planOpen: false,
  cinema: false,
  photo: null,
  setSpeed: (speed) => set({ anchorSim: simNow(), anchorReal: Date.now(), speed }),
  jumpTo: (ms) => set({ anchorSim: ms, anchorReal: Date.now(), speed: get().speed }),
  goLive: () => {
    const now = Date.now();
    set({ anchorSim: now, anchorReal: now, speed: 1 });
  },
  setWeekend: (weekend) => {
    try {
      window.localStorage.setItem('weekend', weekend);
    } catch {
      // Không lưu được thì thôi, lựa chọn vẫn có hiệu lực trong phiên này.
    }
    set({ weekend });
  },
  setOverview: (overview) => set(overview ? { overview, cinema: false } : { overview }),
  setTermOpen: (termOpen) => set({ termOpen }),
  setSound: (sound) => {
    try {
      window.localStorage.setItem('sound', sound ? '1' : '0');
    } catch {
      // Không lưu được thì thôi, lựa chọn vẫn có hiệu lực trong phiên này.
    }
    set({ sound });
  },
  setHudHidden: (hudHidden) => set({ hudHidden }),
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  setPlanOpen: (planOpen) => set({ planOpen }),
  // Điện ảnh là góc máy của cảnh chính, nên rời bản đồ toàn cảnh khi bật.
  setCinema: (cinema) => set(cinema ? { cinema, overview: false, planOpen: false } : { cinema }),
  setPhoto: (photo) => {
    const old = get().photo;
    if (old && old.url !== photo?.url) URL.revokeObjectURL(old.url);
    set({ photo });
  },
}));

/** Thời điểm mô phỏng hiện tại (ms epoch). */
export function simNow(): number {
  const s = useApp.getState();
  return s.anchorSim + (Date.now() - s.anchorReal) * s.speed;
}

/** Đang chạy đúng giờ thật (không du hành thời gian). */
export function isLive(): boolean {
  return useApp.getState().speed === 1 && Math.abs(simNow() - Date.now()) < 2000;
}
