import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Cat } from '../character/Cat';
import { Character, FAMILY_LOOKS, NPC_LOOKS, makeCtl, type CharCtl, type Look, type Mood, type PropName } from '../character/Character';
import { Motorbike } from '../character/Motorbike';
import type { PoseName } from '../character/poses';
import { ME } from '../config/me';
import { env } from '../core/env';
import { hash2 } from '../core/rng';
import { stage, type QueMode } from '../core/stage';
import { terms } from '../terminal/engine';
import { Ball, Box, Cone, Cyl, RBox, canvasTex, makeInstanced, newToon, toonMat, vcMat, type Inst, type V3 } from '../toon/toon';
import { Fireworks } from '../world/Fireworks';
import { CeilingLamp, Laptop, O, Plant, Poster, Steam, Stool, Talker, WindowPane, floorTex, type CamDef, type SpotDef } from './common';
import { arecaGeo, buffaloGeo, egretsGeo, farKarsts, farmerGeo, fieldTex, hayGeo } from './country';
import { BanhChung, Couplet, KumquatTree, Lantern, MutTray, PeachBlossom, starGeo, useFireworks, useSeason } from './Seasonal';

/** Mặt nền nhà cao hơn sân. */
const FLOOR = 0.18;
const HALF_PI = Math.PI / 2;

/** Cận cảnh nhìn lên trời lúc cả nhà ra sân xem pháo hoa. */
const SKY_CAM: CamDef = { focus: [0.3, 2.75, -4], pos: [1.6, 2.3, 12.6] };

export const QUE_SPOTS: Record<string, SpotDef> = {
  bed: { p: [-4.6, FLOOR + 0.58, -4.05], ry: -HALF_PI, lie: true, bubble: [1.5, 1.2, 0.2] },
  altar: { p: [0, FLOOR, -3.75], ry: Math.PI },
  mat: { p: [2.9, FLOOR, -3.6], ry: 0, seat: 0.2 },
  tea: { p: [-2.4, 0, 0.75], ry: 0, seat: 0.42 },
  fire: { p: [2.15, 0, 2.1], ry: 1.9, seat: 0.42 },
  greet: { p: [-0.3, 0, 1.45], ry: -HALF_PI },
  gate: { p: [5.3, 0, 0.3], ry: 2.35 },
  dog: { p: [0.95, 0, 2.6], ry: -HALF_PI },
  watch: { p: [0.35, 0, 2.3], ry: Math.PI, cam: SKY_CAM },
};

export const QUE_CAM: CamDef = { focus: [-0.2, 1.25, -0.9], pos: [6.6, 4.6, 10.2] };

const DOG_SPOTS: V3[] = [
  [0.5, 0, 3.4],
  [-0.5, 0, 0.3],
  [1.4, 0, 0.7],
  [-4.6, 0, 3.2],
];
const DOG_PET: V3 = [0.02, 0, 2.6];

/** Chỗ và dáng của một người nhà ứng với từng việc cả nhà đang làm; thiếu nghĩa là không có mặt. */
interface Place {
  p: V3;
  ry: number;
  seat?: number;
  /** Nhiều dáng thì thay nhau. */
  poses: PoseName[];
  prop?: Partial<Record<PoseName, PropName>>;
  mood?: Mood;
}
type Places = Partial<Record<QueMode, Place>>;

const EATING: Pick<Place, 'poses' | 'prop' | 'seat' | 'mood'> = { poses: ['eat', 'talk', 'eat'], prop: { eat: 'chopsticks' }, seat: 0.2, mood: 'happy' };
const TEA: Pick<Place, 'poses' | 'prop' | 'seat' | 'mood'> = { poses: ['drinkSit', 'talk', 'sit'], prop: { drinkSit: 'cup' }, seat: 0.42, mood: 'happy' };

