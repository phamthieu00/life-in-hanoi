import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { SoundToggle } from '../audio/SoundToggle';
import { ME } from '../config/me';
import { ACT_META, type Scene, type Spot } from '../config/schedule';
import { isLive, simNow, useApp } from '../core/clock';
import { env } from '../core/env';
import { resolve, type Resolved, type WeekendMode } from '../core/schedule';
import { stage } from '../core/stage';
import { DAY_S, fmtClock, fmtDate, fmtDuration, startOfHanoiDay } from '../core/time';
import { terms } from '../terminal/engine';
import { PLACES } from '../world/roadGraph';
import { hudInsets } from './viewport';

const placeName = (key: string) => PLACES[key]?.name ?? key;

const SPOT_LABEL: Record<Spot, () => string> = {
  home: () => `Phòng trọ · ${placeName(ME.home)}`,
  office: () => `Văn phòng · ${placeName(ME.office)}`,
  cafe: () => `Quán cà phê · ${placeName(ME.cafe)}`,
  gym: () => `Phòng gym · ${placeName(ME.gym)}`,
};

function whereLabel(r: Resolved): string {
  const scene: Scene = r.seg.scene;
  if (scene === 'room') return SPOT_LABEL.home();
  if (scene === 'office') return SPOT_LABEL.office();
  if (scene === 'cafe') return SPOT_LABEL.cafe();
  if (scene === 'gym') return SPOT_LABEL.gym();
  if (scene === 'lunch') return `Quán ăn vỉa hè · ${placeName(ME.office)}`;
  return 'Trên đường phố Hà Nội';
}

function weatherIcon(): string {
  if (env.rain > 0.15) return '🌧️';
  if (env.night > 0.6) return '🌙';
  if (env.alt < 0.18) return '🌇';
  return '☀️';
}

const SPEEDS = [1, 2, 5, 10];
/** Bản đồ cách điệu được thu nhỏ khoảng 1:3 so với thực tế, nên tốc độ hiển thị nhân lên cho giống thật. */
const MAP_SCALE = 3;
const WEEKEND_OPTIONS: [WeekendMode, string][] = [
  ['auto', 'Tự động'],
  ['home', 'Ở nhà'],
  ['cafe', 'Cà phê'],
];

