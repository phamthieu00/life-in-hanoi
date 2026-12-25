import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { audio } from '../audio/engine';
import { NPC_LOOKS, makeCtl, type CharCtl } from '../character/Character';
import type { PoseName } from '../character/poses';
import { env } from '../core/env';
import { stage } from '../core/stage';
import { Ball, Box, Cone, Cyl, RBox, canvasTex, toonMat, type V3 } from '../toon/toon';
import { CeilingLamp, O, Poster, Shell, Talker, WallClock, WindowPane, floorTex, type CamDef, type SpotDef } from './common';
import { HIT_S, NET_Y, facing, player, shuttle } from './rally';

const W = 13;
const D = 8.4;

/** Nhân vật chính là người số 0 của trận đấu, các bạn còn lại là 1 – 3. */
export const COURT_SPOTS: Record<string, SpotDef> = {
  play: {
    p: [-2.7, 0, 1.15],
    ry: Math.PI / 2,
    move: (t) => {
      const s = player(0, t);
      return { p: [s.x, 0, s.z], ry: facing(0), swing: s.swing, pace: s.pace };
    },
  },
  warm: { p: [-1.6, 0, 0.6], ry: 0.4 },
  bench: { p: [-1.1, 0, -3.45], ry: 0.15, seat: 0.5 },
};

export const COURT_CAM: CamDef = { focus: [0, 0.9, -0.4], pos: [3.6, 6.2, 10.6], follow: 0.12 };

/** Lúc nghỉ: hai bạn ngồi ghế dài, một bạn đứng uống nước. */
const REST: { p: V3; ry: number; poses: PoseName[]; prop: Partial<Record<PoseName, 'glass'>> }[] = [
  { p: [-0.2, 0, -3.45], ry: -0.1, poses: ['talk', 'drinkSit'], prop: { drinkSit: 'glass' } },
  { p: [0.7, 0, -3.45], ry: -0.2, poses: ['drinkSit', 'talk'], prop: { drinkSit: 'glass' } },
  { p: [2.0, 0, -2.7], ry: -0.9, poses: ['drinkStand', 'stand'], prop: { drinkStand: 'glass' } },
];
const FRIENDS = [NPC_LOOKS[4], NPC_LOOKS[1], NPC_LOOKS[2]];
const LINES = [
  ['Để tôi, để tôi!', 'Lên lưới đi, sau có tôi'],
  ['Hôm nay bên này thắng chắc', 'Cầu trong nhé! 😎'],
  ['Đánh nhẹ tay thôi', 'Thua đãi nước mía nha 🥤'],
];

const SIGN = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#12355b';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NHÀ THI ĐẤU CẦU GIẤY', w / 2, h / 2 + 14);
};
const SCORE = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#16181f';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.font = 'bold 110px monospace';
  ctx.fillStyle = '#ff6b6b';
  ctx.fillText('19', w * 0.26, h * 0.72);
  ctx.fillStyle = '#7ee787';
  ctx.fillText('20', w * 0.74, h * 0.72);
  ctx.fillStyle = '#ffd866';
  ctx.fillText(':', w / 2, h * 0.66);
};

/** Mặt sân 10 × 5.2 với các vạch. */
function courtMat() {
  const tex = canvasTex(1000, 520, (ctx, w, h) => {
    ctx.fillStyle = '#2f9e6e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    const m = 12;
    ctx.strokeRect(m, m, w - 2 * m, h - 2 * m);
    const line = (x0: number, y0: number, x1: number, y1: number) => {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    };
    for (const y of [48, h - 48]) line(m, y, w - m, y);
    for (const x of [62, w - 62, w / 2 - 150, w / 2 + 150]) line(x, m, x, h - m);
    line(m, h / 2, w / 2 - 150, h / 2);
    line(w / 2 + 150, h / 2, w - m, h / 2);
  });
  tex.anisotropy = 8;
  return toonMat('#ffffff', { map: tex });
}

function netMat() {
  const tex = canvasTex(256, 32, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(30,34,46,0.8)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 6) ctx.strokeRect(x, 0, 6, h);
    for (let y = 0; y <= h; y += 6) ctx.strokeRect(0, y, w, 6);
  });
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
}

function Friend({ i }: { i: number }) {
  const g = useRef<THREE.Group>(null);
  const ctl = useMemo<CharCtl>(() => makeCtl({ phase: 2.3 + i * 3.7, seat: 0.5, mood: 'happy' }), [i]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (stage.flags.rally) {
      const s = player(i + 1, t);
      g.current!.position.set(s.x, 0, s.z);
      g.current!.rotation.y = facing(i + 1);
      ctl.pose = 'racket';
      ctl.prop = 'racket';
      ctl.swing = s.swing;
      ctl.pace = s.pace;
      return;
    }
    const rest = REST[i];
    const pose = rest.poses[Math.floor(t / 8 + i) % rest.poses.length];
    g.current!.position.set(...rest.p);
    g.current!.rotation.y = rest.ry;
    ctl.pose = pose;
    ctl.prop = rest.prop[pose] ?? 'none';
  });
  return (
    <group ref={g}>
      <Talker look={FRIENDS[i]} ctl={ctl} lines={LINES[i]} />
    </group>
  );
}

const ahead = new THREE.Vector3();

