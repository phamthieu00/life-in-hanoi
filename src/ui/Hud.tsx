import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { trackAt } from '../audio/lofi';
import { SoundToggle } from '../audio/SoundToggle';
import { ME } from '../config/me';
import { ACT_META } from '../config/schedule';
import { MASK_AQI, airLevel } from '../core/air';
import { skyStrip } from '../core/almanac';
import { isLive, simNow, useApp } from '../core/clock';
import { env, sunTimes } from '../core/env';
import { solarToLunar } from '../core/holidays';
import { canChi } from '../core/lunar';
import { clamp } from '../core/rng';
import { resolve, type Resolved, type WeekendMode } from '../core/schedule';
import { stage } from '../core/stage';
import { DAY_S, fmtClock, fmtDate, fmtDuration, startOfHanoiDay } from '../core/time';
import { terms } from '../terminal/engine';
import { STAMPS } from '../core/stamps';
import { DriveHud } from './Drive';
import { whereLabel } from './labels';
import { Phone } from './Phone';
import { installApp } from '../pwa';
import { takePhoto } from './photo';
import { SPEEDS } from './shortcuts';
import { hudInsets } from './viewport';

function weatherIcon(): string {
  if (env.storm > 0.5) return '⛈️';
  if (env.rain > 0.15) return '🌧️';
  if (env.fog > 0.3) return '🌫️';
  if (env.night > 0.6) return '🌙';
  if (env.alt < 0.18) return '🌇';
  return env.heat > 0.3 ? '🥵' : '☀️';
}

const RIDE_NOTE: Record<string, string> = { light: '🚦 Đèn đỏ', jam: '🚗 Tắc đường', rest: '🥤 Nghỉ chân' };
const WEEKEND_OPTIONS: [WeekendMode, string][] = [
  ['auto', 'Tự động'],
  ['home', 'Ở nhà'],
  ['cafe', 'Cà phê'],
  ['badminton', 'Cầu lông'],
  ['lake', 'Hồ Gươm'],
  ['beer', 'Bia hơi'],
  ['que', 'Về quê'],
];

function Timeline({ r }: { r: Resolved }) {
  const jumpTo = useApp((s) => s.jumpTo);
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  /** Vị trí con trỏ trên thanh (0 – 1) để hiện giờ và hoạt động ở đó; null khi không rê vào. */
  const [hover, setHover] = useState<number | null>(null);
  const sky = useMemo(() => skyStrip(r.time.doy), [r.time.doy]);

  // Vị trí ngang tính theo thanh màu, dù bấm ở đâu trên thẻ (vùng chạm đủ cao cho ngón tay).
  const fracAt = (clientX: number) => {
    const box = track.current!.getBoundingClientRect();
    return clamp((clientX - box.left) / box.width, 0, 0.9999);
  };
  const go = (frac: number) => jumpTo(startOfHanoiDay(simNow()) + frac * DAY_S * 1000);
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const frac = fracAt(e.clientX);
    setHover(frac);
    go(frac);
  };
  // Giữ và kéo để tua qua cả ngày; chuột rê không bấm thì chỉ xem trước.
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const frac = fracAt(e.clientX);
    if (dragging.current) go(frac);
    if (dragging.current || e.pointerType === 'mouse') setHover(frac);
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    dragging.current = false;
    if (e.pointerType !== 'mouse') setHover(null);
  };

  const { rise, set } = sunTimes(r.time.doy);
  const hour = r.time.secOfDay / 3600;
  const at = hover === null ? null : hover * DAY_S;
  const seg = at === null ? null : (r.plan.find((p) => at >= p.start && at < p.end) ?? r.seg);
  return (
    <div className="card timeline-card" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => !dragging.current && setHover(null)}>
      <div className="timeline">
        <div className="timeline-track" ref={track}>
          <div className="timeline-bar" title="Bấm hoặc kéo để nhảy tới giờ đó">
            <div className="timeline-sky" style={{ background: sky }} />
            {r.plan.map((p, i) => (
              <div
                key={i}
                className={`timeline-seg ${i === r.index ? 'timeline-seg-now' : ''}`}
                style={{ left: `${(p.start / DAY_S) * 100}%`, width: `${((p.end - p.start) / DAY_S) * 100}%`, background: ACT_META[p.activity].color }}
              >
                {(p.end - p.start) / DAY_S > 0.045 && <span>{ACT_META[p.activity].emoji}</span>}
              </div>
            ))}
            {hover !== null && <div className="timeline-ghost" style={{ left: `${hover * 100}%` }} />}
          </div>
          <div className="timeline-now" style={{ left: `${(r.time.secOfDay / DAY_S) * 100}%` }}>
            <span className="timeline-knob">{hour >= rise && hour < set ? '☀️' : '🌙'}</span>
          </div>
          {at !== null && seg && (
            <div className="timeline-tip" style={{ left: `clamp(92px, ${hover! * 100}%, calc(100% - 92px))` }}>
              <b>{fmtClock(at)}</b> {ACT_META[seg.activity].emoji} {ACT_META[seg.activity].label}
            </div>
          )}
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

