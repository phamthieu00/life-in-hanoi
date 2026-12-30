import { useEffect, useMemo, useState } from 'react';
import { audio } from '../audio/engine';
import { useApp } from '../core/clock';
import { CONTACTS, agoLabel, arrived, messagesOf } from '../core/messages';
import type { Resolved } from '../core/schedule';

/** Chờ màn hình chào tan hẳn rồi mới hiện tin đầu tiên. */
const AFTER_INTRO_MS = 3600;
const SHOW_MS = 9000;
/** Tin cũ hơn chừng này giây (giờ mô phỏng) thì không nhắc lại lúc mở trang hay nhảy giờ. */
const STALE_S = 4 * 3600;
/** Tin tới trong vòng chừng này giây thì coi là vừa tới: có tiếng báo. */
const FRESH_S = 120;

/**
 * Thông báo tin nhắn mới nhất, treo ngay dưới thẻ đồng hồ trong vài giây: lúc mở trang, lúc có tin mới
 * và lúc nhảy sang giờ khác. Bấm vào để mở hộp tin trong bảng lịch.
 */
export function Phone({ r }: { r: Resolved }) {
  const weekend = useApp((s) => s.weekend);
  const { setPlanOpen, setPlanTab } = useApp.getState();
  const list = useMemo(() => messagesOf(r.time.dayIndex, weekend), [r.time.dayIndex, weekend]);
  const got = arrived(list, r.time.secOfDay);
  const latest = got[got.length - 1];
  const age = latest ? r.time.secOfDay - latest.at : Infinity;
  const key = latest && age < STALE_S ? `${r.time.dayIndex}|${latest.at}|${latest.who}` : '';
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState('');

  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), AFTER_INTRO_MS);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!ready || !key) return;
    setShown(key);
    const id = window.setTimeout(() => setShown(''), SHOW_MS);
    return () => window.clearTimeout(id);
  }, [ready, key]);

  // Chỉ kêu khi tin thật sự vừa tới, không kêu lúc người xem tua tới tua lui.
  const fresh = age < FRESH_S;
  useEffect(() => {
    if (ready && key && fresh) audio.play('pluck');
  }, [ready, key]);

  if (!latest || !key || shown !== key) return null;
  const who = CONTACTS[latest.who];
  return (
    <button className="phone" key={key} onClick={() => (setPlanTab('inbox'), setPlanOpen(true))} aria-label={`Tin nhắn từ ${who.name}: ${latest.text}`}>
      <span className="phone-avatar" style={{ background: who.color }}>
        {who.avatar}
      </span>
      <span className="phone-text">
        <span className="phone-head">
          <b>{who.name}</b>
          <small>{agoLabel(age)}</small>
        </span>
        <span className="phone-body">{latest.text}</span>
      </span>
    </button>
  );
}
