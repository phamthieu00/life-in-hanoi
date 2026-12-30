import { useEffect, useState } from 'react';
import { ACT_META } from '../config/schedule';
import { simNow, useApp } from '../core/clock';
import { resolve } from '../core/schedule';
import { stage } from '../core/stage';
import { fmtClock, fmtDate } from '../core/time';
import { whereLabel } from './labels';

/**
 * Chế độ điện ảnh: hai dải đen trên dưới, dòng chú thích ở góc, giao diện ẩn hết và máy quay lượn chậm
 * quanh cảnh (xem CameraRig). Thoát bằng nút ✕, phím C hoặc Esc.
 */
export function Cinema() {
  const on = useApp((s) => s.cinema);
  const weekend = useApp((s) => s.weekend);
  const { setCinema } = useApp.getState();
  const [, tick] = useState(0);

  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, [on]);

  if (!on) return null;
  const r = resolve(simNow(), weekend);
  const meta = ACT_META[r.seg.activity];
  return (
    <div className="cinema">
      <div className="cinema-bar cinema-top">
        <span className="cinema-rec">
          <span className="cinema-dot">●</span> {fmtClock(r.time.secOfDay)}
        </span>
        <button className="cinema-exit" onClick={() => setCinema(false)} aria-label="Thoát chế độ điện ảnh">
          ✕ Thoát
        </button>
      </div>
      <div className="cinema-bar cinema-bottom">
        <div className="cinema-caption" key={r.seg.activity + r.seg.start}>
          <b>
            {meta.emoji} {meta.label}
          </b>
          <span>
            {stage.status || whereLabel(r.seg.scene)} · {fmtDate(r.time)}
          </span>
        </div>
      </div>
    </div>
  );
}