function Timeline({ r }: { r: Resolved }) {
  const jumpTo = useApp((s) => s.jumpTo);
  const bar = useRef<HTMLDivElement>(null);
  // Bấm ở đâu trên thẻ cũng nhảy giờ (vùng chạm đủ cao cho ngón tay); vị trí ngang vẫn tính theo thanh màu.
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const box = bar.current!.getBoundingClientRect();
    const frac = Math.min(0.9999, Math.max(0, (e.clientX - box.left) / box.width));
    jumpTo(startOfHanoiDay(simNow()) + frac * DAY_S * 1000);
  };
  return (
    <div className="card timeline-card" onClick={onClick}>
      <div className="timeline">
        <div className="timeline-bar" ref={bar} title="Bấm để nhảy tới giờ đó">
          {r.plan.map((seg, i) => (
            <div
              key={i}
              className={`timeline-seg ${i === r.index ? 'timeline-seg-now' : ''}`}
              style={{ left: `${(seg.start / DAY_S) * 100}%`, width: `${((seg.end - seg.start) / DAY_S) * 100}%`, background: ACT_META[seg.activity].color }}
              title={`${fmtClock(seg.start)} – ${fmtClock(seg.end)} · ${ACT_META[seg.activity].label}`}
            >
              {(seg.end - seg.start) / DAY_S > 0.045 && <span>{ACT_META[seg.activity].emoji}</span>}
            </div>
          ))}
          <div className="timeline-now" style={{ left: `${(r.time.secOfDay / DAY_S) * 100}%` }} />
        </div>
        <div className="timeline-hours">
          {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
            <span key={h} style={{ left: `${(h / 24) * 100}%` }}>
              {h}h
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Chữ ký tác giả, nằm ngay dưới các nút góc phải. */
function Signature() {
  const { name, link } = ME.signature;
  const text = `Made by ${name}`;
  return link ? (
    <a className="signature" href={link} target="_blank" rel="noreferrer">
      {text}
    </a>
  ) : (
    <span className="signature">{text}</span>
  );
}

export function Hud() {
  const [, tick] = useState(0);
  const speed = useApp((s) => s.speed);
  const weekend = useApp((s) => s.weekend);
  const overview = useApp((s) => s.overview);
  const { setSpeed, goLive, setWeekend, setOverview, setTermOpen } = useApp.getState();
  /** Màn hình nhỏ: bảng tốc độ / ngày nghỉ / thống kê gập lại sau nút ⚙️. */
  const [panel, setPanel] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), speed > 1 ? 100 : 250);
    return () => window.clearInterval(id);
  }, [speed]);

  // Chạm ra ngoài bảng điều khiển thì gập bảng lại.
  useEffect(() => {
    if (!panel) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('.controls, .controls-toggle')) setPanel(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [panel]);

  // Đo phần màn hình bị các thẻ che ở trên và dưới để camera đặt nhân vật vào vùng còn trống.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const h = window.innerHeight;
    let top = 0;
    let bottom = 0;
    el.querySelectorAll<HTMLElement>('.clock-card, .top-right, .status-card, .timeline-card').forEach((node) => {
      const box = node.getBoundingClientRect();
      if (box.height === 0) return;
      if (box.top + box.height / 2 < h / 2) top = Math.max(top, box.bottom);
      else bottom = Math.max(bottom, h - box.top);
    });
    hudInsets.top = top;
    hudInsets.bottom = bottom;
  });

  const r = resolve(simNow(), weekend);
  const meta = ACT_META[r.seg.activity];
  const nextMeta = ACT_META[r.next.activity];
  const live = isLive();
  const ride = stage.ride;
  const incident = stage.term && stage.term.mood !== 'normal';
  const fixed = terms.office.stats.fixed + terms.home.stats.fixed + terms.cafe.stats.fixed;
  const restarts = terms.office.stats.restarts + terms.home.stats.restarts + terms.cafe.stats.restarts;
  const commands = terms.office.stats.commands + terms.home.stats.commands + terms.cafe.stats.commands;

  return (
    <div className="hud" ref={root}>
      <div className="card clock-card">
        <div className="clock-time">
          {fmtClock(r.time.secOfDay)}
          <small>:{String(r.time.second).padStart(2, '0')}</small>
        </div>
        <div className="clock-date">{fmtDate(r.time)}</div>
        {r.holiday && (
          <div className="clock-holiday">
            🎉 {r.holiday}
            <span className="wide-only"> · được nghỉ</span>
          </div>
        )}
        <div className="clock-meta">
          <span>
            {weatherIcon()}{' '}
            {env.temp === null ? (
              'Hà Nội'
            ) : (
              <>
                <span className="wide-only">Hà Nội · </span>
                {Math.round(env.temp)}°C
              </>
            )}
          </span>
          {live ? (
            <span className="badge badge-live">
              ● Trực tiếp<span className="wide-only"> · UTC+7</span>
            </span>
          ) : (
            <span className="badge badge-travel">
              ⏩ Du hành<span className="wide-only"> thời gian</span>
              {speed > 1 ? ` ×${speed}` : ''}
            </span>
          )}
        </div>
      </div>

      <div className="top-right">
        {/* Màn hình nhỏ chỉ hiện biểu tượng (.btn-label bị ẩn), nên mỗi nút cần aria-label. */}
        <button className={`btn ${overview ? 'btn-on' : ''}`} onClick={() => setOverview(!overview)} aria-label={overview ? 'Về cảnh chính' : 'Toàn cảnh'}>
          <span className="btn-emoji">{overview ? '🎬' : '🗺️'}</span>
          <span className="btn-label">{overview ? ' Về cảnh chính' : ' Toàn cảnh'}</span>
        </button>
        <button className="btn" onClick={() => setTermOpen(true)} disabled={!stage.term} aria-label="Terminal">
          <span className="btn-emoji">💻</span>
          <span className="btn-label"> Terminal</span>
        </button>
        <SoundToggle />
        <Signature />
      </div>

      <div className="bottom">
        <div className="bottom-row">
          <div className={`card status-card ${incident ? 'status-alert' : ''} ${ride ? 'status-riding' : ''}`} style={{ borderColor: meta.color }}>
            <div className="status-emoji" style={{ background: meta.color }}>
              {meta.emoji}
            </div>
            <div className="status-text">
              <div className="status-title">
                {meta.label} <span className="status-where">· {whereLabel(r)}</span>
              </div>
              <div className="status-sub">{stage.status}</div>
              {ride && (
                <div className="ride">
                  <div className="ride-bar">
                    <div className="ride-fill" style={{ width: `${Math.min(100, (ride.s / ride.total) * 100)}%` }} />
                    <span className="ride-bike" style={{ left: `${Math.min(100, (ride.s / ride.total) * 100)}%` }}>
                      {ride.mode === 'walk' ? '🚶' : '🛵'}
                    </span>
                  </div>
                  <span className="ride-note">{ride.reason === 'light' ? '🚦 Đèn đỏ' : ride.reason === 'jam' ? '🚗 Tắc đường' : `${Math.round(ride.speed * 3.6 * (ride.mode === 'walk' ? 1 : MAP_SCALE))} km/h`}</span>
                </div>
              )}
              <div className="status-next">
                Còn {fmtDuration(r.remaining)} · Tiếp theo {fmtClock(r.seg.end)}: {nextMeta.emoji} {nextMeta.label}
              </div>
            </div>
          </div>

          <button
            className={`btn btn-icon controls-toggle ${panel || !live ? 'btn-on' : ''}`}
            onClick={() => setPanel(!panel)}
            aria-expanded={panel}
            aria-label="Tốc độ, ngày nghỉ và thống kê"
          >
            {panel ? '✕' : '⚙️'}
          </button>

          <div className={`card controls ${panel ? 'controls-open' : ''}`}>
            {/* Dòng "tiếp theo" của thẻ trạng thái, chỉ hiện ở đây khi thẻ trạng thái đã thu gọn. */}
            <div className="controls-next">
              Còn {fmtDuration(r.remaining)} · Tiếp theo {fmtClock(r.seg.end)}: {nextMeta.emoji} {nextMeta.label}
            </div>
            <div className="control-row">
              <span className="control-label">Tốc độ</span>
              {SPEEDS.map((s) => (
                <button key={s} className={`chip ${speed === s ? 'chip-on' : ''}`} onClick={() => setSpeed(s)}>
                  {s}×
                </button>
              ))}
              <button className="chip chip-live" onClick={goLive} disabled={live}>
                Bây giờ
              </button>
            </div>
            {r.weekend && (
              <div className="control-row">
                <span className="control-label">Ngày nghỉ</span>
                {WEEKEND_OPTIONS.map(([mode, label]) => (
                  <button key={mode} className={`chip ${weekend === mode ? 'chip-on' : ''}`} onClick={() => setWeekend(mode)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            <div className="stats">
              <span title="Số lệnh đã gõ trong phiên này">⌨️ {commands} lệnh</span>
              <span title="Số pod đã khởi động lại">♻️ {restarts} pod</span>
              <span title="Số sự cố đã xử lý">🔥 {fixed} sự cố</span>
            </div>
          </div>
        </div>
        <Timeline r={r} />
      </div>
    </div>
  );
}
