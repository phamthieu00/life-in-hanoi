import { useEffect, useState } from 'react';
import { ME } from '../config/me';
import { greeting } from '../core/almanac';
import { simNow } from '../core/clock';
import { fmtClock, hanoi } from '../core/time';

/** Lời chào hiện thêm chừng này mili giây rồi mờ dần (xem `.intro` trong polish.css). */
const INTRO_MS = 2100;

/** Màn hình chào lúc mở trang: lời chào theo giờ Hà Nội, che lúc cảnh 3D còn đang dựng. */
export function Intro() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setOn(false), INTRO_MS);
    return () => window.clearTimeout(id);
  }, []);
  if (!on) return null;
  const t = hanoi(simNow());
  const hour = t.secOfDay / 3600;
  const hello = greeting(hour);
  return (
    <div className={`intro ${hour < 5.5 || hour >= 18.5 ? 'intro-night' : ''}`} aria-hidden="true">
      <div className="intro-card">
        <div className="intro-road">
          <span className="intro-bike">🛵</span>
        </div>
        <div className="intro-hello">
          {hello.emoji} {hello.text}
        </div>
        <div className="intro-sub">
          Hà Nội {fmtClock(t.secOfDay)} · một ngày của {ME.name}
        </div>
      </div>
    </div>
  );
}