const ONG: Places = {
  wrap: { p: [4.05, FLOOR, -2.75], ry: -HALF_PI, seat: 0.2, poses: ['wrap'], mood: 'focus' },
  boil: { p: [3.7, 0, 3.0], ry: -2.85, seat: 0.42, poses: ['sit', 'talk'], mood: 'happy' },
  feast: { p: [4.0, FLOOR, -2.75], ry: -HALF_PI, ...EATING },
  greet: { p: [-3.55, 0, 1.6], ry: HALF_PI, ...TEA },
  tea: { p: [-3.55, 0, 1.6], ry: HALF_PI, ...TEA },
  watch: { p: [-0.75, 0, 2.2], ry: Math.PI - 0.1, poses: ['watch'], mood: 'happy' },
};
const BA: Places = {
  wrap: { p: [1.75, FLOOR, -2.75], ry: HALF_PI, seat: 0.2, poses: ['wrap'], mood: 'happy' },
  boil: { p: [-1.25, 0, 1.6], ry: 1.2, seat: 0.42, poses: ['sit', 'talk'], mood: 'happy' },
  feast: { p: [1.8, FLOOR, -2.75], ry: HALF_PI, ...EATING },
  greet: { p: [-1.25, 0, 1.6], ry: HALF_PI, seat: 0.42, poses: ['talk', 'sit'], mood: 'happy' },
  tea: { p: [-1.25, 0, 1.6], ry: -HALF_PI, ...TEA, poses: ['talk', 'sit', 'drinkSit'] },
  watch: { p: [1.35, 0, 2.5], ry: Math.PI + 0.12, poses: ['watch'], mood: 'happy' },
};
const CHAU: Places = {
  wrap: { p: [2.9, FLOOR, -1.75], ry: Math.PI, seat: 0.2, poses: ['wrap', 'talk'], mood: 'happy' },
  boil: { p: [4.75, 0, 2.55], ry: -2.2, seat: 0.3, poses: ['sit', 'talk'], mood: 'happy' },
  feast: { p: [2.9, FLOOR, -1.8], ry: Math.PI, ...EATING, mood: 'yum' },
  greet: { p: [-1.0, 0, 2.75], ry: 2.65, poses: ['offer', 'stand'], mood: 'happy' },
  tea: { p: [0.5, 0, 0.35], ry: -0.6, poses: ['pet', 'stand', 'stretch'], mood: 'happy' },
  watch: { p: [0.8, 0, 3.25], ry: Math.PI, poses: ['watch', 'stretch'], mood: 'happy' },
};
/** Họ hàng sang chơi, chỉ có lúc tiếp khách ngày Tết. */
const KHACH: Places = {
  greet: { p: [-2.4, 0, 2.5], ry: Math.PI, ...TEA, poses: ['talk', 'drinkSit'] },
};

function Relative({ look, places, phase, scale = 1, lines }: { look: Look; places: Places; phase: number; scale?: number; lines: readonly string[] }) {
  const g = useRef<THREE.Group>(null);
  const ctl = useMemo<CharCtl>(() => makeCtl({ phase }), [phase]);
  useFrame((state) => {
    const place = places[stage.flags.que];
    g.current!.visible = !!place;
    if (!place) return;
    g.current!.position.set(...place.p);
    g.current!.rotation.y = place.ry;
    const pose = place.poses[Math.floor((state.clock.elapsedTime + phase) / 9) % place.poses.length];
    ctl.pose = pose;
    // Người bé hơn thì chỗ ngồi tính theo tỉ lệ của chính nó.
    ctl.seat = (place.seat ?? 0.55) / scale;
    ctl.prop = place.prop?.[pose] ?? 'none';
    ctl.mood = place.mood ?? 'normal';
  });
  return (
    <group ref={g} scale={scale}>
      <Talker look={look} ctl={ctl} lines={lines} />
    </group>
  );
}

/** Mâm cơm tròn: gà luộc, nem rán, canh, rau, bánh chưng và bát đũa. */
function Feast({ p, tet }: { p: V3; tet: boolean }) {
  return (
    <group position={p}>
      <Cyl a={[0.62, 0.6, 0.05]} p={[0, 0.045, 0]} c="#c9ced6" o={O} seg={26} />
      <Cyl a={[0.2, 0.15, 0.04]} p={[0.02, 0.09, 0.02]} c="#ffffff" o={0.012} />
      <Ball a={0.13} p={[0.02, 0.16, 0.02]} s={[1.25, 0.7, 0.9]} c="#f0c04a" o={0.012} />
      <Ball a={0.05} p={[0.17, 0.2, 0.06]} c="#f0c04a" />
      <Cyl a={[0.14, 0.1, 0.03]} p={[-0.32, 0.085, 0.08]} c="#bde0fe" o={0.012} />
      {[0, 1, 2, 3].map((i) => (
        <Cyl key={i} a={[0.025, 0.025, 0.15]} p={[-0.38 + i * 0.045, 0.12, 0.08]} r={[HALF_PI, 0, 0]} c="#c98a3a" />
      ))}
      <Cyl a={[0.13, 0.08, 0.08]} p={[0.32, 0.11, -0.12]} c="#ffffff" o={0.012} />
      <Cyl a={[0.115, 0.115, 0.01]} p={[0.32, 0.148, -0.12]} c="#a3c46c" />
      <Cyl a={[0.12, 0.09, 0.03]} p={[-0.12, 0.085, -0.34]} c="#ffffff" o={0.012} />
      <Ball a={0.07} p={[-0.12, 0.12, -0.34]} s={[1.4, 0.6, 1]} c="#5fae57" />
      {tet ? (
        <BanhChung p={[0.12, 0.07, 0.35]} ry={0.4} />
      ) : (
        <>
          <Cyl a={[0.12, 0.09, 0.03]} p={[0.12, 0.085, 0.36]} c="#ffffff" o={0.012} />
          <Ball a={0.06} p={[0.12, 0.12, 0.36]} s={[1.5, 0.6, 1]} c="#a85a2a" />
        </>
      )}
      {[0, 1, 2, 3].map((i) => {
        const a = i * HALF_PI + 0.2;
        return <Cyl key={i} a={[0.075, 0.045, 0.06]} p={[Math.cos(a) * 0.51, 0.1, Math.sin(a) * 0.51]} c="#ffffff" o={0.01} />;
      })}
    </group>
  );
}

