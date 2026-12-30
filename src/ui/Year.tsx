import { useEffect, useMemo, useState } from 'react';
import { ME } from '../config/me';
import { simNow, useApp } from '../core/clock';
import { hanoi } from '../core/time';
import { yearSoFar } from '../core/year';
import { tripKm } from '../world/trips';
import { YEAR_COLORS, composeYearCard } from './yearCard';

/** Chạy trên máy mình thì không in địa chỉ trang lên ảnh. */
const LOCAL = /^(localhost$|127\.|\[::1\]$)/;

/**
 * Tổng kết năm: cộng dồn số liệu từng ngày từ 1/1 tới hết ngày đang xem (xem `src/core/year.ts`).
 * Mở từ thẻ Số liệu của bảng lịch hoặc phím Y; có nút lưu thành ảnh để chia sẻ.
 */
export function Year() {
  const open = useApp((s) => s.yearOpen);
  const weekend = useApp((s) => s.weekend);
  const { setYearOpen, setPhoto } = useApp.getState();
  const [, tick] = useState(0);

  // Để bảng theo kịp khi ngày mô phỏng đổi lúc đang mở.
  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => tick((n) => n + 1), 2000);
    return () => window.clearInterval(id);
  }, [open]);

  const t = hanoi(simNow());
  const y = useMemo(() => (open ? yearSoFar(t.dayIndex, tripKm, weekend) : null), [open, t.dayIndex, weekend]);
  if (!open || !y) return null;

  const title = `Năm ${y.year} của ${ME.name}`;
  const sub = y.complete ? `Trọn ${y.days} ngày ở Hà Nội` : `Từ 1/1 tới ${t.day}/${t.month} · ${y.days} ngày`;
  const save = async () => {
    // Chờ phông chữ của trang sẵn sàng để chữ trên ảnh không rơi về phông mặc định.
    await document.fonts?.ready;
    const foot = LOCAL.test(window.location.hostname) ? 'Một năm ở Hà Nội' : `Một năm ở Hà Nội · ${window.location.host}`;
    const card = composeYearCard(y, title, sub, foot);
    const blob = await new Promise<Blob | null>((done) => card.toBlob(done, 'image/png'));
    if (blob) setPhoto({ url: URL.createObjectURL(blob), name: `tong-ket-${y.year}.png` });
  };

  return (
    <div className="album-wrap" onClick={() => setYearOpen(false)}>
      <div className="card album year" role="dialog" aria-label={`Tổng kết năm ${y.year}`} onClick={(e) => e.stopPropagation()}>
        <div className="album-title">
          <span>
            🎉 {title} <small>{sub}</small>
          </span>
          <button className="chip" onClick={() => setYearOpen(false)} aria-label="Đóng">
            ✕
          </button>
        </div>
        <ul className="year-grid">
          {y.lines.map((line) => (
            <li key={line.id} className="year-tile">
              <span className="plan-emoji" style={{ background: YEAR_COLORS[line.id] }}>
                {line.emoji}
              </span>
              <span className="year-text">
                <b>{line.value}</b>
                <span>{line.label}</span>
                {line.note && <small>{line.note}</small>}
              </span>
            </li>
          ))}
        </ul>
        <div className="year-foot">
          <button className="btn btn-on" onClick={() => void save()}>
            🖼️ Lưu thành ảnh
          </button>
          <p className="album-note">Cộng từ lịch của từng ngày trong năm, tính tới hết ngày đang xem. Sang ngày khác bằng 📋 Lịch thì con số đổi theo.</p>
        </div>
      </div>
    </div>
  );
}
