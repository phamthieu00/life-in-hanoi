import { create } from 'zustand';
import type { WeekendMode } from './schedule';
import { parseHanoi } from './time';

interface AppState {
  /** Mốc thời gian thật và thời gian mô phỏng tương ứng; giờ mô phỏng = anchorSim + (thật - anchorReal) × speed. */
  anchorReal: number;
  anchorSim: number;
  speed: number;
  weekend: WeekendMode;
  overview: boolean;
  termOpen: boolean;
  setSpeed: (speed: number) => void;
  jumpTo: (ms: number) => void;
  goLive: () => void;
  setWeekend: (mode: WeekendMode) => void;
  setOverview: (on: boolean) => void;
  setTermOpen: (on: boolean) => void;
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
    if (w === 'home' || w === 'cafe') weekend = w;
  }
  return { anchorReal: now, anchorSim, speed, weekend };
}

export const useApp = create<AppState>((set, get) => ({
  ...initial(),
  overview: false,
  termOpen: false,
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