/** Đồ gói bánh bày trên chiếu: lá dong, gạo nếp, đỗ xanh, thịt, lạt và chồng bánh đã gói. */
function WrapKit({ p }: { p: V3 }) {
  return (
    <group position={p}>
      {[0, 1, 2, 3, 4].map((i) => (
        <RBox key={i} a={[0.62, 0.012, 0.26, 0.005]} p={[-0.1 + i * 0.012, 0.012 + i * 0.013, 0.42]} r={[0, i * 0.09 - 0.15, 0]} c={i % 2 ? '#3f8f4a' : '#4fa558'} />
      ))}
      <Cyl a={[0.24, 0.17, 0.13]} p={[-0.42, 0.065, 0.0]} c="#c9ced6" o={O} />
      <Ball a={0.21} p={[-0.42, 0.125, 0]} s={[1, 0.35, 1]} c="#ffffff" cast={false} />
      <Cyl a={[0.18, 0.13, 0.11]} p={[0.42, 0.055, 0.12]} c="#e76f51" o={O} />
      <Ball a={0.155} p={[0.42, 0.105, 0.12]} s={[1, 0.35, 1]} c="#f3d25b" cast={false} />
      <Cyl a={[0.14, 0.11, 0.05]} p={[0.36, 0.025, -0.28]} c="#ffffff" o={0.012} />
      <Ball a={0.06} p={[0.33, 0.06, -0.28]} s={[1.3, 0.6, 1]} c="#e58b8b" cast={false} />
      <Ball a={0.055} p={[0.42, 0.06, -0.25]} s={[1.3, 0.6, 1]} c="#d77a7a" cast={false} />
      <BanhChung p={[0.0, 0.01, -0.02]} ry={0.15} />
      <group position={[-0.85, 0, -0.45]}>
        <BanhChung p={[0, 0, 0]} ry={0.1} />
        <BanhChung p={[0.24, 0, 0.03]} ry={-0.15} />
        <BanhChung p={[0.1, 0.09, 0.01]} ry={0.3} />
        <BanhChung p={[0.05, 0, 0.25]} ry={0.05} />
      </group>
    </group>
  );
}

