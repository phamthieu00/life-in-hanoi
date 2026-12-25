import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useApp } from '../core/clock';
import { useFireworks, useSeason } from '../sets/Seasonal';
import { Ball, Box, Cone, Cyl, G, bake, canvasTex, toonMat, vcMat, type BakePart, type V3 } from '../toon/toon';
import { BRIDGE_ROW, ROAD_HALF, XS, ZS } from './roadGraph';
import { htmlPortal } from '../ui/portal';

const SIDE = ROAD_HALF + 2.4;
const HG = { x: (XS[9] + XS[10]) / 2, z: (ZS[3] + ZS[5]) / 2, w: XS[10] - XS[9] - 2 * SIDE };
const HT = { x: (XS[2] + XS[5]) / 2, z: (ZS[0] + ZS[2]) / 2, w: XS[5] - XS[2] - 2 * SIDE };
const FLAG = { x: (XS[7] + XS[8]) / 2, z: (ZS[3] + ZS[4]) / 2 };
const BRIDGE = { x0: XS[12], x1: 800, z: ZS[BRIDGE_ROW] };

function Label({ p, text }: { p: V3; text: string }) {
  const overview = useApp((s) => s.overview);
  if (!overview) return null;
  return (
    <Html portal={htmlPortal} position={p} center zIndexRange={[10, 0]}>
      <div className="map-label">{text}</div>
    </Html>
  );
}

/** Tháp Rùa giữa Hồ Gươm. `p`, `s`: đặt lại ở cảnh khác, thu nhỏ cho hợp tầm nhìn. */
export function ThapRua({ p = [HG.x, 0, HG.z + 34], s = 1 }: { p?: V3; s?: number }) {
  const stone = '#cdbb9c';
  return (
    <group position={p} scale={s}>
      <Cyl a={[11, 12, 0.8]} p={[0, 0.4, 0]} c="#8fbf6a" seg={20} />
      <Box a={[9, 4.6, 6.4]} p={[0, 3.1, 0]} c={stone} />
      {[-2.9, 0, 2.9].map((x) => (
        <Box key={x} a={[1.5, 2.8, 6.5]} p={[x, 2.4, 0]} c="#3b3340" />
      ))}
      <Box a={[9.6, 0.5, 7]} p={[0, 5.6, 0]} c="#b8a585" />
      <Box a={[6.6, 3.4, 4.6]} p={[0, 7.5, 0]} c={stone} />
      {[-1.6, 1.6].map((x) => (
        <Box key={x} a={[1.2, 2.0, 4.7]} p={[x, 7.1, 0]} c="#3b3340" />
      ))}
      <Box a={[7.2, 0.5, 5.2]} p={[0, 9.4, 0]} c="#b8a585" />
      <Box a={[3.4, 2.4, 2.8]} p={[0, 10.8, 0]} c={stone} />
      <Cone a={[2.8, 1.6]} p={[0, 12.8, 0]} r={[0, Math.PI / 4, 0]} c="#9a8468" seg={4} />
      <Ball a={1.6} p={[6.5, 1.6, 3]} c="#5fb85a" />
      <Ball a={1.3} p={[-7, 1.4, -2]} c="#4ea651" />
    </group>
  );
}

/** Cầu Thê Húc đỏ dẫn ra đền Ngọc Sơn. */
export function TheHuc({ p = [HG.x - 4, 0, HG.z - 66], s = 1 }: { p?: V3; s?: number }) {
  const arc = useMemo(() => {
    const parts: BakePart[] = [];
    const L = 30;
    const n = 12;
    for (let i = 0; i < n; i++) {
      const u0 = i / n;
      const u1 = (i + 1) / n;
      const x0 = u0 * L;
      const x1 = u1 * L;
      const y0 = Math.sin(u0 * Math.PI) * 3.2 + 0.5;
      const y1 = Math.sin(u1 * Math.PI) * 3.2 + 0.5;
      const len = Math.hypot(x1 - x0, y1 - y0);
      const ang = Math.atan2(y1 - y0, x1 - x0);
      parts.push({ g: G.box(len + 0.1, 0.3, 3.2), c: '#d62828', p: [(x0 + x1) / 2, (y0 + y1) / 2, 0], r: [0, 0, ang] });
      for (const z of [-1.5, 1.5]) {
        parts.push({ g: G.box(len + 0.1, 0.16, 0.16), c: '#e63946', p: [(x0 + x1) / 2, (y0 + y1) / 2 + 1.3, z], r: [0, 0, ang] });
        parts.push({ g: G.box(0.16, 1.3, 0.16), c: '#e63946', p: [x0, y0 + 0.65, z] });
      }
    }
    return bake(parts);
  }, []);
  return (
    <group position={p} scale={s}>
      <mesh geometry={arc} material={vcMat} position={[9, 0, 0]} castShadow />
      <group>
        <Cyl a={[13, 14, 0.8]} p={[0, 0.4, 0]} c="#8fbf6a" seg={20} />
        <Box a={[9, 3.6, 7]} p={[-1, 2.6, 0]} c="#f1e3c6" />
        <Cone a={[7.6, 2.6]} p={[-1, 5.7, 0]} r={[0, Math.PI / 4, 0]} c="#b5533c" seg={4} />
        <Box a={[3, 2.2, 0.3]} p={[-1, 1.9, 3.55]} c="#7a2e1f" />
        <Ball a={2.6} p={[-7.5, 3, 4]} c="#4ea651" />
        <Ball a={2.2} p={[5, 2.6, -5]} c="#5fb85a" />
        <Ball a={2.0} p={[-6, 2.4, -6]} c="#74c365" />
      </group>
    </group>
  );
}

