import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useApp } from '../core/clock';
import { LAKES } from '../world/City';
import { CHECKPOINTS, SPEED_LIMIT_KMH, bearing, fmtDist, fmtKm, kmhOf, nearestOpen, visited } from '../world/drive';
import { clearInput, driveInput, driveRun, honk, type DriveToast } from '../world/driveRun';
import { STOP_RADIUS } from '../world/fares';
import { EDGES, XS, colX } from '../world/roadGraph';

/** Vùng bản đồ vẽ lên bản đồ nhỏ (đơn vị bản đồ), phía bắc ở trên. */
const MAP = { x0: -690, x1: 940, z0: -478, z1: 478 };
const MAP_W = 204;
const MAP_H = Math.round((MAP_W * (MAP.z1 - MAP.z0)) / (MAP.x1 - MAP.x0));
/** Vẽ gấp đôi số điểm ảnh cho nét trên màn hình mật độ cao. */
const DPR = 2;
const px = (x: number) => ((x - MAP.x0) / (MAP.x1 - MAP.x0)) * MAP_W;
const pz = (z: number) => ((z - MAP.z0) / (MAP.z1 - MAP.z0)) * MAP_H;

let base: HTMLCanvasElement | null = null;
/** Lớp nền không đổi của bản đồ nhỏ: đất, sông, hồ, đường. Chỉ vẽ một lần. */
function baseMap(): HTMLCanvasElement {
  if (base) return base;
  base = document.createElement('canvas');
  base.width = MAP_W * DPR;
  base.height = MAP_H * DPR;
  const g = base.getContext('2d')!;
  g.scale(DPR, DPR);
  g.fillStyle = '#d9e8c4';
  g.fillRect(0, 0, MAP_W, MAP_H);
  g.fillStyle = '#8fd0f2';
  const river = [XS[XS.length - 1] + 14, colX(XS.length) - 14];
  g.fillRect(px(river[0]), 0, px(river[1]) - px(river[0]), MAP_H);
  for (const [x, z, w, d] of Object.values(LAKES)) g.fillRect(px(x - w / 2), pz(z - d / 2), px(x + w / 2) - px(x - w / 2), pz(z + d / 2) - pz(z - d / 2));
  g.lineCap = 'round';
  for (const [color, width] of [
    ['#7f8aa3', 2.7],
    ['#ffffff', 1.5],
  ] as const) {
    g.lineWidth = width;
    for (const e of EDGES) {
      g.strokeStyle = e.bridge && width < 2 ? '#e0714f' : color;
      g.beginPath();
      g.moveTo(px(e.ax), pz(e.az));
      g.lineTo(px(e.bx), pz(e.bz));
      g.stroke();
    }
  }
  return base;
}

function drawMap(canvas: HTMLCanvasElement, done: Readonly<Record<string, number>>): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(baseMap(), 0, 0);
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const s = driveRun.s;
  // Nét đứt chỉ tới chỗ cần đi: điểm đón / trả khách nếu đang có cuốc, không thì điểm chưa ghé gần nhất.
  const stop = fareStop();
  const goal = stop ?? nearestOpen(s.x, s.z, done)?.cp;
  if (goal) {
    g.strokeStyle = '#2b2d42';
    g.lineWidth = 1.2;
    g.setLineDash([3, 3]);
    g.beginPath();
    g.moveTo(px(s.x), pz(s.z));
    g.lineTo(px(goal.x), pz(goal.z));
    g.stroke();
    g.setLineDash([]);
  }
  for (const c of CHECKPOINTS) {
    const got = !!done[c.id];
    g.beginPath();
    g.arc(px(c.x), pz(c.z), got ? 2.6 : 4, 0, Math.PI * 2);
    g.fillStyle = got ? '#3bb273' : '#ffd23f';
    g.fill();
    g.lineWidth = 1.3;
    g.strokeStyle = '#2b2d42';
    g.stroke();
  }
  if (stop) {
    // Chỗ đón / trả khách: hình thoi xanh.
    const x = px(stop.x);
    const z = pz(stop.z);
    g.beginPath();
    g.moveTo(x, z - 5.5);
    g.lineTo(x + 5.5, z);
    g.lineTo(x, z + 5.5);
    g.lineTo(x - 5.5, z);
    g.closePath();
    g.fillStyle = '#4cc9f0';
    g.fill();
    g.lineWidth = 1.4;
    g.strokeStyle = '#2b2d42';
    g.stroke();
  }
  // Mũi tên của xe: mặc định chỉ lên trên (bắc), quay theo hướng mũi xe.
  g.translate(px(s.x), pz(s.z));
  g.rotate(Math.PI - s.yaw);
  g.beginPath();
  g.moveTo(0, -6.5);
  g.lineTo(4.6, 4.6);
  g.lineTo(0, 2.2);
  g.lineTo(-4.6, 4.6);
  g.closePath();
  g.fillStyle = '#e9483d';
  g.fill();
  g.lineWidth = 1.4;
  g.strokeStyle = '#ffffff';
  g.stroke();
}

