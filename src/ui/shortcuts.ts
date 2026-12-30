import { useEffect } from 'react';
import { toggleSound } from '../audio/sound';
import { simNow, useApp } from '../core/clock';
import { resolve, type WeekendMode } from '../core/schedule';
import { stage } from '../core/stage';
import { takePhoto } from './photo';

export type Action = 'prev' | 'next' | 'now' | 'map' | 'term' | 'sound' | 'hide' | 'help' | 'plan' | 'photo' | 'cinema' | 'stamps' | 'lapse' | 'radio' | 'year' | 'drive' | 'close' | { speed: number };

export interface KeyInput {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
}

export const SPEEDS = [1, 2, 5, 10];

const KEYS: Record<string, Action> = {
  arrowleft: 'prev',
  arrowright: 'next',
  n: 'now',
  m: 'map',
  t: 'term',
  s: 'sound',
  h: 'hide',
  l: 'plan',
  p: 'photo',
  c: 'cinema',
  b: 'stamps',
  d: 'lapse',
  r: 'radio',
  y: 'year',
  g: 'drive',
  '?': 'help',
  escape: 'close',
};

/** Danh sách hiện trong bảng trợ giúp. */
export const HELP: [keys: string, what: string][] = [
  ['← →', 'Hoạt động trước / sau'],
  ['1 – 4', `Tốc độ ${SPEEDS.map((s) => `${s}×`).join(', ')}`],
  ['N', 'Về bây giờ'],
  ['M', 'Bản đồ toàn cảnh'],
  ['G', 'Tự lái xe máy, chạy xe ôm (W A S D lái, Space bấm còi)'],
  ['T', 'Terminal'],
  ['L', 'Lịch hôm nay'],
  ['P', 'Chụp bưu thiếp'],
  ['C', 'Chế độ điện ảnh'],
  ['D', 'Tua cả ngày'],
  ['B', 'Sổ tem'],
  ['S', 'Âm thanh'],
  ['R', 'Radio lo-fi trong phòng'],
  ['Y', 'Tổng kết năm'],
  ['H', 'Ẩn / hiện giao diện'],
  ['?', 'Bảng này'],
];

/** Phím → hành động. Có Ctrl / Cmd / Alt thì nhường cho trình duyệt. */
export function actionFor(e: KeyInput): Action | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return null;
  if (/^[1-9]$/.test(e.key)) {
    const speed = SPEEDS[Number(e.key) - 1];
    return speed ? { speed } : null;
  }
  return KEYS[e.key.toLowerCase()] ?? null;
}

/** Lúc bắt đầu của hoạt động liền trước / liền sau. Giấc ngủ bị cắt ở nửa đêm vẫn tính là một. */
export function neighbourStart(ms: number, weekend: WeekendMode, dir: 1 | -1): number {
  const here = resolve(ms, weekend);
  const same = (at: number) => {
    const { seg } = resolve(at, weekend);
    return seg.activity === here.seg.activity && seg.scene === here.seg.scene && seg.from === here.seg.from;
  };
  if (dir > 0) {
    let at = ms + here.remaining * 1000;
    for (let i = 0; i < 3 && same(at + 1000); i++) at += resolve(at + 1000, weekend).remaining * 1000 + 1000;
    return at + 1000;
  }
  let start = ms - here.elapsed * 1000;
  for (let i = 0; i < 3 && same(start - 1000); i++) start -= 1000 + resolve(start - 1000, weekend).elapsed * 1000;
  return start - 1000 - resolve(start - 1000, weekend).elapsed * 1000 + 1000;
}

export function run(a: Action): void {
  const app = useApp.getState();
  if (typeof a === 'object') app.setSpeed(a.speed);
  else if (a === 'prev' || a === 'next') app.jumpTo(neighbourStart(simNow(), app.weekend, a === 'next' ? 1 : -1));
  else if (a === 'now') app.goLive();
  else if (a === 'map') app.setOverview(!app.overview);
  else if (a === 'term') app.setTermOpen(!app.termOpen && stage.term !== null);
  else if (a === 'sound') toggleSound();
  else if (a === 'hide') app.setHudHidden(!app.hudHidden);
  else if (a === 'help') app.setHelpOpen(!app.helpOpen);
  else if (a === 'plan') app.setPlanOpen(!app.planOpen);
  else if (a === 'photo') void takePhoto();
  else if (a === 'cinema') app.setCinema(!app.cinema);
  else if (a === 'stamps') app.setStampsOpen(!app.stampsOpen);
  else if (a === 'lapse') (app.lapse ? app.stopLapse : app.startLapse)();
  else if (a === 'radio') app.setRadio(!app.radio);
  else if (a === 'year') app.setYearOpen(!app.yearOpen);
  else if (a === 'drive') app.setDrive(!app.drive);
  else {
    // Esc đóng lần lượt từ lớp trên cùng xuống.
    if (app.photo) app.setPhoto(null);
    else if (app.helpOpen) app.setHelpOpen(false);
    else if (app.yearOpen) app.setYearOpen(false);
    else if (app.stampsOpen) app.setStampsOpen(false);
    else if (app.planOpen) app.setPlanOpen(false);
    else if (app.drive) app.setDrive(false);
    else app.setCinema(false);
  }
}

/** Lúc cửa sổ Terminal đang mở chỉ nhận vài phím, để cảnh phía sau không nhảy lung tung. */
const WITH_TERM = new Set<Action>(['term', 'sound', 'radio']);
/** Lúc tự lái, các phím chữ và mũi tên là tay lái (xem `ui/Drive.tsx`); chỉ còn vài phím không trùng. */
const WITH_DRIVE = new Set<Action>(['drive', 'map', 'photo', 'hide', 'help', 'close']);

export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target;
      if (e.defaultPrevented || (el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)))) return;
      const action = actionFor(e);
      if (!action || (e.repeat && action !== 'prev' && action !== 'next')) return;
      if (useApp.getState().termOpen && !WITH_TERM.has(action)) return;
      if (useApp.getState().drive && !WITH_DRIVE.has(action)) return;
      if (action !== 'close') e.preventDefault();
      run(action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
