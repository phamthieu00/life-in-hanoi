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
  setSpeed: (speed: number) => void;
  jumpTo: (ms: number) => void;
  goLive: () => void;
  setWeekend: (mode: WeekendMode) => void;
  setOverview: (on: boolean) => void;
  setTermOpen: (on: boolean) => void;
  setSound: (on: boolean) => void;
  setHudHidden: (on: boolean) => void;
  setHelpOpen: (on: boolean) => void;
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
  setOverview: (overview) => set({ overview }),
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
