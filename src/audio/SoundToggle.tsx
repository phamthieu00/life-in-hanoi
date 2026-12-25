import { useEffect, useRef } from 'react';
import { useApp } from '../core/clock';
import { audio } from './engine';
import { toggleSound } from './sound';

/** Nút bật / tắt âm thanh nền. Mặc định tắt; tự lo việc khởi động và dừng bộ máy âm thanh. */
export function SoundToggle() {
  const on = useApp((s) => s.sound) && audio.supported;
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

  const label = !audio.supported ? 'Trình duyệt không hỗ trợ âm thanh' : on ? 'Tắt âm thanh' : 'Bật âm thanh';
  return (
    <button ref={button} type="button" className={`btn btn-icon ${on ? 'btn-on' : ''}`} onClick={toggleSound} disabled={!audio.supported} title={label} aria-label={label} aria-pressed={on}>
      {on ? '🔊' : '🔇'}
    </button>
  );
}
