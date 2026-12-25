import { useApp } from '../core/clock';
import { audio } from './engine';

/** Bật / tắt âm thanh. Phải gọi từ một thao tác của người dùng thì trình duyệt mới cho phát. */
export function toggleSound(): void {
  if (!audio.supported) return;
  const on = !useApp.getState().sound;
  useApp.getState().setSound(on);
  if (on) audio.start();
  else audio.stop();
}