export function Hud() {
  const [, tick] = useState(0);
  const speed = useApp((s) => s.speed);
  const weekend = useApp((s) => s.weekend);
  const overview = useApp((s) => s.overview);
  const drive = useApp((s) => s.drive);
  /** Chưa ghé điểm nào: người xem chưa thử tự lái, gắn nhãn "mới" lên nút cho dễ thấy. */
  const driveNew = useApp((s) => Object.keys(s.checkins).length === 0);
  const hidden = useApp((s) => s.hudHidden || s.cinema);
  const planOpen = useApp((s) => s.planOpen);
  const stampsOpen = useApp((s) => s.stampsOpen);
  const stampCount = useApp((s) => Object.keys(s.stamps).length);
  const radio = useApp((s) => s.radio);
  const installable = useApp((s) => s.installable);
  const sound = useApp((s) => s.sound);
  const { setSpeed, goLive, setWeekend, setOverview, setTermOpen, setHelpOpen, setPlanOpen, setCinema, setStampsOpen, startLapse, setRadio, setDrive } = useApp.getState();
  /** Giao diện tối khi trời tối. Hai ngưỡng khác nhau để không nhấp nháy lúc chạng vạng. */
  const [night, setNight] = useState(false);
  /** Vài giây đầu: các thẻ trượt vào sau màn hình chào. Gỡ lớp này đi để lần hiện lại sau (phím H) không chạy lại. */
  const [entering, setEntering] = useState(true);
  /** Màn hình nhỏ: bảng tốc độ / ngày nghỉ / thống kê gập lại sau nút ⚙️. */
  const [panel, setPanel] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(
      () => {
        tick((n) => n + 1);
        setNight((was) => (env.night > 0.6 ? true : env.night < 0.4 ? false : was));
      },
      speed > 1 ? 100 : 250,
    );
    return () => window.clearInterval(id);
  }, [speed]);

  useEffect(() => {
    const id = window.setTimeout(() => setEntering(false), 3200);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = night ? 'night' : 'day';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? '#0b1130' : '#7cc4f5');
  }, [night]);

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
    el.querySelectorAll<HTMLElement>('.clock-card, .top-right, .status-card, .timeline-card, .drive-dash').forEach((node) => {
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
  const air = airLevel(env.aqi);
  // Tiêu đề thẻ trình duyệt: đang làm gì, mấy giờ. Chỉ ghi lại khi chữ đổi (mỗi phút một lần).
  const title = `${drive ? '🛵 Tự lái dạo phố' : `${meta.emoji} ${meta.label}`} · ${fmtClock(r.time.secOfDay)} · ${ME.name}'s life`;
  useEffect(() => {
    document.title = title;
  }, [title]);
  const ride = stage.ride;
  const incident = stage.term && stage.term.mood !== 'normal';
  const fixed = terms.office.stats.fixed + terms.home.stats.fixed + terms.cafe.stats.fixed;
  const restarts = terms.office.stats.restarts + terms.home.stats.restarts + terms.cafe.stats.restarts;
  const commands = terms.office.stats.commands + terms.home.stats.commands + terms.cafe.stats.commands;
  const lunar = useMemo(() => solarToLunar(r.time.dayIndex), [r.time.dayIndex]);

  return (
    <div className={`hud ${hidden ? 'hud-hidden' : ''} ${entering ? 'hud-enter' : ''} ${drive ? 'hud-drive' : ''}`} ref={root}>
      <div className="card clock-card">
        <div className="clock-time">
          {fmtClock(r.time.secOfDay)}
          <small>:{String(r.time.second).padStart(2, '0')}</small>
        </div>
        <div className="clock-date">{fmtDate(r.time)}</div>
        <div className="clock-lunar" title="Ngày âm lịch">
          Âm lịch {lunar.day}/{lunar.month}
          {lunar.leap ? ' nhuận' : ''}
          <span className="wide-only"> · năm {canChi(lunar.year)}</span>
        </div>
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
        <div className="clock-air" title="Chỉ số chất lượng không khí (AQI, thang của Mỹ)">
          <i style={{ background: air.color }} />
          AQI {env.aqi} · {air.label}
          {env.aqi >= MASK_AQI && <span className="wide-only"> · ra đường nhớ đeo khẩu trang</span>}
        </div>
        <Phone r={r} />
      </div>

      <div className="top-right">
        {/* Màn hình nhỏ chỉ hiện biểu tượng (.btn-label bị ẩn), nên mỗi nút cần aria-label. */}
        <button className={`btn btn-drive ${drive ? 'btn-on' : ''}`} onClick={() => setDrive(!drive)} title={drive ? 'Thôi lái, quay về lịch trong ngày (Esc)' : 'Tự cầm lái xe máy dạo quanh Hà Nội (G)'} aria-label={drive ? 'Thôi lái' : 'Tự lái xe máy'} aria-pressed={drive}>
          <span className="btn-emoji">{drive ? '🏁' : '🛵'}</span>
          <span className="btn-label">{drive ? ' Thôi lái' : ' Tự lái'}</span>
          {driveNew && !drive && <span className="btn-count btn-new">mới</span>}
        </button>
        <button className={`btn ${overview ? 'btn-on' : ''}`} onClick={() => setOverview(!overview)} aria-label={overview ? 'Về cảnh chính' : 'Toàn cảnh'}>
          <span className="btn-emoji">{overview ? '🎬' : '🗺️'}</span>
          <span className="btn-label">{overview ? ' Về cảnh chính' : ' Toàn cảnh'}</span>
        </button>
        <button className="btn btn-nodrive" onClick={() => setTermOpen(true)} disabled={!stage.term} aria-label="Terminal">
          <span className="btn-emoji">💻</span>
          <span className="btn-label"> Terminal</span>
        </button>
        {/* Ba nút dưới đây chỉ hiện trên máy tính; màn hình nhỏ có hàng tương ứng trong bảng ⚙️. */}
        <button className={`btn btn-icon btn-extra btn-nodrive ${planOpen ? 'btn-on' : ''}`} onClick={() => setPlanOpen(!planOpen)} title="Lịch hôm nay (L)" aria-label="Lịch hôm nay" aria-pressed={planOpen}>
          📋
        </button>
        <button className="btn btn-icon btn-extra" onClick={() => void takePhoto()} title="Chụp bưu thiếp (P)" aria-label="Chụp bưu thiếp">
          📸
        </button>
        <button className="btn btn-icon btn-extra btn-nodrive" onClick={() => setCinema(true)} title="Chế độ điện ảnh (C)" aria-label="Chế độ điện ảnh">
          🎥
        </button>
        <button className={`btn btn-icon btn-extra btn-stamps btn-nodrive ${stampsOpen ? 'btn-on' : ''}`} onClick={() => setStampsOpen(!stampsOpen)} title="Sổ tem (B)" aria-label={`Sổ tem, đã có ${stampCount} trên ${STAMPS.length}`} aria-pressed={stampsOpen}>
          📒{stampCount > 0 && <span className="btn-count">{stampCount}</span>}
        </button>
        <SoundToggle />
        {/* Chỉ hiện ở nơi có bàn phím (xem .btn-help). */}
        <button className="btn btn-icon btn-help" onClick={() => setHelpOpen(true)} title="Phím tắt (?)" aria-label="Phím tắt">
          <b>?</b>
        </button>
      </div>

      <div className="bottom">
        <div className="bottom-row">
          <div className={`card status-card ${incident ? 'status-alert' : ''} ${ride ? 'status-riding' : ''}`} style={{ borderColor: meta.color }}>
            {/* Radio trong phòng đang mở (lúc ngồi máy hoặc đọc sách): tên bản đang phát, bấm để tắt / bật. */}
            {stage.flags.radio && !overview && (
              <button
                className={`radio-pill ${radio ? '' : 'radio-off'}`}
                onClick={() => setRadio(!radio)}
                aria-pressed={radio}
                title={!radio ? 'Bật radio (R)' : sound ? 'Tắt radio (R)' : 'Bật 🔊 để nghe · bấm để tắt radio (R)'}
              >
                <span>📻</span>
                <span className="radio-name">{radio ? trackAt(simNow()).name : 'Radio đang tắt'}</span>
                {radio && (
                  <span className={`radio-bars ${sound ? '' : 'radio-mute'}`} aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                )}
              </button>
            )}
            <div className="status-emoji" style={{ background: meta.color }}>
              {/* Viền sáng chạy quanh ô: hoạt động này đã đi được bao nhiêu phần. */}
              <svg className="status-ring" viewBox="0 0 58 58" aria-hidden="true">
                <rect x="1.5" y="1.5" width="55" height="55" rx="14.5" pathLength={100} strokeDasharray={`${(r.progress * 100).toFixed(1)} 100`} />
              </svg>
              <span className="status-emoji-in" key={r.seg.activity}>
                {meta.emoji}
              </span>
            </div>
            <div className="status-text">
              <div className="status-title">
                {meta.label} <span className="status-where">· {whereLabel(r.seg.scene)}</span>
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
                  <span className="ride-note">{RIDE_NOTE[ride.reason] ?? `${Math.round(ride.kmh)} km/h`}</span>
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
            <div className="control-row control-extra">
              <span className="control-label">Khác</span>
              <button className="chip" onClick={() => (setPanel(false), setPlanOpen(true))}>
                📋 Lịch
              </button>
              <button className="chip" onClick={() => (setPanel(false), void takePhoto())}>
                📸 Bưu thiếp
              </button>
              <button className="chip" onClick={() => (setPanel(false), setCinema(true))}>
                🎥 Điện ảnh
              </button>
              <button className="chip" onClick={() => (setPanel(false), startLapse())}>
                ⏩ Cả ngày
              </button>
              <button className="chip" onClick={() => (setPanel(false), setStampsOpen(true))}>
                📒 Sổ tem {stampCount}/{STAMPS.length}
              </button>
              {installable && (
                <button className="chip" onClick={() => (setPanel(false), void installApp())}>
                  📲 Cài ứng dụng
                </button>
              )}
            </div>
            <div className="stats">
              <span title="Số lệnh đã gõ trong phiên này">⌨️ {commands} lệnh</span>
              <span title="Số pod đã khởi động lại">♻️ {restarts} pod</span>
              <span title="Số sự cố đã xử lý">🔥 {fixed} sự cố</span>
            </div>
          </div>
        </div>
        <Timeline r={r} />
      </div>
      {drive && <DriveHud />}
    </div>
  );
}