/** Bếp ba ông đầu rau và nồi bánh chưng. Lửa cháy khi `burning.current`. */
function Hearth({ p, burning, pot }: { p: V3; burning: { current: boolean }; pot: boolean }) {
  const flames = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  const mats = useMemo(() => ['#ff6b2c', '#ffb02e', '#ffe08a'].map((c) => newToon(c, { e: c, ei: 1.6 })), []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const on = burning.current;
    flames.current!.visible = on;
    flames.current!.children.forEach((f, i) => {
      f.scale.y = 0.75 + 0.35 * Math.sin(t * (7 + i * 1.3) + i * 2) * 0.6 + 0.2;
      f.rotation.z = Math.sin(t * 5 + i) * 0.12;
    });
    light.current!.intensity = on ? (4 + env.night * 9) * (0.88 + 0.12 * Math.sin(t * 11) * Math.sin(t * 7.3)) : 0;
  });
  return (
    <group position={p}>
      {[0.4, 2.5, 4.6].map((a) => (
        <RBox key={a} a={[0.24, 0.34, 0.24, 0.05]} p={[Math.cos(a) * 0.42, 0.17, Math.sin(a) * 0.42]} r={[0, -a, 0]} c="#9c5b41" o={O} />
      ))}
      <Cyl a={[0.62, 0.66, 0.03]} p={[0, 0.015, 0]} c="#6b625c" cast={false} />
      {[0, 1.1, 2.2].map((a) => (
        <Cyl key={a} a={[0.05, 0.06, 0.95]} p={[Math.cos(a) * 0.3, 0.09, Math.sin(a) * 0.3]} r={[HALF_PI, 0, a + 1.2]} c="#6b4a32" />
      ))}
      <group ref={flames} visible={false}>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i / 6) * Math.PI * 2;
          return <Cone key={i} a={[0.13, 0.42]} p={[Math.cos(a) * 0.27, 0.26, Math.sin(a) * 0.27]} mat={mats[i % 3]} cast={false} />;
        })}
      </group>
      {pot && (
        <>
          <Cyl a={[0.5, 0.47, 0.82]} p={[0, 0.76, 0]} c="#aab1bb" o={0.026} seg={24} />
          <Cyl a={[0.505, 0.505, 0.05]} p={[0, 1.0, 0]} c="#8d949e" seg={24} />
          <Cyl a={[0.52, 0.52, 0.05]} p={[0, 1.19, 0]} c="#c9ced6" o={O} seg={24} />
          <Ball a={0.06} p={[0, 1.24, 0]} c="#8d949e" />
          <Steam p={[0.1, 1.28, 0]} s={3.2} on={burning} />
        </>
      )}
      <pointLight ref={light} position={[-0.5, 0.7, 0.9]} color="#ff9a4a" intensity={0} distance={11} decay={1.5} />
      {/* Đống củi bên cạnh */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Cyl key={i} a={[0.07, 0.07, 0.9]} p={[1.25 + (i % 3) * 0.15 + (i > 2 ? 0.07 : 0), 0.07 + (i > 2 ? 0.13 : 0), 0.1]} r={[HALF_PI, 0, 0]} c={i % 2 ? '#8a623f' : '#7a5236'} />
      ))}
    </group>
  );
}

/** Bàn thờ gia tiên gian giữa. */
function Altar({ p }: { p: V3 }) {
  const glow = useMemo(() => newToon('#ff8a5c', { e: '#ff5a2a', ei: 1.4 }), []);
  return (
    <group position={p}>
      <RBox a={[2.2, 1.1, 0.62, 0.04]} p={[0, 0.55, 0]} c="#7a4a2b" o={O} />
      <Box a={[1.9, 0.7, 0.02]} p={[0, 0.55, 0.315]} c="#8f5a36" cast={false} />
      <Box a={[0.02, 0.7, 0.03]} p={[0, 0.55, 0.32]} c="#5b3621" cast={false} />
      <RBox a={[2.4, 0.07, 0.74, 0.02]} p={[0, 1.13, 0]} c="#8f5a36" o={O} />
      <Cyl a={[0.15, 0.11, 0.17]} p={[0, 1.25, 0.08]} c="#3f6fb5" o={0.014} />
      {[-0.03, 0, 0.03].map((x) => (
        <group key={x} position={[x, 1.42, 0.08]} rotation={[0, 0, -x * 3]}>
          <Cyl a={[0.006, 0.006, 0.28]} c="#c0392b" cast={false} />
          <Ball a={0.013} p={[0, 0.14, 0]} mat={glow} cast={false} />
        </group>
      ))}
      <Steam p={[0, 1.6, 0.08]} s={0.9} />
      {[-0.85, 0.85].map((x) => (
        <group key={x} position={[x, 1.165, 0.05]}>
          <Cyl a={[0.07, 0.09, 0.06]} p={[0, 0.03, 0]} c="#d9a441" />
          <Cyl a={[0.03, 0.03, 0.28]} p={[0, 0.2, 0]} c="#d62828" />
          <Ball a={0.045} p={[0, 0.38, 0]} s={[0.8, 1.4, 0.8]} mat={glow} cast={false} />
        </group>
      ))}
      <Cyl a={[0.2, 0.14, 0.05]} p={[-0.45, 1.19, 0.05]} c="#ffffff" o={0.012} />
      <Ball a={0.075} p={[-0.51, 1.27, 0.05]} c="#ff9f1c" />
      <Ball a={0.075} p={[-0.38, 1.27, 0.02]} c="#e63946" />
      <Ball a={0.08} p={[-0.45, 1.37, 0.04]} c="#7bc67b" />
      <Cyl a={[0.09, 0.12, 0.3]} p={[0.45, 1.31, 0.0]} c="#f5f1e6" o={0.012} />
      {[0, 1, 2, 3].map((i) => (
        <Ball key={i} a={0.065} p={[0.45 + Math.cos(i * 1.6) * 0.09, 1.56 + (i % 2) * 0.07, Math.sin(i * 1.6) * 0.08]} c={i % 2 ? '#ffd166' : '#ffb703'} />
      ))}
    </group>
  );
}

