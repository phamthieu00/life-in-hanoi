import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useApp } from '../core/clock';
import type { V3 } from '../toon/toon';
import type { Term } from './engine';
import { C } from './nvim/cobalt';
import type { EditorState } from './nvim/editor';
import { NvimView } from './nvim/view';

export const TERM_COLORS: Record<string, string> = {
  '': '#d7dde8',
  r: '#ff6b6b',
  g: '#7ee787',
  y: '#ffd866',
  d: '#6f7b91',
  b: '#79c0ff',
  m: '#d2a8ff',
};

const FONT = '"JetBrains Mono", "Term Symbols", ui-monospace, Menlo, monospace';
const BAR = 30;

function makeCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { ctx, tex, w, h };
}

/** Vẽ neovim lấp đầy phần dưới thanh tiêu đề. */
function drawNvim(ctx: CanvasRenderingContext2D, view: NvimView, state: EditorState, w: number, h: number, blink: boolean): void {
  const px = 12;
  const lh = 15;
  ctx.font = `${px}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const cw = ctx.measureText('M').width;
  const cols = Math.floor(w / cw);
  const rows = Math.floor((h - BAR) / lh);
  const x0 = (w - cols * cw) / 2;
  const { rows: lines, cursor } = view.render(state, cols, rows);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, BAR, w, h - BAR);
  lines.forEach((runs, r) => {
    const y = BAR + r * lh;
    let x = x0;
    for (const run of runs) {
      const rw = [...run.t].length * cw;
      if (run.bg && run.bg !== C.bg) {
        ctx.fillStyle = run.bg;
        ctx.fillRect(x, y, rw + 0.5, lh);
      }
      if (run.t.trim()) {
        ctx.font = `${run.i ? 'italic ' : ''}${run.b ? 'bold ' : ''}${px}px ${FONT}`;
        ctx.fillStyle = run.c;
        ctx.fillText(run.t, x, y + lh / 2 + 1);
      }
      x += rw;
    }
  });
  if (cursor && blink) {
    ctx.fillStyle = C.yellow;
    ctx.globalAlpha = cursor.bar ? 1 : 0.75;
    ctx.fillRect(x0 + cursor.c * cw, BAR + cursor.r * lh, cursor.bar ? 2 : cw, lh);
    ctx.globalAlpha = 1;
  }
}

/** Vẽ nội dung terminal lên canvas 2D. */
export function drawTerm(ctx: CanvasRenderingContext2D, view: NvimView, term: Term, w: number, h: number, blink: boolean): void {
  const bar = BAR;
  const px = 15;
  const lh = 20;
  ctx.fillStyle = '#0e1220';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#1c2233';
  ctx.fillRect(0, 0, w, bar);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(18 + i * 20, bar / 2, 6, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.font = `13px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8b95a9';
  ctx.fillText(term.title, w / 2, bar / 2 + 1);
  if (term.editor) {
    drawNvim(ctx, view, term.editor.state, w, h, blink);
    return;
  }

  ctx.font = `${px}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const cw = ctx.measureText('M').width;
  const cols = Math.floor((w - 20) / cw);
  const rows = Math.floor((h - bar - 14) / lh);
  const visible = term.lines.slice(-(rows - 1));
  let y = bar + 8;

  const prompt = (cwd: string, cmd: string, cursor: boolean) => {
    let x = 10;
    const seg = (text: string, color: string) => {
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
      x += text.length * cw;
    };
    seg(`${term.user}@${term.host}`, '#7ee787');
    seg(':', '#d7dde8');
    seg(cwd, '#79c0ff');
    seg('$ ', '#d7dde8');
    const room = Math.max(4, cols - (x - 10) / cw - 1);
    const shown = cmd.length > room ? cmd.slice(cmd.length - room) : cmd;
    seg(shown, '#f3f6fb');
    if (cursor) {
      ctx.fillStyle = '#d7dde8';
      ctx.fillRect(x + 1, y - 1, cw - 1, px + 3);
    }
  };

  for (const line of visible) {
    if (line.cmd) prompt(line.cwd ?? '~', line.t, false);
    else {
      ctx.fillStyle = TERM_COLORS[line.c] ?? TERM_COLORS[''];
      ctx.fillText(line.t.length > cols ? `${line.t.slice(0, cols - 1)}…` : line.t, 10, y);
    }
    y += lh;
  }
  if (term.mood !== 'panic') prompt(term.cwd, term.input, blink);

  if (term.mood === 'panic' && blink) {
    ctx.strokeStyle = '#ff4d4d';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
  }
}

interface ScreenProps {
  term: Term;
  /** Kích thước mặt màn hình trong thế giới 3D. */
  size: [number, number];
  p?: V3;
  r?: V3;
  /** Màn hình tắt khi `off.current` là true. */
  off?: { current: boolean };
}

/** Màn hình hiện terminal. Bấm vào để mở bản phóng to. */
export function TermScreen({ term, size, p, r, off }: ScreenProps) {
  const c = useMemo(() => makeCanvas(640, Math.round((640 * size[1]) / size[0])), [size]);
  const view = useMemo(() => new NvimView(), []);
  const last = useRef('');
  useFrame((state) => {
    const blink = Math.floor(state.clock.elapsedTime * 2) % 2 === 0;
    const isOff = off?.current ?? false;
    const key = `${term.version}|${blink}|${term.mood}|${isOff}`;
    if (key === last.current) return;
    last.current = key;
    if (isOff) {
      c.ctx.fillStyle = '#05060a';
      c.ctx.fillRect(0, 0, c.w, c.h);
    } else drawTerm(c.ctx, view, term, c.w, c.h, blink);
    c.tex.needsUpdate = true;
  });
  return (
    <mesh
      position={p ?? [0, 0, 0]}
      rotation={r ?? [0, 0, 0]}
      onClick={(e) => {
        e.stopPropagation();
        useApp.getState().setTermOpen(true);
      }}
    >
      <planeGeometry args={size} />
      <meshBasicMaterial map={c.tex} toneMapped={false} />
    </mesh>
  );
}

/** Màn hình phụ: bảng theo dõi kiểu Grafana, chuyển đỏ khi có sự cố. */
export function DashScreen({ term, size, p, r, off }: ScreenProps) {
  const c = useMemo(() => makeCanvas(480, Math.round((480 * size[1]) / size[0])), [size]);
  const series = useRef<number[][]>([0, 1, 2].map(() => Array.from({ length: 40 }, () => 0.3 + Math.random() * 0.3)));
  const nextAt = useRef(0);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (t < nextAt.current) return;
    nextAt.current = t + 0.45;
    const { ctx, w, h } = c;
    if (off?.current) {
      ctx.fillStyle = '#05060a';
      ctx.fillRect(0, 0, w, h);
      c.tex.needsUpdate = true;
      return;
    }
    const bad = term.mood === 'panic' || term.mood === 'fix';
    for (const s of series.current) {
      const prev = s[s.length - 1];
      const target = bad ? 0.85 : 0.4;
      s.push(Math.min(0.98, Math.max(0.05, prev + (target - prev) * 0.25 + (Math.random() - 0.5) * 0.16)));
      s.shift();
    }
    ctx.fillStyle = '#12151f';
    ctx.fillRect(0, 0, w, h);
    ctx.font = `bold 15px ${FONT}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#c9d1e0';
    ctx.fillText('prod / overview', 12, 10);
    const tiles: [string, string][] = [
      ['pods', bad ? '21/24' : '24/24'],
      ['5xx', bad ? `${(20 + Math.random() * 30).toFixed(0)}%` : '0.1%'],
      ['p95', bad ? '2.4s' : `${(80 + Math.random() * 40).toFixed(0)}ms`],
    ];
    const tw = (w - 48) / 3;
    tiles.forEach(([label, value], i) => {
      const x = 12 + i * (tw + 12);
      ctx.fillStyle = bad && i < 2 ? '#4a1620' : '#1b2030';
      ctx.fillRect(x, 36, tw, 58);
      ctx.fillStyle = '#7f8aa3';
      ctx.font = `12px ${FONT}`;
      ctx.fillText(label, x + 8, 42);
      ctx.fillStyle = bad && i < 2 ? '#ff6b6b' : '#7ee787';
      ctx.font = `bold 24px ${FONT}`;
      ctx.fillText(value, x + 8, 60);
    });
    const top = 108;
    const ch = h - top - 12;
    ctx.fillStyle = '#1b2030';
    ctx.fillRect(12, top, w - 24, ch);
    const colors = bad ? ['#ff6b6b', '#ffa94d', '#ffd866'] : ['#7ee787', '#79c0ff', '#d2a8ff'];
    series.current.forEach((s, k) => {
      ctx.strokeStyle = colors[k];
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      s.forEach((v, i) => {
        const x = 16 + (i / (s.length - 1)) * (w - 32);
        const y = top + ch - 6 - v * (ch - 12) * (0.6 + k * 0.2);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
    c.tex.needsUpdate = true;
  });
  return (
    <mesh position={p ?? [0, 0, 0]} rotation={r ?? [0, 0, 0]}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={c.tex} toneMapped={false} />
    </mesh>
  );
}