function Shuttle() {
  const g = useRef<THREE.Group>(null);
  const last = useRef(0);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const k = Math.floor(t / HIT_S);
    g.current!.visible = stage.flags.rally;
    if (stage.flags.rally && k !== last.current) audio.play('hit');
    last.current = k;
    if (!stage.flags.rally) return;
    // Đầu cầu luôn quay về hướng bay.
    g.current!.position.set(...shuttle(t));
    g.current!.lookAt(ahead.set(...shuttle(t + 0.03)));
  });
  return (
    <group ref={g} visible={false}>
      <Ball a={0.045} p={[0, 0, 0.05]} c="#ffffff" o={0.01} cast={false} />
      <Cone a={[0.085, 0.15]} p={[0, 0, -0.04]} r={[Math.PI / 2, 0, 0]} c="#f8f9fa" o={0.01} />
    </group>
  );
}

/** Nhà thi đấu sáng Chủ nhật: bốn người đánh đôi. */
export function CourtSet() {
  const floor = useMemo(() => floorTex('wood', '#d9a76a', '#c08e52', [6, 5]), []);
  const mats = useMemo(() => ({ court: courtMat(), net: netMat() }), []);
  const lampPower = () => 0.45 + (env.lampsOn ? 0.55 : 0);
  return (
    <Shell w={W} d={D} h={3.9} floor={floor} wall="#e8f1ee" dado="#2a9d8f">
      <CeilingLamp p={[-2.8, 3.3, 0]} power={lampPower} strength={8} shade="#ffffff" color="#f4fbff" />
      <CeilingLamp p={[2.8, 3.3, 0]} power={lampPower} strength={8} shade="#ffffff" color="#f4fbff" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0.35]} material={mats.court} receiveShadow>
        <planeGeometry args={[10, 5.2]} />
      </mesh>

      {/* Lưới */}
      {[-2.35, 3.05].map((z) => (
        <group key={z} position={[0, 0, z]}>
          <Cyl a={[0.035, 0.035, NET_Y + 0.03]} p={[0, NET_Y / 2, 0]} c="#2c2f3a" />
          <Cyl a={[0.2, 0.24, 0.06]} p={[0, 0.03, 0]} c="#2c2f3a" o={O} />
        </group>
      ))}
      <mesh position={[0, NET_Y - 0.28, 0.35]} rotation={[0, Math.PI / 2, 0]} material={mats.net}>
        <planeGeometry args={[5.4, 0.56]} />
      </mesh>
      <Box a={[0.02, 0.05, 5.4]} p={[0, NET_Y, 0.35]} c="#ffffff" cast={false} />

      {[-4.4, -1.6, 4.4].map((x) => (
        <WindowPane key={x} p={[x, 2.75, -D / 2 + 0.05]} size={[1.9, 0.8]} curtain="#bfe3d0" />
      ))}
      <Poster p={[1.4, 3.1, -D / 2 + 0.03]} size={[3.0, 0.55]} frame="#12355b" draw={SIGN} px={640} />
      <Poster p={[1.4, 2.25, -D / 2 + 0.03]} size={[1.3, 0.62]} frame="#2c2f3a" draw={SCORE} glow px={384} />
      <WallClock p={[-W / 2 + 0.05, 2.7, -1.5]} r={[0, Math.PI / 2, 0]} />

      {/* Ghế dài, túi vợt, nước uống, hộp cầu */}
      <RBox a={[3.0, 0.08, 0.5, 0.03]} p={[-0.2, 0.42, -3.5]} c="#c89f72" o={O} />
      {[-1.5, -0.2, 1.1].map((x) => (
        <Box key={x} a={[0.08, 0.38, 0.42]} p={[x, 0.2, -3.5]} c="#454a5a" />
      ))}
      <RBox a={[0.34, 0.95, 0.24, 0.08]} p={[-2.35, 0.5, -3.75]} r={[-0.16, 0, 0.1]} c="#e63946" o={O} />
      <RBox a={[0.32, 0.9, 0.22, 0.08]} p={[-2.8, 0.47, -3.72]} r={[-0.16, 0, -0.06]} c="#3d9bff" o={O} />
      <group position={[3.3, 0, -3.5]}>
        <RBox a={[0.9, 0.5, 0.6, 0.05]} p={[0, 0.25, 0]} c="#48bfe3" o={O} />
        <RBox a={[0.94, 0.1, 0.64, 0.03]} p={[0, 0.55, 0]} c="#ffffff" o={O} />
        {[-0.25, 0, 0.25].map((x) => (
          <group key={x} position={[x, 0.6, 0]}>
            <Cyl a={[0.05, 0.05, 0.2]} p={[0, 0.1, 0]} c="#bfe6ff" opacity={0.8} />
            <Cyl a={[0.025, 0.025, 0.04]} p={[0, 0.22, 0]} c="#3d9bff" />
          </group>
        ))}
      </group>
      {[0, 1, 2].map((i) => (
        <Cyl key={i} a={[0.06, 0.06, 0.42]} p={[1.95 + i * 0.14, 0.21, -3.85]} c={i % 2 ? '#ffd166' : '#06d6a0'} o={0.01} />
      ))}

      {[0, 1, 2].map((i) => (
        <Friend key={i} i={i} />
      ))}
      <Shuttle />
    </Shell>
  );
}
