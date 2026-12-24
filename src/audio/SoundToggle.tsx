import { useEffect, useRef, useState } from 'react';
import { audio } from './engine';

const KEY = 'sound';

function readChoice(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

function saveChoice(on: boolean): void {
  try {
    window.localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // Không lưu được thì thôi, lựa chọn vẫn có hiệu lực trong phiên này.
  }
}

/** Nút bật / tắt âm thanh nền. Mặc định tắt; tự lo việc khởi động và dừng bộ máy âm thanh. */
export function SoundToggle() {
  const [on, setOn] = useState(() => audio.supported && readChoice());
  const button = useRef<HTMLButtonElement>(null);

  // Lần trước đã bật: trình duyệt vẫn đòi một thao tác của người dùng rồi mới cho phát,
  // nên chờ cú bấm / phím đầu tiên ở bất kỳ đâu trên trang.
  useEffect(() => {
    if (!on || audio.running) return;
    const events = ['pointerup', 'click', 'keydown', 'touchend'] as const;
    const off = () => events.forEach((name) => window.removeEventListener(name, wake, true));
    const wake = (e: Event) => {
      if (audio.running) {
        off();
        return;
      }
      // Bấm vào chính nút này nghĩa là muốn tắt, để onClick xử lý.
      if (e.target instanceof Node && button.current?.contains(e.target)) return;
      audio.start();
    };
    events.forEach((name) => window.addEventListener(name, wake, true));
    return off;
  }, [on]);

  useEffect(() => () => audio.stop(), []);

  const toggle = () => {
    const next = !on;
    setOn(next);
    saveChoice(next);
    if (next) audio.start();
    else audio.stop();
  };

  const label = !audio.supported ? 'Trình duyệt không hỗ trợ âm thanh' : on ? 'Tắt âm thanh' : 'Bật âm thanh';
  return (
    <button ref={button} type="button" className={`btn btn-icon ${on ? 'btn-on' : ''}`} onClick={toggle} disabled={!audio.supported} title={label} aria-label={label} aria-pressed={on}>
      {on ? '🔊' : '🔇'}
    </button>
  );
}
