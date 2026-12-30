import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group, PointLight } from 'three';
import { Cat } from '../character/Cat';
import { env } from '../core/env';
import { stage } from '../core/stage';
import { terms } from '../terminal/engine';
import { Ball, Box, Cone, Cyl, Dome, RBox, newToon, type V3 } from '../toon/toon';
import {
  Blinker,
  Bowl,
  CeilingLamp,
  Chair,
  Desk,
  Keyboard,
  Laptop,
  Monitor,
  Mug,
  O,
  Plant,
  Poster,
  Rug,
  ServerRack,
  Shelf,
  Shell,
  Steam,
  WindowPane,
  floorTex,
  type CamDef,
  type SpotDef,
} from './common';
import { LunchBox, RiceMeal } from './Meals';
import { Radio, WallCalendar } from './RoomExtras';
import { Fireworks } from '../world/Fireworks';
import { RoomSeason, useFireworks, useSeason } from './Seasonal';

const W = 7.4;
const D = 5.6;

export const ROOM_SPOTS: Record<string, SpotDef> = {
  bed: { p: [0.2, 0.65, -2.15], ry: -Math.PI / 2, lie: true, bubble: [1.5, 1.2, 0.2] },
  bedside: { p: [0.7, 0, -1.05], ry: 0.5 },
  bedLounge: { p: [1.0, 0, -2.45], ry: 0, seat: 0.58 },
  desk: { p: [-2.4, 0, 0.8], ry: -Math.PI / 2, seat: 0.55, alt: 0.7 },
  sink: { p: [3.2, 0, -1.75], ry: Math.PI - 0.45 },
  stove: { p: [2.55, 0, -1.75], ry: Math.PI + 0.3 },
  kitchen: { p: [2.0, 0, -1.6], ry: 0.55 },
  plant: { p: [-1.25, 0, 2.35], ry: -Math.PI / 2 },
  cat: { p: [2.05, 0, 0.9], ry: -Math.PI / 2 },
  floorTable: { p: [0.4, 0, 0.25], ry: 0, seat: 0.2 },
  window: { p: [0.25, 0, -1.1], ry: Math.PI - 0.35 },
};

export const ROOM_CAM: CamDef = { focus: [0, 1.0, -0.3], pos: [7.0, 6.0, 8.0] };

const CAT_SPOTS: V3[] = [
  [0.9, 0, 0.6],
  [2.7, 0, 1.7],
  [-1.5, 0, 1.3],
  [1.2, 0.48, -1.85],
  [-0.2, 0, -0.9],
];
const PET_SPOT: V3 = [1.4, 0, 0.9];

const STRING_COLORS = ['#ffd166', '#ff8fab', '#80ed99', '#79c0ff'];

