import { create } from 'zustand';
import { WEEKEND_MODES, planDay, type WeekendMode } from './schedule';
import { parseAlbum } from './stamps';
import { DAY_S, hanoi, parseHanoi, startOfHanoiDay } from './time';

/** Tua cả ngày: một giây thật bằng tám phút mô phỏng, từ lúc thức dậy tới lúc đi ngủ mất chừng hai phút. */
export const LAPSE_SPEED = 480;
/** Bắt đầu trước lúc thức dậy và dừng sau lúc đi ngủ chừng này giây. */
const LAPSE_PAD = 8 * 60;

export interface Lapse {
  /** Khoảng thời gian mô phỏng sẽ tua qua (ms epoch). */
  start: number;
  end: number;
  /** Chỗ quay về khi tua xong: giờ mô phỏng, tốc độ, và có đang chạy giờ thật không. */
  back: number;
  backSpeed: number;
  live: boolean;
}

export type PlanTab = 'plan' | 'inbox' | 'stats';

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
  /** Cho chiếc radio trong phòng phát nhạc (chỉ nghe được khi đã bật âm thanh). */
  radio: boolean;
  hudHidden: boolean;
  helpOpen: boolean;
  /** Bảng lịch trong ngày đang mở. */
  planOpen: boolean;
  /** Chế độ điện ảnh: ẩn giao diện, máy quay lượn chậm quanh cảnh. */
  cinema: boolean;
  /** Bưu thiếp vừa chụp (địa chỉ blob của ảnh và tên file gợi ý), null khi không mở. */
  photo: { url: string; name: string } | null;
  /** Bảng lịch đang ở thẻ nào: lịch trong ngày hoặc hộp tin nhắn. */
  planTab: PlanTab;
  /** Sổ tem: mã tem → lúc nhận (ms epoch, giờ thật). Nhớ qua các lần mở trang. */
  stamps: Record<string, number>;
  stampsOpen: boolean;
  /** Bảng tổng kết năm đang mở. */
  yearOpen: boolean;
  /** Đang tua cả ngày (null nếu không). */
  lapse: Lapse | null;
  /** Trình duyệt vừa cho biết trang cài được như một ứng dụng (xem `src/pwa.ts`). */
  installable: boolean;
  /** Tự lái: người xem cầm lái xe máy dạo quanh thành phố, lịch trong ngày tạm gác lại. */
  drive: boolean;
  /** Hộ chiếu Hà Nội: mã điểm → lúc ghé (ms epoch, giờ thật). Nhớ qua các lần mở trang. */
  checkins: Record<string, number>;
  setSpeed: (speed: number) => void;
  jumpTo: (ms: number) => void;
  goLive: () => void;
  setWeekend: (mode: WeekendMode) => void;
  setOverview: (on: boolean) => void;
  setTermOpen: (on: boolean) => void;
  setSound: (on: boolean) => void;
  setRadio: (on: boolean) => void;
  setHudHidden: (on: boolean) => void;
  setHelpOpen: (on: boolean) => void;
  setPlanOpen: (on: boolean) => void;
  setCinema: (on: boolean) => void;
  setPhoto: (photo: { url: string; name: string } | null) => void;
  setPlanTab: (tab: PlanTab) => void;
  /** Nhận một con tem. Trả về false nếu đã có từ trước. */
  award: (id: string) => boolean;
  setStampsOpen: (on: boolean) => void;
  setYearOpen: (on: boolean) => void;
  startLapse: () => void;
  stopLapse: () => void;
  setDrive: (on: boolean) => void;
  /** Ghé một điểm trong hộ chiếu. Trả về false nếu đã ghé từ trước. */
  checkIn: (id: string) => boolean;
}

function savedSound(): boolean {
  try {
    return window.localStorage.getItem('sound') === '1';
  } catch {
    return false;
  }
}

function savedRadio(): boolean {
  try {
    return window.localStorage.getItem('radio') !== '0';
  } catch {
    return true;
  }
}

function savedStamps(): Record<string, number> {
  try {
    return parseAlbum(window.localStorage.getItem('stamps'));
  } catch {
    return {};
  }
}

function savedCheckins(): Record<string, number> {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem('checkins') ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] > 0));
  } catch {
    return {};
  }
}

