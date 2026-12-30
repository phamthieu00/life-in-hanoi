import { useEffect, useState } from 'react';
import { ACT_META } from '../config/schedule';
import { LAPSE_SPEED, simNow, useApp } from '../core/clock';
import { resolve } from '../core/schedule';
import { stage } from '../core/stage';
import { fmtClock, fmtDate } from '../core/time';
import { whereLabel } from './labels';

/**
 * Chế độ điện ảnh: hai dải đen trên dưới, dòng chú thích ở góc, giao diện ẩn hết và máy quay lượn chậm
 * quanh cảnh (xem CameraRig). Thoát bằng nút ✕, phím C hoặc Esc.
 * Từ đây có thể "tua cả ngày": xem từ lúc thức dậy tới lúc đi ngủ trong chừng hai phút rồi tự quay về chỗ cũ.
 */
export function Cinema() {
  const on = useApp((s) => s.cinema);
  const weekend = useApp((s) => s.weekend);
  const lapsing = useApp((s) => s.lapse !== null);
  const { setCinema, startLapse } = useApp.getState();
  const [, tick] = useState(0);

  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(
      () => {
        const app = useApp.getState();
        if (app.lapse && simNow() >= app.lapse.end) app.stopLapse();
        tick((n) => n + 1);
      },
      lapsing ? 100 : 500,
    );
    return () => window.clearInterval(id);
  }, [on, lapsing]);

  if (!on) return null;
  const r = resolve(simNow(), weekend);
  const meta = ACT_META[r.seg.activity];
  const lapse = useApp.getState().lapse;
  const done = lapse ? Math.min(1, Math.max(0, (r.time.ms - lapse.start) / (lapse.end - lapse.start))) : 0;
  return (
    <div className="cinema">
      <div className="cinema-bar cinema-top">
        <span className="cinema-rec">
          {lapse ? (
            <>
              <span className="cinema-ff">⏩ ×{LAPSE_SPEED}</span> {fmtClock(r.time.secOfDay)}
            </>
          ) : (
            <>
              <span className="cinema-dot">●</span> {fmtClock(r.time.secOfDay)}
            </>
          )}
        </span>
        <span className="cinema-buttons">
          {!lapse && (
            <button className="cinema-exit" onClick={startLapse} title="Xem cả ngày trôi qua trong chừng hai phút (D)">
              ⏩ Tua cả ngày
            </button>
          )}
          <button className="cinema-exit" onClick={() => setCinema(false)} aria-label={lapse ? 'Dừng tua và thoát chế độ điện ảnh' : 'Thoát chế độ điện ảnh'}>
            ✕ {lapse ? 'Dừng' : 'Thoát'}
          </button>
        </span>
      </div>
      <div className="cinema-bar cinema-bottom">
        {lapse && (
          <div className="cinema-progress" role="progressbar" aria-label="Tiến độ tua cả ngày" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done * 100)}>
            <span style={{ width: `${done * 100}%` }} />
          </div>
        )}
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
