import { useEffect, useMemo, useRef, useState } from 'react';
import { ACT_META } from '../config/schedule';
import { simNow, useApp } from '../core/clock';
import { sunTimes } from '../core/env';
import { leftLabel, lunarLine, upcoming } from '../core/lunar';
import { CONTACTS, arrived, messagesOf } from '../core/messages';
import { moonName, moonPhase } from '../core/moon';
import { bloomOf } from '../core/flowers';
import { resolve } from '../core/schedule';
import { dayStats, fmtStat } from '../core/stats';
import { DAY_S, fmtClock, fmtDate, fmtDuration, hanoiMs, startOfHanoiDay } from '../core/time';
import { tripKm } from '../world/trips';
import { whereLabel } from './labels';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Bảng lịch của ngày đang xem: từng hoạt động kèm giờ, bấm vào để nhảy tới.
 * Có nút lùi / tới một ngày và ô chọn ngày bất kỳ; giờ trong ngày được giữ nguyên khi đổi ngày.
 * Thẻ thứ hai là hộp tin nhắn của ngày đó (xem `src/core/messages.ts`), thẻ thứ ba là số liệu trong ngày (`src/core/stats.ts`).
 */
export function Plan() {
  const open = useApp((s) => s.planOpen);
  const tab = useApp((s) => s.planTab);
  const weekend = useApp((s) => s.weekend);
  const { setPlanOpen, setPlanTab, setYearOpen, jumpTo, startLapse } = useApp.getState();
  const [, tick] = useState(0);
  const [copied, setCopied] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const ms = simNow();
  const r = resolve(ms, weekend);
  const inbox = useMemo(() => messagesOf(r.time.dayIndex, weekend), [r.time.dayIndex, weekend]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  // Mở bảng hoặc sang ngày khác thì cuộn tới hoạt động đang diễn ra.
  useEffect(() => {
    if (open) list.current?.querySelector('.plan-now')?.scrollIntoView({ block: 'center' });
  }, [open, tab, r.time.dayIndex]);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(id);
  }, [copied]);

  if (!open) return null;
  const day0 = startOfHanoiDay(ms);
  const { rise, set } = sunTimes(r.time.doy);
  const moon = moonName(moonPhase(ms));
  const bloom = bloomOf(r.time.month);
  const shiftDay = (days: number) => jumpTo(ms + days * DAY_S * 1000);
  const pickDay = (value: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (m) jumpTo(hanoiMs(+m[1], +m[2], +m[3]) + r.time.secOfDay * 1000);
  };
  const got = arrived(inbox, r.time.secOfDay);
  const stats = tab === 'stats' ? dayStats({ dayIndex: r.time.dayIndex, weekend: r.weekend, plan: r.plan }, r.time.secOfDay, tripKm) : [];
  // Liên kết mở lại đúng khoảnh khắc này, kèm lựa chọn ngày nghỉ nếu người xem đã ép.
  const copyLink = () => {
    const t = r.time;
    const forced = r.weekend && weekend !== 'auto' ? `&weekend=${weekend}` : '';
    const url = `${window.location.origin}${window.location.pathname}?t=${t.year}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(t.minute)}${forced}`;
    if (navigator.clipboard) void navigator.clipboard.writeText(url).then(() => setCopied(true), () => window.prompt('Chép liên kết này:', url));
    else window.prompt('Chép liên kết này:', url);
  };

  return (
    <div className="plan-wrap" onClick={() => setPlanOpen(false)}>
      <div className="card plan" role="dialog" aria-label="Lịch trong ngày" onClick={(e) => e.stopPropagation()}>
        <div className="plan-head">
          <div className="plan-title">
            {tab === 'inbox' ? '💬 Tin nhắn hôm nay' : tab === 'stats' ? '📊 Số liệu hôm nay' : '📋 Lịch hôm nay'}
            <span className="plan-tools">
              <button className="chip" onClick={copyLink} title="Chép liên kết tới đúng khoảnh khắc này" aria-label="Chép liên kết tới khoảnh khắc này">
                {copied ? '✓ Đã chép' : '🔗'}
              </button>
              <button className="chip" onClick={() => setPlanOpen(false)} aria-label="Đóng">
                ✕
              </button>
            </span>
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
            <span title="Âm lịch">🗓️ Âm lịch: {lunarLine(r.time.dayIndex)}</span>
            <span title="Cây ven đường tháng này">
              {bloom.emoji} {bloom.name}
            </span>
          </div>
          <div className="plan-soon">
            {upcoming(r.time.dayIndex).map((o) => (
              <span key={o.name} className={o.left === 0 ? 'plan-soon-today' : ''}>
                {o.emoji} {o.name}: {leftLabel(o.left)}
              </span>
            ))}
          </div>
          <div className="plan-tabs" role="tablist">
            <button className={`chip ${tab === 'plan' ? 'chip-on' : ''}`} role="tab" aria-selected={tab === 'plan'} onClick={() => setPlanTab('plan')}>
              📋 Lịch
            </button>
            <button className={`chip ${tab === 'inbox' ? 'chip-on' : ''}`} role="tab" aria-selected={tab === 'inbox'} onClick={() => setPlanTab('inbox')}>
              💬 Tin nhắn{got.length > 0 ? ` ${got.length}` : ''}
            </button>
            <button className={`chip ${tab === 'stats' ? 'chip-on' : ''}`} role="tab" aria-selected={tab === 'stats'} onClick={() => setPlanTab('stats')}>
              📊 Số liệu
            </button>
            <button className="chip plan-lapse" onClick={startLapse} title="Xem cả ngày trôi qua trong chừng hai phút (D)" aria-label="Tua cả ngày">
              ⏩
            </button>
          </div>
        </div>
        {tab === 'inbox' && (
          <ol className="plan-list inbox" ref={list}>
            {got.length === 0 && <li className="inbox-empty">📭 Hôm nay chưa có tin nhắn nào.</li>}
            {[...got].reverse().map((m) => {
              const who = CONTACTS[m.who];
              return (
                <li key={`${m.at}-${m.who}`} className="inbox-item">
                  <span className="phone-avatar" style={{ background: who.color }}>
                    {who.avatar}
                  </span>
                  <span className="inbox-text">
                    <span className="phone-head">
                      <b>{who.name}</b>
                      <small>{fmtClock(m.at)}</small>
                    </span>
                    <span className="inbox-body">{m.text}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        {tab === 'stats' && (
          <ol className="plan-list stats-list">
            <li className="stat-year">
              <button className="chip" onClick={() => setYearOpen(true)} title="Cộng dồn từ đầu năm tới ngày đang xem (Y)">
                🎉 Xem tổng kết năm {r.time.year} →
              </button>
            </li>
            {stats.map((s) => (
              <li key={s.id} className="stat-row">
                <span className="plan-emoji" style={{ background: s.color }}>
                  {s.emoji}
                </span>
                <span className="stat-text">
                  <span className="stat-head">
                    <b>{s.label}</b>
                    <span>
                      <b>{fmtStat(s.done, s.digits)}</b> / {fmtStat(s.total, s.digits)} {s.unit}
                    </span>
                  </span>
                  <span className="plan-progress">
                    <span style={{ width: `${(s.done / s.total) * 100}%`, background: s.color }} />
                  </span>
                </span>
              </li>
            ))}
            <li className="stat-note">Tính theo lịch của ngày đang xem: số bên trái là đã xong tới {fmtClock(r.time.secOfDay)}, số bên phải là cả ngày.</li>

          </ol>
        )}
        <ol className="plan-list" ref={tab === 'plan' ? list : undefined} hidden={tab !== 'plan'}>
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
