import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/engine';
import { simNow, useApp } from '../core/clock';
import { env } from '../core/env';
import { solarToLunar, type LunarDate } from '../core/holidays';
import { moonPhase } from '../core/moon';
import { resolve } from '../core/schedule';
import { activeSeason } from '../core/season';
import { realNow } from '../core/reactions';
import { isStudio, stage } from '../core/stage';
import { STAMPS, advance, matching, type Moment, type Stamp } from '../core/stamps';
import { terms } from '../terminal/engine';

/** Nhịp kiểm tra khoảnh khắc. Cùng với `HOLD_TICKS` thì phải bắt gặp chừng hai giây mới được tem. */
const WATCH_MS = 500;
const TOAST_MS = 4200;
/** Nhiều tem tới dồn dập (lúc tua cả ngày) thì mỗi tem hiện ngắn hơn. */
const TOAST_BUSY_MS = 2000;

let lunarDay = NaN;
let lunarNow: LunarDate = { day: 0, month: 0, year: 0, leap: false };

function momentNow(): Moment {
  const app = useApp.getState();
  const ms = simNow();
  const r = resolve(ms, app.weekend);
  if (r.time.dayIndex !== lunarDay) {
    lunarDay = r.time.dayIndex;
    lunarNow = solarToLunar(lunarDay);
  }
  return {
    activity: r.seg.activity,
    hour: r.time.secOfDay / 3600,
    rain: env.rain,
    storm: env.storm,
    fog: env.fog,
    night: env.night,
    sunLow: env.alt < 0.18,
    fireworks: env.fireworks,
    moon: moonPhase(ms),
    season: activeSeason(ms),
    lunarDay: lunarNow.leap ? 0 : lunarNow.day,
    lunarMonth: lunarNow.month,
    stop: stage.ride?.reason ?? '',
    fixed: terms.office.stats.fixed + terms.home.stats.fixed + terms.cafe.stats.fixed,
    petting: stage.flags.petting,
    heat: env.heat,
    vendor: !app.overview && realNow() < stage.vendor.until,
    dragonflies: env.omen > 0.3 && !app.overview && !isStudio(stage.scene) && stage.scene !== 'road',
    radio: stage.flags.radio && app.radio && !app.overview,
  };
}

const fmtDay = (ms: number) => new Date(ms).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

function StampFace({ stamp, got, small }: { stamp: Stamp; got: boolean; small?: boolean }) {
  return (
    <span className={`stamp ${got ? '' : 'stamp-locked'} ${small ? 'stamp-small' : ''}`}>
      {/* Bóng đổ phải nằm ở lớp ngoài: lớp giấy có mặt nạ răng cưa sẽ cắt mất bóng của chính nó. */}
      <span className="stamp-paper">
        <span className="stamp-in" style={got ? { background: stamp.color } : undefined}>
          <span className="stamp-emoji">{stamp.emoji}</span>
          {!small && <span className="stamp-mark">HÀ NỘI</span>}
        </span>
      </span>
    </span>
  );
}

/** Thông báo "Tem mới" ở giữa mép trên. Bấm vào để mở sổ tem. */
function StampToast() {
  const stamps = useApp((s) => s.stamps);
  const { setStampsOpen } = useApp.getState();
  const known = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<string[]>([]);

  // Tem vừa xuất hiện trong sổ (do theo dõi khoảnh khắc hoặc do chụp ảnh) thì xếp hàng chờ hiện.
  useEffect(() => {
    const ids = Object.keys(stamps);
    if (known.current) {
      const fresh = ids.filter((id) => !known.current!.has(id));
      if (fresh.length) {
        setQueue((q) => [...q, ...fresh]);
        audio.play('jingle');
      }
    }
    known.current = new Set(ids);
  }, [stamps]);

  const head = queue[0];
  const busy = queue.length > 1;
  useEffect(() => {
    if (!head) return;
    const id = window.setTimeout(() => setQueue((q) => q.slice(1)), busy ? TOAST_BUSY_MS : TOAST_MS);
    return () => window.clearTimeout(id);
  }, [head, busy]);

  const stamp = STAMPS.find((s) => s.id === head);
  if (!stamp) return null;
  return (
    <button className="stamp-toast" key={stamp.id} onClick={() => (setQueue([]), setStampsOpen(true))}>
      <StampFace stamp={stamp} got small />
      <span className="stamp-toast-text">
        <small>Tem mới · {Object.keys(stamps).length}/{STAMPS.length}</small>
        <b>{stamp.name}</b>
      </span>
    </button>
  );
}