/** Cột cờ Hà Nội. */
function CotCo() {
  const flag = useRef<THREE.Mesh>(null);
  const tex = useMemo(
    () =>
      canvasTex(192, 128, (ctx, w, h) => {
        ctx.fillStyle = '#da251d';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ffff00';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? 38 : 15;
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          ctx.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
      }),
    [],
  );
  const mat = useMemo(() => toonMat('#ffffff', { map: tex, double: true }), [tex]);
  useFrame((state) => {
    flag.current!.rotation.y = Math.sin(state.clock.elapsedTime * 1.4) * 0.25;
  });
  const brick = '#a8a29a';
  return (
    <group position={[FLAG.x, 0, FLAG.z]}>
      <Box a={[38, 4, 38]} p={[0, 2, 0]} c={brick} />
      <Box a={[28, 4, 28]} p={[0, 6, 0]} c="#b3ada4" />
      <Box a={[18, 4.5, 18]} p={[0, 10.2, 0]} c={brick} />
      <Box a={[5, 3, 0.4]} p={[0, 1.6, 19.1]} c="#4a4038" />
      <Cyl a={[3.6, 4.6, 26]} p={[0, 25.5, 0]} c="#b3ada4" seg={8} />
      <Cyl a={[4.4, 4.4, 1]} p={[0, 38.8, 0]} c={brick} seg={8} />
      <Cyl a={[2.6, 3.0, 4]} p={[0, 41.3, 0]} c="#b3ada4" seg={8} />
      <Cyl a={[0.22, 0.22, 14]} p={[0, 50, 0]} c="#6b6f7a" />
      <group position={[0, 54, 0]}>
        <mesh ref={flag} material={mat} position={[0, 0, 0]}>
          <planeGeometry args={[9, 6]} />
        </mesh>
      </group>
      <Label p={[0, 66, 0]} text="Cột cờ Hà Nội" />
    </group>
  );
}

/** Cầu Long Biên: giàn thép hình răng cưa hai bên. */
function LongBien() {
  const truss = useMemo(() => {
    const parts: BakePart[] = [];
    const steel = '#6f6a63';
    const L = BRIDGE.x1 - BRIDGE.x0;
    const bar = (x0: number, y0: number, x1: number, y1: number, z: number, t = 0.5) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      parts.push({ g: G.box(len, t, t), c: steel, p: [(x0 + x1) / 2, (y0 + y1) / 2, z], r: [0, 0, Math.atan2(y1 - y0, x1 - x0)] });
    };
    const humps = 5;
    const span = L / humps;
    for (const z of [-(ROAD_HALF + 0.9), ROAD_HALF + 0.9]) {
      bar(0, 0.5, L, 0.5, z, 0.7);
      for (let h = 0; h < humps; h++) {
        const x = h * span;
        const peak = h % 2 === 0 ? 13 : 9;
        bar(x, 0.5, x + span / 2, peak, z);
        bar(x + span / 2, peak, x + span, 0.5, z);
        for (let q = 1; q < 6; q++) {
          const u = q / 6;
          const top = u < 0.5 ? u * 2 * peak : (1 - u) * 2 * peak;
          bar(x + u * span, 0.5, x + u * span, Math.max(0.6, top), z, 0.3);
        }
      }
    }
    for (let h = 0; h <= humps; h++) {
      parts.push({ g: G.box(5, 3, ROAD_HALF * 2 + 6), c: '#8b8378', p: [h * span, -1.2, 0] });
    }
    parts.push({ g: G.box(L, 0.5, ROAD_HALF * 2 + 2.4), c: '#5d5952', p: [L / 2, -0.14, 0] });
    return bake(parts);
  }, []);
  return (
    <group position={[BRIDGE.x0, 0, BRIDGE.z]}>
      <mesh geometry={truss} material={vcMat} castShadow />
      <Label p={[75, 24, 0]} text="Cầu Long Biên" />
      <Label p={[75, 4, 260]} text="Sông Hồng" />
    </group>
  );
}

