import type { YearSummary } from '../core/year';

const INK = '#2b2d42';
const SOFT = '#6b6f85';
const PAPER = '#fffdf7';
const FONT = '"Baloo 2", system-ui, sans-serif';

/** Màu nền ô biểu tượng của từng dòng tổng kết. */
export const YEAR_COLORS: Record<string, string> = {
  code: '#2ec4b6',
  coffee: '#b08968',
  ride: '#ff6b6b',
  walk: '#ff9e80',
  sport: '#f94f8a',
  meals: '#ffd166',
  beer: '#ffb703',
  read: '#4895ef',
  que: '#57cc99',
  sleep: '#5b6ee1',
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Cắt chữ cho vừa bề ngang. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Vẽ bảng tổng kết năm thành một tấm ảnh dọc 1080 × 1350 để lưu hoặc chia sẻ. */
export function composeYearCard(y: YearSummary, title: string, sub: string, foot: string): HTMLCanvasElement {
  const W = 1080;
  const H = 1350;
  const card = document.createElement('canvas');
  card.width = W;
  card.height = H;
  const ctx = card.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#5aa9f0');
  sky.addColorStop(0.55, '#bfe6ff');
  sky.addColorStop(1, '#ffd9a8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // Vài cụm mây tròn cho đỡ trống.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  for (const [cx, cy, r] of [
    [140, 150, 70],
    [230, 170, 54],
    [900, 110, 62],
    [980, 140, 44],
    [820, 1270, 66],
    [160, 1250, 50],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  // Tên dài thì thu nhỏ chữ dần cho vừa bề ngang, không cắt bớt.
  let size = 92;
  do ctx.font = `700 ${size}px ${FONT}`;
  while (ctx.measureText(title).width > W - 120 && (size -= 4) >= 48);
  ctx.fillText(fit(ctx, title, W - 120), W / 2, 170);
  ctx.font = `600 38px ${FONT}`;
  ctx.fillText(fit(ctx, sub, W - 160), W / 2, 232);

  const lines = y.lines.slice(0, 10);
  const cols = 2;
  const rows = Math.ceil(lines.length / cols);
  const M = 56;
  const gap = 24;
  const top = 290;
  const bottom = H - 110;
  const cw = (W - M * 2 - gap) / cols;
  const ch = Math.min(190, (bottom - top - gap * (rows - 1)) / rows);
  lines.forEach((line, i) => {
    const x = M + (i % cols) * (cw + gap);
    const yy = top + Math.floor(i / cols) * (ch + gap);
    ctx.fillStyle = 'rgba(43, 45, 66, 0.9)';
    roundRect(ctx, x + 5, yy + 8, cw, ch, 28);
    ctx.fill();
    ctx.fillStyle = PAPER;
    roundRect(ctx, x, yy, cw, ch, 28);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    roundRect(ctx, x, yy, cw, ch, 28);
    ctx.stroke();

    const badge = 84;
    ctx.fillStyle = YEAR_COLORS[line.id] ?? '#cfd3da';
    roundRect(ctx, x + 22, yy + (ch - badge) / 2, badge, badge, 22);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `46px ${FONT}`;
    ctx.fillStyle = INK;
    ctx.fillText(line.emoji, x + 22 + badge / 2, yy + ch / 2 + 3);

    const tx = x + 22 + badge + 20;
    const room = cw - (tx - x) - 18;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const mid = yy + ch / 2;
    ctx.font = `800 62px ${FONT}`;
    ctx.fillStyle = INK;
    ctx.fillText(fit(ctx, line.value, room), tx, mid + (line.note ? -6 : 8));
    ctx.font = `600 29px ${FONT}`;
    ctx.fillText(fit(ctx, line.label, room), tx, mid + (line.note ? 28 : 44));
    if (line.note) {
      ctx.font = `500 22px ${FONT}`;
      ctx.fillStyle = SOFT;
      ctx.fillText(fit(ctx, line.note, room), tx, mid + 58);
    }
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = `600 30px ${FONT}`;
  ctx.fillText(fit(ctx, foot, W - 120), W / 2, H - 46);
  return card;
}