/** Chỗ cuốc xe ôm đang cần tới (đón hoặc trả khách); null nếu chưa có cuốc. */
function fareStop() {
  const f = driveRun.fare;
  return f ? (driveRun.phase === 'ride' ? f.to : f.from) : null;
}

type Dir = 'up' | 'down' | 'left' | 'right';
/** Theo vị trí phím trên bàn phím, nên bộ gõ tiếng Việt hay bố cục phím khác không ảnh hưởng. */
const KEYS: Record<string, Dir> = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };

/** Cần điều khiển: đẩy quá nửa đường là coi như hết ga / hết lái, cho dễ giữ bằng một ngón. */
const curve = (v: number) => (Math.abs(v) < 0.16 ? 0 : Math.sign(v) * Math.min(1, Math.abs(v) * 1.5));

/** Giao diện lúc tự lái: đồng hồ tốc độ, bản đồ nhỏ, hộ chiếu các điểm đã ghé, tay lái cho bàn phím và màn hình cảm ứng. */
export function DriveHud() {
  const checkins = useApp((s) => s.checkins);
  const [, setTick] = useState(0);
  const [toast, setToast] = useState<DriveToast | null>(null);
  const seen = useRef(driveRun.toast?.seq ?? 0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const finger = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTick((n) => n + 1);
      const t = driveRun.toast;
      if (t && t.seq !== seen.current) {
        seen.current = t.seq;
        setToast(t);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), toast.kind === 'done' ? 6500 : 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    // Nút vừa bấm để vào chế độ này còn giữ tiêu điểm: nhả ra để phím cách không bấm lại nó.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) honk();
        return;
      }
      const dir = KEYS[e.code];
      if (!dir) return;
      e.preventDefault();
      driveInput[dir] = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') e.preventDefault();
      const dir = KEYS[e.code];
      if (dir) driveInput[dir] = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clearInput);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clearInput);
      clearInput();
    };
  }, []);

  useEffect(() => {
    if (canvas.current) drawMap(canvas.current, checkins);
  });

  const push = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = stick.current!.getBoundingClientRect();
    const r = box.width / 2;
    let dx = (e.clientX - box.left - r) / (r * 0.8);
    let dy = (e.clientY - box.top - r) / (r * 0.8);
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    driveInput.stickX = curve(dx);
    driveInput.stickY = curve(-dy);
    if (knob.current) knob.current.style.transform = `translate(${(dx * r * 0.55).toFixed(1)}px, ${(dy * r * 0.55).toFixed(1)}px)`;
  };
  const grab = (e: ReactPointerEvent<HTMLDivElement>) => {
    finger.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    push(e);
  };
  const drop = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (finger.current !== e.pointerId) return;
    finger.current = null;
    driveInput.stickX = driveInput.stickY = 0;
    if (knob.current) knob.current.style.transform = '';
  };

  const s = driveRun.s;
  const kmh = Math.round(kmhOf(s.speed));
  const got = visited(checkins);
  const goal = nearestOpen(s.x, s.z, checkins);
  const fare = driveRun.fare;
  const stop = fareStop();
  const stopDist = stop ? Math.hypot(stop.x - s.x, stop.z - s.z) : 0;

  return (
    <div className="drive">
      {toast && (
        <div className={`drive-toast drive-toast-${toast.kind}`} key={toast.seq} role="status">
          <span className="drive-toast-emoji">{toast.emoji}</span>
          <span className="drive-toast-text">
            <b>{toast.title}</b>
            <small>{toast.note}</small>
          </span>
        </div>
      )}

      <div className="card drive-map">
        <canvas ref={canvas} width={MAP_W * DPR} height={MAP_H * DPR} role="img" aria-label="Bản đồ nhỏ: vị trí xe và các điểm check-in" />
        <div className="drive-pass">
          <b title="Hộ chiếu Hà Nội: số điểm đã ghé">
            📍 {got}/{CHECKPOINTS.length}
          </b>
          <span>
            <span className="drive-pass-km" title="Tổng quãng đường đã tự lái">
              🛣️ {fmtKm(driveRun.km)} ·{' '}
            </span>
            <span title={`Tiền chạy xe ôm · ${driveRun.trips} cuốc`}>💰 {driveRun.cash}k</span>
          </span>
        </div>
        <div className="drive-chips">
          {CHECKPOINTS.map((c) => (
            <span key={c.id} className={`drive-chip ${checkins[c.id] ? 'drive-chip-on' : ''}`} title={`${c.name}${checkins[c.id] ? ' · đã ghé' : ' · chưa ghé'}`}>
              {c.emoji}
            </span>
          ))}
        </div>
      </div>

      <div className="card drive-dash">
        <div className={`drive-speed ${kmh > SPEED_LIMIT_KMH ? 'drive-fast' : ''}`}>
          <b>{kmh}</b>
          <small>km/h</small>
        </div>
        <div className="drive-info">
          <div className="drive-where">
            🛵 {driveRun.district}
            {s.speed < -0.2 ? ' · đang lùi' : ''}
          </div>
          <div className="drive-goal">
            {fare && stop ? (
              <>
                <i className="drive-arrow drive-arrow-fare" style={{ transform: `rotate(${bearing(s, stop.x, stop.z).toFixed(2)}rad)` }} aria-hidden="true" />
                {stopDist < STOP_RADIUS ? (
                  <b>Dừng xe lại nào!</b>
                ) : driveRun.phase === 'ride' ? (
                  <>
                    🏁 Trả khách · {stop.district} · {fmtDist(stopDist)}
                  </>
                ) : (
                  <>
                    🙋 Đón {fare.rider.name} · {fmtDist(stopDist)}
                  </>
                )}
              </>
            ) : goal ? (
              <>
                <i className="drive-arrow" style={{ transform: `rotate(${bearing(s, goal.cp.x, goal.cp.z).toFixed(2)}rad)` }} aria-hidden="true" />
                {goal.cp.emoji} {goal.cp.name} · {fmtDist(goal.dist)}
              </>
            ) : (
              <>🏆 Đã ghé đủ {CHECKPOINTS.length} điểm</>
            )}
          </div>
        </div>
      </div>

      <div className="card drive-keys" aria-hidden="true">
        <span>
          <kbd>W</kbd>
          <kbd>A</kbd>
          <kbd>S</kbd>
          <kbd>D</kbd> hoặc <kbd>↑</kbd>
          <kbd>←</kbd>
          <kbd>↓</kbd>
          <kbd>→</kbd> để lái
        </span>
        <span>
          <kbd>Space</kbd> bấm còi · <kbd>Esc</kbd> thôi lái
        </span>
      </div>

      <div className="drive-stick" ref={stick} onPointerDown={grab} onPointerMove={(e) => finger.current === e.pointerId && push(e)} onPointerUp={drop} onPointerCancel={drop} role="application" aria-label="Cần điều khiển: đẩy lên để chạy, sang hai bên để rẽ, kéo xuống để phanh">
        <div className="drive-knob" ref={knob} />
      </div>
      <button type="button" className="drive-horn" onPointerDown={honk} aria-label="Bấm còi">
        📯
      </button>
    </div>
  );
}