/** Mở trang với `?drive=1` thì vào thẳng chế độ tự lái. */
function startDriving(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('drive') === '1';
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
  radio: savedRadio(),
  hudHidden: false,
  helpOpen: false,
  planOpen: false,
  cinema: false,
  photo: null,
  planTab: 'plan',
  stamps: savedStamps(),
  stampsOpen: false,
  yearOpen: false,
  lapse: null,
  installable: false,
  drive: startDriving(),
  checkins: savedCheckins(),
  // Người xem tự đổi tốc độ hoặc nhảy giờ giữa lúc tua cả ngày: coi như đã cầm lái, không quay về chỗ cũ nữa.
  setSpeed: (speed) => set({ anchorSim: simNow(), anchorReal: Date.now(), speed, lapse: null }),
  jumpTo: (ms) => set({ anchorSim: ms, anchorReal: Date.now(), speed: get().lapse ? 1 : get().speed, lapse: null }),
  goLive: () => {
    const now = Date.now();
    set({ anchorSim: now, anchorReal: now, speed: 1, lapse: null });
  },
  setWeekend: (weekend) => {
    try {
      window.localStorage.setItem('weekend', weekend);
    } catch {
      // Không lưu được thì thôi, lựa chọn vẫn có hiệu lực trong phiên này.
    }
    set({ weekend });
  },
  setOverview: (overview) => set(overview ? { overview, cinema: false, drive: false } : { overview }),
  setTermOpen: (termOpen) => set({ termOpen }),
  setSound: (sound) => {
    try {
      window.localStorage.setItem('sound', sound ? '1' : '0');
    } catch {
      // Không lưu được thì thôi, lựa chọn vẫn có hiệu lực trong phiên này.
    }
    set({ sound });
  },
  setRadio: (radio) => {
    try {
      window.localStorage.setItem('radio', radio ? '1' : '0');
    } catch {
      // Không lưu được thì thôi, lựa chọn vẫn có hiệu lực trong phiên này.
    }
    set({ radio });
  },
  setHudHidden: (hudHidden) => set({ hudHidden }),
  setHelpOpen: (helpOpen) => set({ helpOpen }),
  setPlanOpen: (planOpen) => set(planOpen ? { planOpen, stampsOpen: false, yearOpen: false } : { planOpen }),
  // Điện ảnh là góc máy của cảnh chính, nên rời bản đồ toàn cảnh khi bật. Rời điện ảnh giữa lúc tua cả ngày thì dừng tua.
  setCinema: (cinema) => {
    if (cinema) set({ cinema, overview: false, planOpen: false, stampsOpen: false, yearOpen: false, drive: false });
    else if (get().lapse) get().stopLapse();
    else set({ cinema });
  },
  setPhoto: (photo) => {
    const old = get().photo;
    if (old && old.url !== photo?.url) URL.revokeObjectURL(old.url);
    set({ photo });
  },
  setPlanTab: (planTab) => set({ planTab }),
  award: (id) => {
    if (get().stamps[id]) return false;
    const stamps = { ...get().stamps, [id]: Date.now() };
    try {
      window.localStorage.setItem('stamps', JSON.stringify(stamps));
    } catch {
      // Không lưu được thì tem vẫn có trong phiên này.
    }
    set({ stamps });
    return true;
  },
  setStampsOpen: (stampsOpen) => set(stampsOpen ? { stampsOpen, planOpen: false, yearOpen: false } : { stampsOpen }),
  setYearOpen: (yearOpen) => set(yearOpen ? { yearOpen, planOpen: false, stampsOpen: false } : { yearOpen }),
  startLapse: () => {
    const s = get();
    if (s.lapse) return;
    const now = simNow();
    const day0 = startOfHanoiDay(now);
    const plan = planDay(hanoi(now).dayIndex, s.weekend);
    const awake = plan.find((p) => p.activity !== 'sleep');
    const bed = plan[plan.length - 1];
    const from = Math.max(0, (awake?.start ?? 0) - LAPSE_PAD);
    const to = Math.min(DAY_S - 1, bed.activity === 'sleep' ? bed.start + LAPSE_PAD : DAY_S - 1);
    const lapse: Lapse = { start: day0 + from * 1000, end: day0 + to * 1000, back: now, backSpeed: s.speed, live: isLive() };
    set({ lapse, anchorSim: lapse.start, anchorReal: Date.now(), speed: LAPSE_SPEED, cinema: true, overview: false, planOpen: false, stampsOpen: false, yearOpen: false, drive: false });
  },
  stopLapse: () => {
    const { lapse } = get();
    if (!lapse) return;
    const now = Date.now();
    set({ lapse: null, cinema: false, anchorSim: lapse.live ? now : lapse.back, anchorReal: now, speed: lapse.live ? 1 : lapse.backSpeed });
  },
  // Cầm lái thì mọi bảng và góc máy khác nhường chỗ; đang tua cả ngày thì dừng tua.
  setDrive: (drive) => {
    if (!drive) return set({ drive });
    if (get().lapse) get().stopLapse();
    // Lái xe theo giờ thật: đang tua nhanh thì về lại tốc độ thường, kẻo mặt trời chạy vèo vèo trên đầu.
    if (get().speed > 1) set({ anchorSim: simNow(), anchorReal: Date.now(), speed: 1 });
    set({ drive, overview: false, cinema: false, planOpen: false, stampsOpen: false, yearOpen: false, termOpen: false, helpOpen: false });
  },
  checkIn: (id) => {
    if (get().checkins[id]) return false;
    const checkins = { ...get().checkins, [id]: Date.now() };
    try {
      window.localStorage.setItem('checkins', JSON.stringify(checkins));
    } catch {
      // Không lưu được thì điểm vẫn tính trong phiên này.
    }
    set({ checkins });
    return true;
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
