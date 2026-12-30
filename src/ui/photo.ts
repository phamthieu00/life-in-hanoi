import { ACT_META } from '../config/schedule';
import { simNow, useApp } from '../core/clock';
import { resolve } from '../core/schedule';
import { stage } from '../core/stage';
import { fmtClock, fmtDate } from '../core/time';
import { whereLabel } from './labels';
import { composePostcard, shot } from './shot';

/** Chạy trên máy mình thì không in địa chỉ trang lên thiếp. */
const LOCAL = /^(localhost$|127\.|\[::1\]$)/;

const pad = (n: number) => String(n).padStart(2, '0');

/** Chụp khung hình hiện tại (không kèm giao diện) thành bưu thiếp rồi mở bản xem trước. */
export async function takePhoto(): Promise<void> {
  const ctx = shot.ctx;
  if (!ctx) return;
  const app = useApp.getState();
  const r = resolve(simNow(), app.weekend);
  const meta = ACT_META[r.seg.activity];
  const t = r.time;
  // Vẽ lại rồi đọc ngay trong cùng một lượt, vì bộ đệm của WebGL bị xoá sau mỗi lần trình duyệt hiển thị.
  ctx.gl.render(ctx.scene, ctx.camera);
  const card = composePostcard(ctx.gl.domElement, {
    title: `${stage.scene === 'que' || stage.scene === 'road' ? 'Về quê' : 'Hà Nội'}, ${fmtClock(t.secOfDay)}`,
    line: `${meta.emoji} ${meta.label} · ${whereLabel(r.seg.scene)}`,
    foot: LOCAL.test(window.location.hostname) ? fmtDate(t) : `${fmtDate(t)} · ${window.location.host}`,
    stamp: `${pad(t.day)}.${pad(t.month)}.${t.year}`,
  });
  const blob = await new Promise<Blob | null>((done) => card.toBlob(done, 'image/png'));
  if (!blob) return;
  app.setPhoto({ url: URL.createObjectURL(blob), name: `ha-noi-${t.year}-${pad(t.month)}-${pad(t.day)}-${pad(t.hour)}${pad(t.minute)}.png` });
  app.award('buu-thiep');
}