export function RoomSet() {
  const floor = useMemo(() => floorTex('wood', '#e3b98a', '#c99a68', [4, 3]), []);
  const petting = useRef(false);
  const screenOff = useRef(false);
  const cooking = useRef(false);
  const eating = useRef(false);
  const blanket = useRef<Group>(null);
  const folded = useRef<Group>(null);
  const lapTop = useRef<Group>(null);
  const bowl = useRef<Group>(null);
  const rice = useRef<Group>(null);
  const lunchBox = useRef<Group>(null);
  const chair = useRef<Group>(null);
  const glow = useRef<PointLight>(null);
  const bulbs = useMemo(() => STRING_COLORS.map((c) => newToon(c, { e: c, ei: 0 })), []);
  const term = terms.home;
  const season = useSeason();
  const fireworks = useFireworks();

  useFrame((state) => {
    const f = stage.flags;
    petting.current = f.petting;
    screenOff.current = f.asleep;
    cooking.current = f.cooking;
    eating.current = f.eating;
    blanket.current!.visible = f.asleep;
    folded.current!.visible = !f.asleep;
    lapTop.current!.visible = f.lounging;
    bowl.current!.visible = f.eating && f.noodles;
    rice.current!.visible = f.eating && !f.noodles;
    lunchBox.current!.visible = f.packing;
    const lit = env.lampsOn && !f.asleep;
    bulbs.forEach((m, i) => {
      m.emissiveIntensity = lit ? 1.6 + Math.sin(state.clock.elapsedTime * 2 + i * 1.7) * 0.7 : 0.05;
    });
    glow.current!.intensity = f.asleep ? 0 : 1.2 + env.night * 2.2;
    const target = stage.heroSpot === 'desk' ? stage.heroYaw : -Math.PI / 2;
    chair.current!.rotation.y += (target - chair.current!.rotation.y) * 0.2;
  });

  const lampPower = () => (env.lampsOn && !stage.flags.asleep ? 1 : 0);

  return (
    <Shell w={W} d={D} floor={floor} wall="#fdf1dc" dado="#bfe3d0">
      <Blinker />

      {/* Giường dọc tường sau */}
      <RBox a={[2.25, 0.3, 1.28, 0.06]} p={[0.9, 0.2, -2.15]} c="#c89f72" o={O} />
      <RBox a={[2.12, 0.18, 1.16, 0.07]} p={[0.9, 0.4, -2.15]} c="#ffffff" o={O} />
      <RBox a={[0.12, 0.95, 1.28, 0.05]} p={[2.03, 0.6, -2.15]} c="#c89f72" o={O} />
      <RBox a={[0.46, 0.13, 0.72, 0.06]} p={[1.66, 0.55, -2.15]} c="#ffe5ec" o={O} />
      <group ref={blanket}>
        <RBox a={[1.32, 0.26, 1.14, 0.1]} p={[0.74, 0.66, -2.15]} c="#7aa2f7" o={O} />
        <RBox a={[0.2, 0.27, 1.15, 0.08]} p={[1.36, 0.66, -2.15]} c="#c0d4ff" />
      </group>
      <group ref={folded}>
        <RBox a={[0.5, 0.2, 1.05, 0.08]} p={[0.12, 0.59, -2.15]} c="#7aa2f7" o={O} />
      </group>
      <group ref={lapTop} visible={false}>
        <Laptop p={[1.0, 0.7, -2.0]} r={[0, Math.PI, 0]} />
      </group>
      <WindowPane p={[0.9, 1.95, -2.78]} size={[1.7, 1.1]} curtain="#ffc8dd" />
      <WallCalendar p={[-0.45, 2.0, -2.77]} />
      {/* Pháo hoa ở xa, thu nhỏ vừa khung cửa sổ và ép dẹt sát mặt kính. */}
      {fireworks && <Fireworks p={[0.9, 1.42, -2.72]} s={[0.0045, 0.0055, 0.00005]} point={2.5} />}

      {/* Bàn máy tính dọc tường trái */}
      <group position={[-3.15, 0, 0.5]} rotation={[0, Math.PI / 2, 0]}>
        <Desk />
        <Monitor p={[-0.3, 0.74, -0.2]} term={term} kind="term" off={screenOff} />
        <Monitor p={[0.7, 0.74, -0.14]} r={[0, -0.42, 0]} size={[0.8, 0.5]} term={term} kind="dash" off={screenOff} />
        <Keyboard p={[-0.3, 0.755, 0.2]} />
        <Mug p={[0.42, 0.74, 0.28]} c="#ffd166" />
        <group position={[-0.98, 0.74, -0.15]}>
          <Cyl a={[0.1, 0.12, 0.03]} p={[0, 0.015, 0]} c="#2c2f3a" />
          <Cyl a={[0.015, 0.015, 0.4]} p={[0, 0.2, 0]} c="#2c2f3a" />
          <Cone a={[0.13, 0.16]} p={[0.04, 0.42, 0.04]} r={[0.5, 0, -0.4]} c="#ff7b7b" o={0.014} />
        </group>
        <group position={[1.0, 0.74, 0.05]} scale={0.42}>
          <ServerRack p={[0, 0, 0]} units={4} />
        </group>
        <pointLight ref={glow} position={[-0.3, 1.2, 0.5]} color="#9bd4ff" intensity={1} distance={4} decay={1.8} />
      </group>
      <group ref={chair} position={[-2.4, 0, 0.8]} rotation={[0, -Math.PI / 2, 0]}>
        <Chair p={[0, 0, 0]} c="#ff9f6e" />
      </group>
      <Shelf p={[-3.69, 1.9, 0.9]} r={[0, Math.PI / 2, 0]} w={1.6} items={9} />
      <Poster
        p={[-3.69, 2.05, -1.35]}
        r={[0, Math.PI / 2, 0]}
        size={[1.0, 1.25]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = '#161a2b';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#7ee787';
          ctx.font = 'bold 19px monospace';
          ctx.fillText('$ kubectl get life', 14, 60);
          ctx.fillStyle = '#d7dde8';
          ctx.font = '17px monospace';
          ctx.fillText('No resources found', 14, 100);
          ctx.fillText('in default namespace.', 14, 124);
          ctx.fillStyle = '#ffd866';
          ctx.font = 'bold 60px sans-serif';
          ctx.fillText('☸', w / 2 - 30, 230);
          ctx.fillStyle = '#6f7b91';
          ctx.font = '15px monospace';
          ctx.fillText('# vẫn chạy được là được', 14, 290);
        }}
      />

      {/* Tủ quần áo, cây, đèn đứng, điều hoà */}
      <RBox a={[1.2, 2.2, 0.62, 0.06]} p={[-2.9, 1.1, -2.45]} c="#f2dfc0" o={O} />
      <Box a={[0.02, 2.0, 0.02]} p={[-2.9, 1.1, -2.13]} c="#c9b08a" cast={false} />
      <Ball a={0.035} p={[-3.0, 1.1, -2.12]} c="#8d6e63" cast={false} />
      <Ball a={0.035} p={[-2.8, 1.1, -2.12]} c="#8d6e63" cast={false} />
      {/* Mùa Noel / Tết: cây thông hoặc cành đào đứng thay chậu cây này. */}
      {season !== 'noel' && season !== 'tet' && <Plant p={[-1.85, 0, -2.4]} kind="tall" s={1.25} pot="#f4a261" />}
      <RoomSeason season={season} />
      <Cyl a={[0.2, 0.22, 0.04]} p={[-0.85, 0.02, -2.4]} c="#2c2f3a" />
      <Cyl a={[0.02, 0.02, 1.75]} p={[-0.85, 0.9, -2.4]} c="#2c2f3a" />
      <CeilingLamp p={[-0.85, 1.85, -2.4]} power={lampPower} strength={5.5} shade="#ffd166" off={[0.7, 0.25, 1.3]} />
      <RBox a={[1.05, 0.3, 0.26, 0.06]} p={[-1.55, 2.8, -2.66]} c="#ffffff" o={O} />
      <Box a={[0.9, 0.03, 0.02]} p={[-1.55, 2.7, -2.52]} c="#cfd5de" cast={false} />

      {/* Dây đèn nháy dọc tường sau */}
      {Array.from({ length: 13 }, (_, i) => {
        const u = i / 12;
        return <Ball key={i} a={0.05} p={[-3.4 + u * 6.8, 3.12 - Math.sin(u * Math.PI * 3) ** 2 * 0.16, -2.74]} mat={bulbs[i % bulbs.length]} cast={false} />;
      })}

      {/* Bếp nhỏ ở góc phải */}
      <RBox a={[1.6, 0.86, 0.72, 0.04]} p={[2.9, 0.43, -2.42]} c="#ffffff" o={O} />
      <RBox a={[1.66, 0.06, 0.76, 0.02]} p={[2.9, 0.89, -2.42]} c="#c89f72" o={O} />
      <Box a={[0.02, 0.6, 0.01]} p={[2.9, 0.45, -2.055]} c="#d9dde3" cast={false} />
      <Cyl a={[0.2, 0.2, 0.02]} p={[2.55, 0.93, -2.42]} c="#2c2f3a" />
      <Cyl a={[0.18, 0.17, 0.17]} p={[2.55, 1.03, -2.42]} c="#c9ced6" o={0.014} />
      <Cyl a={[0.165, 0.165, 0.01]} p={[2.55, 1.11, -2.42]} c="#e9b872" />
      <Steam p={[2.55, 1.15, -2.42]} s={1.5} on={cooking} />
      <RBox a={[0.5, 0.03, 0.4, 0.01]} p={[3.27, 0.925, -2.42]} c="#b9c0ca" />
      <Cyl a={[0.02, 0.02, 0.26]} p={[3.27, 1.05, -2.66]} c="#9aa1ab" />
      <Cyl a={[0.018, 0.018, 0.14]} p={[3.27, 1.17, -2.6]} r={[Math.PI / 2, 0, 0]} c="#9aa1ab" />
      <Ball a={0.15} p={[2.95, 1.03, -2.62]} s={[1, 0.85, 1]} c="#ffffff" o={0.014} />
      <RBox a={[1.6, 0.6, 0.36, 0.04]} p={[2.9, 2.25, -2.6]} c="#bfe3d0" o={O} />
      <Box a={[0.02, 0.5, 0.01]} p={[2.9, 2.25, -2.415]} c="#8fc7ad" cast={false} />
      <Poster
        p={[3.27, 1.52, -2.78]}
        size={[0.5, 0.55]}
        frame="#ffffff"
        draw={(ctx, w, h) => {
          const g = ctx.createLinearGradient(0, 0, w, h);
          g.addColorStop(0, '#d9f1ff');
          g.addColorStop(1, '#f6fbff');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(30, h - 30);
          ctx.lineTo(90, 40);
          ctx.stroke();
        }}
      />

      {/* Thảm, bàn thấp, đệm ngồi */}
      <Rug p={[0.5, 0, 0.75]} r={1.4} />
      <RBox a={[1.0, 0.06, 0.6, 0.025]} p={[0.4, 0.33, 0.98]} c="#e8c9a1" o={O} />
      {[
        [-0.4, -0.22],
        [0.4, -0.22],
        [-0.4, 0.22],
        [0.4, 0.22],
      ].map(([x, z], i) => (
        <Cyl key={i} a={[0.03, 0.025, 0.3]} p={[0.4 + x, 0.15, 0.98 + z]} c="#c89f72" />
      ))}
      <Cyl a={[0.32, 0.34, 0.1]} p={[0.4, 0.05, 0.25]} c="#ffafcc" o={O} seg={20} />
      <group ref={bowl} visible={false}>
        <Bowl p={[0.4, 0.36, 0.82]} />
      </group>
      <group ref={rice} visible={false}>
        <RiceMeal p={[0.4, 0.36, 0.82]} />
      </group>
      <Steam p={[0.4, 0.5, 0.82]} on={eating} />
      {/* Hộp cơm trên bếp, lúc chuẩn bị mang đi làm */}
      <group ref={lunchBox} visible={false}>
        <LunchBox p={[2.9, 0.92, -2.2]} />
      </group>
      <Mug p={[0.75, 0.36, 1.05]} c="#bde0fe" drink="#d9a441" />
      <Radio p={[0.02, 0.36, 1.13]} r={[0, 0.55, 0]} />

      {/* Cây to, kệ giày, mũ bảo hiểm, ba lô */}
      <Plant p={[-2.15, 0, 2.45]} kind="monstera" s={1.5} pot="#e76f51" />
      <Plant p={[-3.3, 0, 2.4]} kind="cactus" s={1.1} pot="#ffd166" />
      <RBox a={[0.95, 0.5, 0.36, 0.03]} p={[3.1, 0.25, 2.35]} c="#c89f72" o={O} />
      <RBox a={[0.22, 0.1, 0.26, 0.04]} p={[2.85, 0.56, 2.35]} c="#fafafa" o={0.012} />
      <RBox a={[0.22, 0.1, 0.26, 0.04]} p={[3.1, 0.56, 2.35]} c="#ef476f" o={0.012} />
      <Dome a={[0.2, Math.PI * 0.55]} p={[3.38, 0.5, 2.35]} c="#f5f5f5" o={0.014} />
      <RBox a={[0.36, 0.42, 0.2, 0.07]} p={[-3.3, 0.21, 1.9]} c="#ffb703" o={O} />

      <Cat spots={CAT_SPOTS} petSpot={PET_SPOT} petting={petting} />
    </Shell>
  );
}