/** Sổ tem: lưới các con tem đã có và chưa có; bấm vào một tem để xem gợi ý hoặc ngày nhận. */
function Album() {
  const stamps = useApp((s) => s.stamps);
  const { setStampsOpen } = useApp.getState();
  const [sel, setSel] = useState<string | null>(null);
  const count = Object.keys(stamps).length;
  const picked = STAMPS.find((s) => s.id === sel);
  return (
    <div className="album-wrap" onClick={() => setStampsOpen(false)}>
      <div className="card album" role="dialog" aria-label="Sổ tem" onClick={(e) => e.stopPropagation()}>
        <div className="album-title">
          <span>
            📒 Sổ tem{' '}
            <small>
              {count} / {STAMPS.length}
            </small>
          </span>
          <button className="chip" onClick={() => setStampsOpen(false)} aria-label="Đóng">
            ✕
          </button>
        </div>
        <div className="album-bar" role="progressbar" aria-valuemin={0} aria-valuemax={STAMPS.length} aria-valuenow={count}>
          <span style={{ width: `${(count / STAMPS.length) * 100}%` }} />
        </div>
        <div className="album-grid">
          {STAMPS.map((s) => {
            const got = stamps[s.id] !== undefined;
            return (
              <button key={s.id} className={`album-cell ${sel === s.id ? 'album-cell-on' : ''}`} onClick={() => setSel(sel === s.id ? null : s.id)} aria-pressed={sel === s.id} aria-label={`${s.name}${got ? '' : ' (chưa có)'}`}>
                <StampFace stamp={s} got={got} />
                <span className="album-name">{s.name}</span>
              </button>
            );
          })}
        </div>
        <p className="album-note">
          {picked ? (
            stamps[picked.id] !== undefined ? (
              <>
                <b>
                  {picked.emoji} {picked.name}
                </b>{' '}
                · nhận ngày {fmtDay(stamps[picked.id])}
              </>
            ) : (
              <>
                <b>🔍 {picked.name}</b> · {picked.hint}
              </>
            )
          ) : count === STAMPS.length ? (
            '🎉 Đủ bộ rồi! Bạn đã thấy gần hết một năm ở Hà Nội.'
          ) : (
            'Bắt gặp một khoảnh khắc chừng hai giây là được tem. Bấm vào tem chưa có để xem gợi ý, rồi dùng thanh thời gian hoặc 📋 Lịch để đi săn.'
          )}
        </p>
      </div>
    </div>
  );
}

/** Theo dõi khoảnh khắc để phát tem, hiện thông báo tem mới và sổ tem. Đặt một lần ở App. */
export function Stamps() {
  const open = useApp((s) => s.stampsOpen);

  useEffect(() => {
    const holds = new Map<string, number>();
    const id = window.setInterval(() => {
      // Trang đang ẩn thì thôi: người xem không thật sự bắt gặp gì.
      if (document.hidden) return holds.clear();
      const app = useApp.getState();
      // Đang tự lái thì nhân vật không theo lịch, những gì "bắt gặp" theo lịch không tính.
      if (app.drive) return holds.clear();
      for (const won of advance(holds, matching(momentNow()), new Set(Object.keys(app.stamps)))) app.award(won);
    }, WATCH_MS);
    return () => window.clearInterval(id);
  }, []);

  return (
    <>
      <StampToast />
      {open && <Album />}
    </>
  );
}
