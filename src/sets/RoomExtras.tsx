import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Group, Sprite } from 'three';
import { simNow, useApp } from '../core/clock';
import { calendarPage, lunarLabel, type CalendarPage } from '../core/lunar';
import { solarToLunar } from '../core/holidays';
import { say } from '../core/reactions';
import { stage } from '../core/stage';
import { hanoi } from '../core/time';
import { Box, Cyl, RBox, canvasTex, newToon, toonMat, type V3 } from '../toon/toon';
import { O } from './common';
import { Tap } from './Tap';

const NOTE_COLORS = ['#ffd166', '#ff8fab', '#79c0ff'];
const NOTE_GLYPHS = ['♪', '♫', '♪'];

/**
 * Chiếc radio nhỏ trên bàn trà: mở lúc ngồi máy ở nhà hoặc đọc sách (xem `stage.flags.radio`).
 * Đang mở thì mặt số sáng lên và có vài nốt nhạc bay lên. Bấm vào để bật / tắt. Mặt hướng +z.
 */
export function Radio({ p, r }: { p: V3; r?: V3 }) {
  const dial = useMemo(() => newToon('#fff3b0', { e: '#ffb703', ei: 0 }), []);
  const notes = useMemo(
    () =>
      NOTE_GLYPHS.map((glyph, i) => {
        const map = canvasTex(64, 64, (ctx, w, h) => {
          ctx.font = 'bold 52px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 7;
          ctx.strokeStyle = '#2a2133';
          ctx.strokeText(glyph, w / 2, h / 2 + 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(glyph, w / 2, h / 2 + 2);
        });
        return new THREE.SpriteMaterial({ map, color: NOTE_COLORS[i], transparent: true, depthWrite: false, fog: false });
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const m of notes) {
        m.map?.dispose();
        m.dispose();
      }
      dial.dispose();
    },
    [notes, dial],
  );
  const sprites = useRef<(Sprite | null)[]>([]);

  useFrame((state) => {
    const on = stage.flags.radio && useApp.getState().radio;
    const t = state.clock.elapsedTime;
    dial.emissiveIntensity = on ? 1.3 + Math.sin(t * 3.1) * 0.35 : 0;
    sprites.current.forEach((s, i) => {
      if (!s) return;
      s.visible = on;
      if (!on) return;
      const u = (t * 0.3 + i / notes.length) % 1;
      s.position.set(-0.07 + Math.sin(u * 5 + i * 2.1) * 0.07 + i * 0.03, 0.2 + u * 0.75, 0.06);
      s.scale.setScalar(0.14 + u * 0.08);
      notes[i].opacity = Math.sin(u * Math.PI) * 0.95;
    });
  });

  const toggle = (group: Group) => {
    const app = useApp.getState();
    const on = !app.radio;
    app.setRadio(on);
    say(group, !on ? '📻 Tắt radio' : !stage.flags.radio ? '📻 Lúc ngồi máy hay đọc sách sẽ mở' : app.sound ? '📻 Bật radio' : '📻 Bật 🔊 để nghe nhạc', 0.55);
  };

  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <Tap onTap={toggle} motion="bounce" hit={{ a: [0.4, 0.34, 0.2], p: [0, 0.15, 0] }}>
        <RBox a={[0.32, 0.18, 0.11, 0.035]} p={[0, 0.09, 0]} c="#e76f51" o={O} />
        <Cyl a={[0.058, 0.058, 0.012]} p={[-0.075, 0.09, 0.056]} r={[Math.PI / 2, 0, 0]} c="#2c2f3a" cast={false} />
        <Cyl a={[0.03, 0.03, 0.014]} p={[-0.075, 0.09, 0.057]} r={[Math.PI / 2, 0, 0]} c="#4a4f5e" cast={false} />
        <Box a={[0.11, 0.04, 0.01]} p={[0.075, 0.122, 0.056]} mat={dial} cast={false} />
        <Box a={[0.006, 0.04, 0.012]} p={[0.09, 0.122, 0.057]} c="#e63946" cast={false} />
        <Cyl a={[0.018, 0.018, 0.02]} p={[0.045, 0.06, 0.06]} r={[Math.PI / 2, 0, 0]} c="#ffe8d6" cast={false} />
        <Cyl a={[0.018, 0.018, 0.02]} p={[0.105, 0.06, 0.06]} r={[Math.PI / 2, 0, 0]} c="#ffe8d6" cast={false} />
        <Cyl a={[0.006, 0.006, 0.3]} p={[0.165, 0.3, -0.03]} r={[0, 0, -0.32]} c="#9aa1ab" />
        <Cyl a={[0.012, 0.012, 0.012]} p={[0.212, 0.443, -0.03]} c="#9aa1ab" cast={false} />
      </Tap>
      {notes.map((m, i) => (
        <sprite
          key={i}
          ref={(s) => {
            sprites.current[i] = s;
          }}
          material={m}
          visible={false}
        />
      ))}
    </group>
  );
}