const SWAN = (() => {
  let geo: THREE.BufferGeometry | null = null;
  return () => {
    geo ??= bake([
      { g: G.ball(1.5, 12, 8), c: '#ffffff', p: [0, 0.8, 0], s: [1, 0.6, 1.5] },
      { g: G.cyl(0.28, 0.34, 2.2, 8), c: '#ffffff', p: [0, 2.0, 1.6], r: [0.35, 0, 0] },
      { g: G.ball(0.5, 10, 8), c: '#ffffff', p: [0, 3.1, 2.1] },
      { g: G.cone(0.22, 0.7, 6), c: '#ff9f1c', p: [0, 3.0, 2.7], r: [Math.PI / 2, 0, 0] },
      { g: G.box(1.6, 0.12, 1.8), c: '#ff8fab', p: [0, 2.3, -0.4] },
      { g: G.cyl(0.06, 0.06, 1.5, 6), c: '#c9ced6', p: [0.7, 1.6, -1.1] },
      { g: G.cyl(0.06, 0.06, 1.5, 6), c: '#c9ced6', p: [-0.7, 1.6, -1.1] },
    ]);
    return geo;
  };
})();

/** Thuyền thiên nga đạp vịt trên Hồ Tây và chùa Trấn Quốc. */
function HoTay() {
  const swans = useRef<THREE.Group>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    swans.current!.children.forEach((s, i) => {
      const a = t * 0.05 * (i % 2 ? 1 : -1) + i * 1.3;
      const r = 28 + i * 13;
      s.position.set(Math.cos(a) * r * 1.6 - 20, 0.1 + Math.sin(t * 2 + i) * 0.12, Math.sin(a) * r * 0.7);
      s.rotation.y = -a + (i % 2 ? Math.PI : 0);
    });
  });
  const px = HT.x + HT.w / 2 - 30;
  return (
    <group position={[HT.x, 0, HT.z]}>
      <group ref={swans}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} geometry={SWAN()} material={vcMat} castShadow />
        ))}
      </group>
      <group position={[px - HT.x, 0, 30]}>
        <Cyl a={[16, 17, 0.8]} p={[0, 0.4, 0]} c="#8fbf6a" seg={20} />
        {Array.from({ length: 8 }, (_, i) => (
          <group key={i} position={[0, 1.2 + i * 2.1, 0]}>
            <Cyl a={[3.6 - i * 0.33, 3.8 - i * 0.33, 1.5]} c="#b23a2e" seg={6} />
            <Cyl a={[4.3 - i * 0.36, 4.5 - i * 0.36, 0.35]} p={[0, 0.9, 0]} c="#e8dcc0" seg={6} />
          </group>
        ))}
        <Cone a={[1.0, 2.4]} p={[0, 19.2, 0]} c="#e0b84a" seg={6} />
        <Ball a={2.6} p={[8, 3, 5]} c="#4ea651" />
        <Ball a={2.2} p={[-8, 2.6, -4]} c="#5fb85a" />
        <Box a={[7, 3, 5]} p={[-7, 2.2, 6]} c="#f1e3c6" />
        <Cone a={[5.6, 2]} p={[-7, 4.7, 6]} r={[0, Math.PI / 4, 0]} c="#b5533c" seg={4} />
      </group>
      <Label p={[-30, 14, -10]} text="Hồ Tây" />
    </group>
  );
}

const SEASON_ICON = { noel: '🎄', tet: '🌸', trungthu: '🏮', cohoa: '🚩' };

/** Nhãn Hồ Gươm đổi theo mùa: giữa hồ có cây thông Noel / cây đào Tết, giao thừa thì bắn pháo hoa. */
function HoGuomLabel() {
  const season = useSeason();
  const fireworks = useFireworks();
  const text = fireworks ? `🎆 Hồ Gươm · ${fireworks.greeting}` : season ? `${SEASON_ICON[season]} Hồ Gươm` : 'Hồ Gươm';
  return <Label p={[HG.x, 26, HG.z]} text={text} />;
}

export function Landmarks() {
  return (
    <group>
      <ThapRua />
      <TheHuc />
      <CotCo />
      <LongBien />
      <HoTay />
      <HoGuomLabel />
    </group>
  );
}