function useCountry() {
  return useMemo(() => {
    const group = new THREE.Group();
    const at = (n: number, salt: number, x: [number, number], z: [number, number], s: [number, number]): Inst[] =>
      Array.from({ length: n }, (_, i) => ({
        p: [x[0] + hash2(i, salt) * (x[1] - x[0]), -0.2, z[0] + hash2(i, salt + 1) * (z[1] - z[0])],
        ry: hash2(i, salt + 2) * 6.28,
        s: s[0] + hash2(i, salt + 3) * (s[1] - s[0]),
      }));
    // Núi: hai lớp, lớp gần thấp hơn ở hai bên để không che mất trời giữa sân.
    const karsts: Inst[] = [
      [-46, -78, 15, 1.0],
      [-27, -96, 17, 1.15],
      [-8, -110, 15, 0.8],
      [9, -98, 13, 0.75],
      [27, -92, 17, 1.2],
      [46, -74, 14, 1.05],
      [66, -88, 19, 1.0],
      [-68, -94, 20, 0.95],
      [-86, -70, 16, 1.1],
      [86, -64, 15, 0.9],
      [0, -140, 24, 0.75],
      [-40, -140, 25, 0.85],
      [38, -138, 24, 0.9],
    ].map(([x, z, w, tall], i) => ({ p: [x, -1.5, z], ry: i * 1.7, s: [w * 0.62, w * tall * 0.36, w * 0.62] }));
    group.add(farKarsts(karsts));
    group.add(
      makeInstanced(arecaGeo(), vcMat, [
        { p: [-7.6, -0.2, -6.4], s: 1.0 },
        { p: [-6.6, -0.2, -7.4], s: 1.12, ry: 1 },
        { p: [7.4, -0.2, -6.6], s: 1.08, ry: 2 },
        { p: [8.6, -0.2, -4.6], s: 0.9, ry: 0.6 },
        ...at(9, 701, [-40, 44], [-46, -22], [0.9, 1.3]),
      ]),
    );
    group.add(makeInstanced(buffaloGeo(), vcMat, [{ p: [14.5, -0.2, -13], ry: -0.9, s: 1.15 }, { p: [18.5, -0.2, -17], ry: 0.7, s: 1.05 }, { p: [-19, -0.2, -20], ry: 1.4, s: 1.1 }]));
    group.add(makeInstanced(farmerGeo(), vcMat, at(6, 709, [10, 40], [-34, -12], [1, 1.1])));
    group.add(makeInstanced(egretsGeo(), vcMat, at(7, 719, [-42, 42], [-40, -14], [1, 1.2])));
    group.add(makeInstanced(hayGeo(), vcMat, [{ p: [-9.6, -0.2, -2.2], s: 1.05 }, ...at(4, 727, [-40, 44], [-44, -20], [1, 1.3])]));
    return group;
  }, []);
}