const PAGE_W = 256;
const PAGE_H = 352;
const RED = '#d62828';
const NAVY = '#1d3557';

/** Vẽ một tờ lịch blốc: tháng năm ở trên, ngày dương thật to, thứ, rồi ngày âm và năm can chi. */
function drawPage(ctx: CanvasRenderingContext2D, page: CalendarPage): void {
  const ink = page.red ? RED : NAVY;
  ctx.fillStyle = '#fffdf5';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, PAGE_W, 46);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(page.head, PAGE_W / 2, 33);
  ctx.fillStyle = ink;
  ctx.font = 'bold 150px sans-serif';
  ctx.fillText(String(page.day), PAGE_W / 2, 182);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(page.weekday, PAGE_W / 2, 222);
  ctx.fillStyle = '#d9d2bd';
  ctx.fillRect(18, 238, PAGE_W - 36, 3);
  // Phần âm lịch: ngày âm to bên trái, tháng và năm bên phải.
  ctx.fillStyle = NAVY;
  ctx.font = 'bold 62px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(String(page.lunarDay), 20, 304);
  const [month, year] = page.lunarLine.split(' · ');
  const x = 20 + ctx.measureText(String(page.lunarDay)).width + 12;
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText(month, x, 276);
  ctx.font = '19px sans-serif';
  ctx.fillStyle = '#5c677d';
  ctx.fillText(year ?? '', x, 302);
  if (page.note) {
    ctx.textAlign = 'center';
    ctx.fillStyle = RED;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(page.note, PAGE_W / 2, 338, PAGE_W - 20);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9aa1ab';
    ctx.font = '17px sans-serif';
    ctx.fillText('ÂM LỊCH', PAGE_W / 2, 338);
  }
}

/** Lịch blốc treo tường: mỗi ngày một tờ, đúng ngày dương và ngày âm của giờ đang xem. Mặt hướng +z. */
export function WallCalendar({ p, r }: { p: V3; r?: V3 }) {
  const paper = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { ctx: canvas.getContext('2d'), tex, mat: toonMat('#ffffff', { map: tex }) };
  }, []);
  useEffect(() => () => paper.tex.dispose(), [paper]);
  const shown = useRef(NaN);

  useFrame(() => {
    const day = hanoi(simNow()).dayIndex;
    if (day === shown.current || !paper.ctx) return;
    shown.current = day;
    drawPage(paper.ctx, calendarPage(day));
    paper.tex.needsUpdate = true;
  });

  const read = (group: Group) => {
    const day = hanoi(simNow()).dayIndex;
    const page = calendarPage(day);
    say(group, page.note ? `🗓️ ${page.note}` : `🗓️ Hôm nay ${lunarLabel(solarToLunar(day))} âm lịch`, 0.5);
  };

  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <Tap onTap={read} motion="shake">
        <RBox a={[0.5, 0.74, 0.03, 0.012]} c="#c1121f" o={O} cast={false} />
        <mesh position={[0, -0.035, 0.018]} material={paper.mat}>
          <planeGeometry args={[0.44, 0.605]} />
        </mesh>
        <Box a={[0.46, 0.05, 0.02]} p={[0, 0.325, 0.02]} c="#adb5bd" cast={false} />
        <Cyl a={[0.012, 0.012, 0.03]} p={[0, 0.4, 0]} r={[Math.PI / 2, 0, 0]} c="#6c757d" cast={false} />
      </Tap>
    </group>
  );
}
