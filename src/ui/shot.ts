import type { Camera, Scene, WebGLRenderer } from 'three';

/** Cầu nối ra ngoài <Canvas>: bộ vẽ, cảnh và camera hiện tại, để chụp ảnh từ một nút bấm của HUD. */
export const shot = { ctx: null as null | { gl: WebGLRenderer; scene: Scene; camera: Camera } };

export interface Caption {
  /** Dòng lớn: nơi và giờ, ví dụ "Hà Nội, 18:25". */
  title: string;
  /** Hoạt động và địa điểm. */
  line: string;
  /** Ngày tháng và tên trang. */
  foot: string;
  /** Ngày trên dấu bưu điện, ví dụ "17.06.2026". */
  stamp: string;
}

const INK = '#2b2d42';
const PAPER = '#fffdf7';
const SOFT = '#6b6f85';
const FONT = '"Baloo 2", system-ui, sans-serif';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Cắt chữ cho vừa bề ngang, thêm dấu ba chấm nếu phải bỏ bớt. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/**
 * Ghép khung hình vừa vẽ thành một tấm bưu thiếp: ảnh bo góc viền mực, bên dưới là giờ, hoạt động,
 * con tem và dấu bưu điện. Ảnh ngang ra thiếp ngang 1600px, ảnh dọc (điện thoại) ra thiếp dọc 1080px.
 */
export function composePostcard(src: HTMLCanvasElement, cap: Caption): HTMLCanvasElement {
  const srcAspect = src.width / Math.max(1, src.height);
  const tall = srcAspect < 1;
  const W = tall ? 1080 : 1600;
  const k = W / 1600;
  const aspect = clamp(srcAspect, 0.64, 1.78);
  const M = Math.round(48 * (tall ? 0.8 : 1));
  const pw = W - 2 * M;
  const ph = Math.round(pw / aspect);
  const capH = Math.round(tall ? 250 : 216);
  const H = M + ph + capH;

  const card = document.createElement('canvas');
  card.width = W;
  card.height = H;
  const ctx = card.getContext('2d')!;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // Bóng đổ kiểu hoạt hình rồi tới ảnh, cắt giữa khung nguồn cho đúng tỉ lệ.
  const r = 30;
  ctx.fillStyle = INK;
  roundRect(ctx, M, M + 9, pw, ph, r);
  ctx.fill();
  ctx.save();
  roundRect(ctx, M, M, pw, ph, r);
  ctx.clip();
  let sw = src.width;
  let sh = src.height;
  if (srcAspect > aspect) sw = sh * aspect;
  else sh = sw / aspect;
  ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, M, M, pw, ph);
  ctx.restore();
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  roundRect(ctx, M, M, pw, ph, r);
  ctx.stroke();

  // Con tem ở góc phải.
  const sW = Math.round(132 * (tall ? 0.9 : 1));
  const sH = Math.round(sW * 1.22);
  const sx = W - M - sW;
  const sy = M + ph + (capH - sH) / 2 + 4;
  ctx.fillStyle = '#ffe9c7';
  roundRect(ctx, sx, sy, sW, sH, 10);
  ctx.fill();
  ctx.setLineDash([7, 6]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  roundRect(ctx, sx, sy, sW, sH, 10);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${Math.round(sW * 0.5)}px ${FONT}`;
  ctx.fillStyle = INK;
  ctx.fillText('🛵', sx + sW / 2, sy + sH * 0.42);
  ctx.font = `700 ${Math.round(sW * 0.14)}px ${FONT}`;
  ctx.fillText('VIỆT NAM', sx + sW / 2, sy + sH * 0.84);

  // Dấu bưu điện đè lên mép trái con tem.
  const cx = sx - 18;
  const cy = sy + sH * 0.52;
  const cr = sW * 0.48;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.2);
  ctx.globalAlpha = 0.62;
  ctx.strokeStyle = '#c1121f';
  ctx.fillStyle = '#c1121f';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, cr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, cr * 0.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = `700 ${Math.round(cr * 0.36)}px ${FONT}`;
  ctx.fillText('HÀ NỘI', 0, -cr * 0.24);
  ctx.font = `700 ${Math.round(cr * 0.27)}px ${FONT}`;
  ctx.fillText(cap.stamp, 0, cr * 0.22);
  ctx.restore();

  // Chữ bên trái, chừa chỗ cho tem và dấu.
  const tx = M + 10;
  const room = cx - cr - 24 - tx;
  const top = M + ph;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = `700 ${Math.round(70 * (tall ? 0.86 : 1))}px ${FONT}`;
  ctx.fillText(fit(ctx, cap.title, room), tx, top + capH * 0.42);
  ctx.font = `500 ${Math.round(36 * (tall ? 0.9 : 1))}px ${FONT}`;
  ctx.fillText(fit(ctx, cap.line, room), tx, top + capH * 0.65);
  ctx.fillStyle = SOFT;
  ctx.font = `500 ${Math.round(28 * (tall ? 0.92 : 1) * Math.max(1, k))}px ${FONT}`;
  ctx.fillText(fit(ctx, cap.foot, room), tx, top + capH * 0.84);
  return card;
}
