import { useEffect, useState } from 'react';
import { useApp } from '../core/clock';
import { reactions } from '../core/reactions';
import { installApp } from '../pwa';
import { HELP } from './shortcuts';
import { COARSE } from './viewport';

const HINT_KEY = 'hint';
const HINT_MS = 14000;

function firstVisit(): boolean {
  try {
    return window.localStorage.getItem(HINT_KEY) !== '1';
  } catch {
    return false;
  }
}

/** Gợi ý một lần duy nhất: cảnh bấm được. Tự tắt sau ít giây hoặc khi người xem đã bấm trúng thứ gì đó. */
function Hint() {
  const [open, setOpen] = useState(firstVisit);
  useEffect(() => {
    if (!open) return;
    const close = () => {
      try {
        window.localStorage.setItem(HINT_KEY, '1');
      } catch {
        // Không lưu được thì lần sau gợi ý lại, không sao.
      }
      setOpen(false);
    };
    const end = window.setTimeout(close, HINT_MS);
    const watch = window.setInterval(() => reactions.tapped && close(), 300);
    return () => {
      window.clearTimeout(end);
      window.clearInterval(watch);
    };
  }, [open]);
  if (!open) return null;
  return <div className="toast">👆 Bấm thử vào nhân vật, con mèo, cái đèn…</div>;
}

/** Vừa ẩn giao diện: nhắc cách hiện lại trong vài giây. */
function HiddenNote({ text }: { text: string }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setOn(false), 2600);
    return () => window.clearTimeout(id);
  }, []);
  return on ? <div className="toast">{text}</div> : null;
}

export function Help() {
  const open = useApp((s) => s.helpOpen);
  const hidden = useApp((s) => s.hudHidden);
  const cinema = useApp((s) => s.cinema);
  const installable = useApp((s) => s.installable);
  const { setHelpOpen } = useApp.getState();
  return (
    <>
      {cinema ? <HiddenNote key="cinema" text={COARSE ? 'Bấm ✕ Thoát để rời chế độ điện ảnh' : 'Nhấn C hoặc Esc để thoát chế độ điện ảnh'} /> : hidden ? <HiddenNote text="Nhấn H để hiện lại giao diện" /> : <Hint />}
      {open && (
        <div className="help-wrap" onClick={() => setHelpOpen(false)}>
          <div className="card help" role="dialog" aria-label="Phím tắt" onClick={(e) => e.stopPropagation()}>
            <div className="help-title">
              ⌨️ Phím tắt
              <button className="chip" onClick={() => setHelpOpen(false)} aria-label="Đóng">
                ✕
              </button>
            </div>
            <dl>
              {HELP.map(([keys, what]) => (
                <div key={keys}>
                  <dt>{keys}</dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
            <p>Trong cảnh, bấm được vào người, con vật, đèn, màn hình, xe, cốc, chậu cây.</p>
            {installable && (
              <p>
                <button className="chip" onClick={() => void installApp()}>
                  📲 Cài như ứng dụng
                </button>{' '}
                để mở nhanh từ màn hình chính và xem được cả khi mất mạng.
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
