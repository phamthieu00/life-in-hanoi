import { useEffect, useRef, useState } from 'react';
import { ACT_META } from '../config/schedule';
import { simNow, useApp } from '../core/clock';
import { sunTimes } from '../core/env';
import { moonName, moonPhase } from '../core/moon';
import { resolve } from '../core/schedule';
import { DAY_S, fmtClock, fmtDate, fmtDuration, hanoiMs, startOfHanoiDay } from '../core/time';
import { whereLabel } from './labels';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Bảng lịch của ngày đang xem: từng hoạt động kèm giờ, bấm vào để nhảy tới.
 * Có nút lùi / tới một ngày và ô chọn ngày bất kỳ; giờ trong ngày được giữ nguyên khi đổi ngày.
 */
export function Plan() {
  const open = useApp((s) => s.planOpen);
  const weekend = useApp((s) => s.weekend);
  const { setPlanOpen, jumpTo } = useApp.getState();
  const [, tick] = useState(0);
  const list = useRef<HTMLOListElement>(null);
  const ms = simNow();
  const r = resolve(ms, weekend);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  // Mở bảng hoặc sang ngày khác thì cuộn tới hoạt động đang diễn ra.
  useEffect(() => {
    if (open) list.current?.querySelector('.plan-now')?.scrollIntoView({ block: 'center' });
  }, [open, r.time.dayIndex]);

  if (!open) return null;
  const day0 = startOfHanoiDay(ms);
  const { rise, set } = sunTimes(r.time.doy);
  const moon = moonName(moonPhase(ms));
  const shiftDay = (days: number) => jumpTo(ms + days * DAY_S * 1000);
  const pickDay = (value: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (m) jumpTo(hanoiMs(+m[1], +m[2], +m[3]) + r.time.secOfDay * 1000);
  };

  return (
    <div className="plan-wrap" onClick={() => setPlanOpen(false)}>
      <div className="card plan" role="dialog" aria-label="Lịch trong ngày" onClick={(e) => e.stopPropagation()}>
        <div className="plan-head">
          <div className="plan-title">
            📋 Lịch hôm nay
            <button className="chip" onClick={() => setPlanOpen(false)} aria-label="Đóng">
              ✕
            </button>
          </div>
          <div className="plan-day">
            <button className="chip" onClick={() => shiftDay(-1)} aria-label="Ngày trước">
              ←
            </button>
            <label className="plan-date">
              <span>{fmtDate(r.time)}</span>
              <input type="date" value={`${r.time.year}-${pad(r.time.month)}-${pad(r.time.day)}`} min="2025-01-01" max="2035-12-31" onChange={(e) => pickDay(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} aria-label="Chọn ngày" />
            </label>
            <button className="chip" onClick={() => shiftDay(1)} aria-label="Ngày sau">
              →
            </button>
          </div>
          {r.holiday && <div className="plan-holiday">🎉 {r.holiday}</div>}
          <div className="plan-sky">
            <span title="Mặt trời mọc">🌅 {fmtClock(rise * 3600)}</span>
            <span title="Mặt trời lặn">🌇 {fmtClock(set * 3600)}</span>
            <span title="Tuần trăng">
              {moon.emoji} {moon.name}
            </span>
          </div>
        </div>
        <ol className="plan-list" ref={list}>
          {r.plan.map((seg, i) => {
            const meta = ACT_META[seg.activity];
            const state = i < r.index ? 'plan-done' : i === r.index ? 'plan-now' : '';
            return (
              <li key={`${seg.start}-${seg.activity}`}>
                <button className={`plan-item ${state}`} onClick={() => jumpTo(day0 + seg.start * 1000 + 1000)} title="Nhảy tới hoạt động này">
                  <span className="plan-time">{fmtClock(seg.start)}</span>
                  <span className="plan-emoji" style={{ background: meta.color }}>
                    {meta.emoji}
                  </span>
                  <span className="plan-text">
                    <b>{meta.label}</b>
                    <small>
                      {whereLabel(seg.scene)} · {i === r.index ? `còn ${fmtDuration(r.remaining)}` : fmtDuration(seg.end - seg.start)}
                    </small>
                    {i === r.index && (
                      <span className="plan-progress">
                        <span style={{ width: `${r.progress * 100}%`, background: meta.color }} />
                      </span>
                    )}
                  </span>
                  {i < r.index && <span className="plan-check">✓</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