/** Nhà ông bà ở Ninh Bình: nhà ngói ba gian cắt lớp, sân gạch, bàn trà, bếp củi, sau lưng là ruộng và núi đá vôi. */
export function QueSet() {
  const season = useSeason();
  const tet = season === 'tet';
  const fireworks = useFireworks();
  const country = useCountry();
  useEffect(
    () => () => {
      country.traverse((o) => (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose());
    },
    [country],
  );
  const mats = useMemo(() => {
    const roof = canvasTex(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#b9553d';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        for (let x = -8; x < w; x += 16) {
          ctx.fillStyle = (x + y) % 3 ? '#c96549' : '#aa4a35';
          ctx.beginPath();
          ctx.arc(x + ((y / 16) % 2) * 8 + 8, y, 9, 0, Math.PI);
          ctx.fill();
        }
      }
    });
    roof.wrapS = roof.wrapT = THREE.RepeatWrapping;
    roof.repeat.set(5, 1);
    const mat = canvasTex(256, 192, (ctx, w, h) => {
      ctx.fillStyle = '#e8d49a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c1121f';
      ctx.lineWidth = 6;
      ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.fillStyle = '#d9c182';
      for (let x = 0; x < w; x += 6) ctx.fillRect(x, 0, 1.5, h);
    });
    const rice = fieldTex();
    rice.repeat.set(17, 13);
    return {
      roof: toonMat('#ffffff', { map: roof }),
      mat: toonMat('#ffffff', { map: mat }),
      rice: toonMat('#ffffff', { map: rice }),
      yard: toonMat('#ffffff', { map: floorTex('pave', '#d28f69', '#b9764f', [9, 5.5]) }),
      floor: toonMat('#ffffff', { map: floorTex('tile', '#cf8260', '#b36a4b', [16, 6]) }),
    };
  }, []);

  const burning = useRef(false);
  const petting = useRef(false);
  const steaming = useRef(false);
  const wrap = useRef<THREE.Group>(null);
  const feast = useRef<THREE.Group>(null);
  const blanket = useRef<THREE.Group>(null);
  const laptop = useRef<THREE.Group>(null);
  const flag = useRef<THREE.Group>(null);

  useFrame((state) => {
    const f = stage.flags;
    burning.current = f.que === 'boil';
    petting.current = f.petting;
    steaming.current = f.que === 'feast';
    wrap.current!.visible = f.que === 'wrap';
    feast.current!.visible = f.que === 'feast';
    blanket.current!.visible = f.asleep;
    laptop.current!.visible = stage.term !== null;
    if (flag.current) flag.current.rotation.y = Math.sin(state.clock.elapsedTime * 1.4) * 0.14;
  });

  const lampPower = () => (env.lampsOn && !stage.flags.asleep ? 1 : 0);

  return (
    <group>
      {/* Đồng ruộng và núi */}
      <mesh rotation={[-HALF_PI, 0, 0]} position={[0, -0.22, -60]} material={mats.rice} receiveShadow>
        <planeGeometry args={[420, 320]} />
      </mesh>
      <mesh rotation={[-HALF_PI, 0, 0]} position={[-17, -0.19, -10]} scale={[1.7, 1, 1]} material={toonMat('#7cc4d8', { e: '#2a6f97', ei: 0.15 })}>
        <circleGeometry args={[4.6, 28]} />
      </mesh>
      <primitive object={country} />
      {fireworks && <Fireworks p={[2, 0, -135]} s={0.36} point={6} />}

      {/* Sân gạch và nền nhà */}
      <Box a={[14.2, 0.24, 8.8]} p={[0, -0.12, 2.2]} mat={mats.yard} cast={false} />
      <RBox a={[11.8, 0.4, 4.5, 0.04]} p={[0, FLOOR - 0.21, -3.05]} c="#b98a68" o={O} />
      <Box a={[11.5, 0.04, 4.3]} p={[0, FLOOR - 0.02, -3.05]} mat={mats.floor} cast={false} />
      <RBox a={[2.6, 0.1, 0.5, 0.03]} p={[0, 0.05, -0.6]} c="#c79a77" o={O} />

      {/* Tường, cột, mái ngói (cắt lớp, chỉ giữ dải mái sát tường sau) */}
      <Box a={[11.3, 3.2, 0.25]} p={[0, FLOOR + 1.6, -5.15]} c="#f6e2ac" o={0.03} cast={false} />
      <Box a={[0.25, 3.2, 4.3]} p={[-5.65, FLOOR + 1.6, -3.05]} c="#f6e2ac" o={0.03} cast={false} />
      <Box a={[11.1, 0.7, 0.03]} p={[0, FLOOR + 0.35, -5.01]} c="#d9b46c" cast={false} />
      <Box a={[0.03, 0.7, 4.2]} p={[-5.51, FLOOR + 0.35, -3.05]} c="#d9b46c" cast={false} />
      <Box a={[12.4, 0.16, 2.2]} p={[0, 3.82, -4.35]} r={[0.46, 0, 0]} mat={mats.roof} />
      <Cyl a={[0.15, 0.15, 12.5]} p={[0, 4.32, -5.3]} r={[0, 0, HALF_PI]} c="#a8452f" o={O} />
      <Box a={[11.4, 0.16, 0.16]} p={[0, 3.2, -3.5]} c="#7a4a2b" cast={false} />
      {[-1.85, 1.65].map((x) => (
        <group key={x}>
          <Cyl a={[0.085, 0.095, 3.0]} p={[x, FLOOR + 1.5, -3.5]} c="#7a4a2b" o={0.014} />
          <Cyl a={[0.15, 0.18, 0.12]} p={[x, FLOOR + 0.06, -3.5]} c="#b8b2a7" />
        </group>
      ))}
      <WindowPane p={[-3.9, 2.05, -5.0]} size={[1.3, 0.95]} curtain="#a86a3f" />
      <WindowPane p={[3.6, 2.05, -5.0]} size={[1.3, 0.95]} curtain="#a86a3f" />

      {/* Gian giữa: bàn thờ, hoành phi */}
      <Altar p={[0, FLOOR, -4.62]} />
      <Poster
        p={[0, 2.78, -4.98]}
        size={[2.3, 0.5]}
        frame="#e2a93b"
        px={384}
        draw={(ctx, w, h) => {
          ctx.fillStyle = '#6b1f17';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#ffd60a';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = 'bold 38px serif';
          ctx.fillText('ĐỨC LƯU QUANG', w / 2, h / 2 + 2);
        }}
      />

      {/* Gian trái: phản gỗ */}
      <RBox a={[2.4, 0.34, 1.5, 0.04]} p={[-3.95, FLOOR + 0.2, -4.05]} c="#8f5a36" o={O} />
      <RBox a={[2.3, 0.05, 1.4, 0.02]} p={[-3.95, FLOOR + 0.395, -4.05]} c="#e8d49a" />
      <RBox a={[0.42, 0.12, 0.66, 0.05]} p={[-3.05, FLOOR + 0.48, -4.05]} c="#ffe5ec" o={O} />
      <group ref={blanket} visible={false}>
        <RBox a={[1.36, 0.26, 1.2, 0.1]} p={[-4.1, FLOOR + 0.58, -4.05]} c="#e07a8b" o={O} />
        <RBox a={[0.2, 0.27, 1.21, 0.08]} p={[-3.46, FLOOR + 0.58, -4.05]} c="#ffc4d0" />
      </group>

      {/* Gian phải: chiếu trải giữa nhà */}
      <Box a={[2.9, 0.02, 2.4]} p={[2.9, FLOOR + 0.012, -2.7]} mat={mats.mat} cast={false} />
      <group ref={wrap} visible={false}>
        <WrapKit p={[2.95, FLOOR + 0.03, -2.72]} />
      </group>
      <group ref={feast} visible={false}>
        <Feast p={[2.9, FLOOR + 0.03, -2.72]} tet={tet} />
      </group>
      <Steam p={[3.2, FLOOR + 0.24, -2.84]} on={steaming} />
      <CeilingLamp p={[1.1, 2.9, -2.9]} power={lampPower} strength={11} shade="#5f8f6b" />

      {/* Bàn trà ngoài sân */}
      <RBox a={[1.3, 0.07, 0.8, 0.03]} p={[-2.4, 0.43, 1.6]} c="#b8b2a7" o={O} />
      <RBox a={[0.7, 0.4, 0.42, 0.04]} p={[-2.4, 0.2, 1.6]} c="#a39d92" o={O} />
      <Stool p={[-2.4, 0, 0.75]} c="#8f5a36" />
      <Stool p={[-3.55, 0, 1.6]} c="#8f5a36" />
      <Stool p={[-1.25, 0, 1.6]} c="#8f5a36" />
      <Stool p={[-2.4, 0, 2.5]} c="#8f5a36" />
      <group position={[-2.72, 0.465, 1.62]}>
        <Ball a={0.1} p={[0, 0.085, 0]} s={[1.1, 0.85, 1.1]} c="#7a3f2a" o={0.012} />
        <Cyl a={[0.012, 0.02, 0.13]} p={[0.13, 0.1, 0]} r={[0, 0, -0.9]} c="#7a3f2a" />
        <Ball a={0.022} p={[0, 0.18, 0]} c="#7a3f2a" />
      </group>
      {[
        [-2.35, 1.4],
        [-2.88, 1.36],
        [-1.98, 1.66],
        [-2.42, 1.84],
      ].map(([x, z], i) => (
        <Cyl key={i} a={[0.04, 0.03, 0.05]} p={[x, 0.49, z]} c="#ffffff" o={0.008} />
      ))}
      <Cyl a={[0.085, 0.09, 0.32]} p={[-3.25, 0.16, 2.3]} c="#d62828" o={0.012} />
      <Cyl a={[0.05, 0.07, 0.08]} p={[-3.25, 0.36, 2.3]} c="#c9ced6" />
      {!tet && <Cyl a={[0.12, 0.09, 0.03]} p={[-2.1, 0.48, 1.42]} c="#e8c07a" />}
      <group ref={laptop} visible={false}>
        <Laptop p={[-2.4, 0.465, 1.36]} r={[0, Math.PI, 0]} term={terms.home} />
      </group>

      {/* Bếp củi, chum nước, chậu cây, xe máy */}
      <Hearth p={[3.5, 0, 1.55]} burning={burning} pot={tet} />
      <Stool p={[2.15, 0, 2.1]} c="#8f5a36" />
      <Stool p={[3.7, 0, 3.0]} c="#8f5a36" />
      <Cyl a={[0.34, 0.26, 0.72]} p={[-6.2, 0.36, -0.9]} c="#8b5a3c" o={O} />
      <Cyl a={[0.3, 0.3, 0.02]} p={[-6.2, 0.71, -0.9]} c="#7cc4d8" />
      <Cyl a={[0.27, 0.22, 0.6]} p={[-5.6, 0.3, -0.5]} c="#9c6a48" o={O} />
      <Plant p={[-6.2, 0, 2.2]} kind="bush" s={1.3} pot="#a8522c" />
      <Plant p={[-6.3, 0, 3.4]} kind="monstera" s={1.1} pot="#a8522c" />
      {!tet && <Plant p={[1.75, 0, -0.35]} kind="tall" s={1.15} pot="#a8522c" />}
      <group position={[5.7, 0, 2.9]} rotation={[0, -2.5, -0.1]}>
        <Motorbike color={ME.bike.color} plate={ME.bike.plate} />
      </group>
      {/* Tường hoa thấp quanh sân */}
      <RBox a={[0.22, 0.6, 7.4, 0.04]} p={[-7.0, 0.3, 2.6]} c="#e8c990" o={O} />
      <RBox a={[0.22, 0.6, 3.4, 0.04]} p={[7.0, 0.3, 4.6]} c="#e8c990" o={O} />

      {tet && (
        <>
          <PeachBlossom p={[5.9, 0, -0.2]} s={1.55} seed={17} spread={1} />
          <KumquatTree p={[-1.9, 0, -0.35]} s={0.95} />
          <Couplet p={[-1.45, 2.05, -4.98]} words={['TỔ', 'TÔNG', 'CÔNG', 'ĐỨC']} size={[0.32, 1.25]} />
          <Couplet p={[1.42, 2.05, -4.98]} words={['CON', 'CHÁU', 'THẢO', 'HIỀN']} size={[0.32, 1.25]} />
          <Lantern p={[-3.2, 3.08, -3.45]} s={1.1} cord={0.1} />
          <Lantern p={[3.5, 3.08, -3.45]} s={1.1} cord={0.1} phase={2} />
          <MutTray p={[-2.08, 0.465, 1.5]} />
          <BanhChung p={[0.85, FLOOR + 1.17, -4.5]} ry={0.2} />
        </>
      )}
      <group position={[-6.7, 0, 0.4]} visible={tet || season === 'cohoa'}>
        <Cyl a={[0.03, 0.03, 3.6]} p={[0, 1.8, 0]} c="#d9d2c3" />
        <group ref={flag} position={[0, 3.05, 0]}>
          <Box a={[1.35, 0.9, 0.02]} p={[0.7, 0, 0]} c="#da251d" />
          <mesh geometry={starGeo()} material={toonMat('#ffde00')} position={[0.7, 0, 0]} scale={[0.25, 0.25, 0.1]} dispose={null} />
        </group>
      </group>

      <Relative look={FAMILY_LOOKS.ong} places={ONG} phase={3.1} lines={['Về được mấy hôm hả cháu?', 'Uống chén trà cho ấm 🍵', 'Công việc dạo này ổn không?']} />
      <Relative look={FAMILY_LOOKS.ba} places={BA} phase={7.4} scale={0.95} lines={['Ăn thêm đi, gầy quá!', 'Mang ít rau lên Hà Nội nhé 🥬', 'Đi đường có mệt không?']} />
      <Relative look={FAMILY_LOOKS.chau} places={CHAU} phase={12.9} scale={0.7} lines={['Chơi với cháu đi!', 'Cho cháu mượn điện thoại 📱', 'Hihi 😆']} />
      <Relative look={NPC_LOOKS[0]} places={KHACH} phase={5.6} lines={['Chúc cả nhà năm mới an khang!', 'Dạo này công việc thế nào?']} />
      <Cat spots={DOG_SPOTS} petSpot={DOG_PET} petting={petting} kind="dog" />
    </group>
  );
}
