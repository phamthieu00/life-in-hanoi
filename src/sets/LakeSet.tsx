import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { audio } from '../audio/engine';
import { FAMILY_LOOKS, NPC_LOOKS, makeCtl, type CharCtl, type Look } from '../character/Character';
import { env } from '../core/env';
import { hash2 } from '../core/rng';
import { stage } from '../core/stage';
import { Ball, Box, Cone, Cyl, RBox, canvasTex, makeInstanced, newToon, toonMat, type V3 } from '../toon/toon';
import { HOUSE_TINTS, UNIT_BOX, treeGeos } from '../world/City';
import { Fireworks } from '../world/Fireworks';
import { TheHuc, ThapRua } from '../world/Landmarks';
import { CeilingLamp, Npc, O, Poster, Talker, floorTex, type CamDef, type SpotDef } from './common';
import { LakeSeason, useFireworks, useSeason } from './Seasonal';
import { StreetTree } from './street';
import { Tap } from './Tap';

/** Vòng đi dạo hình sân vận động: hai đoạn thẳng nối bằng hai nửa vòng tròn. */
const LOOP = { half: 4.6, r: 0.62, z: 1.05 };
const STRIDE = 5.3;

export function stroll(s: number): { p: V3; ry: number } {
  const { half, r, z } = LOOP;
  const straight = half * 2;
  const bend = Math.PI * r;
  const total = 2 * (straight + bend);
  let u = ((s % total) + total) % total;
  if (u < straight) return { p: [-half + u, 0, z + r], ry: Math.PI / 2 };
  u -= straight;
  if (u < bend) return { p: [half + Math.sin(u / r) * r, 0, z + Math.cos(u / r) * r], ry: Math.PI / 2 + u / r };
  u -= bend;
  if (u < straight) return { p: [half - u, 0, z - r], ry: -Math.PI / 2 };
  u -= straight;
  return { p: [-half - Math.sin(u / r) * r, 0, z - Math.cos(u / r) * r], ry: -Math.PI / 2 + u / r };
}

const PACE = 0.72;

export const LAKE_SPOTS: Record<string, SpotDef> = {
  stroll: {
    p: [0, 0, 1.6],
    ry: Math.PI / 2,
    move: (t) => ({ ...stroll(t * PACE), step: t * PACE * STRIDE }),
  },
  bench: { p: [-1.3, 0, -1.05], ry: 0.15, seat: 0.5 },
  music: { p: [2.3, 0, -0.2], ry: 1.9 },
  rail: { p: [0.4, 0, -1.75], ry: Math.PI, cam: { focus: [0.3, 2.45, -3], pos: [1.6, 1.8, 6.8] } },
};

export const LAKE_CAM: CamDef = { focus: [0.2, 1.15, -1.2], pos: [3.4, 3.5, 9.4], follow: 0.3 };

const KEM = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#fff8e7';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d62828';
  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KEM HỒ GƯƠM', w / 2, h / 2 + 20);
};

function Walker({ look, from, dir = 1, pace = 0.6, scale = 1, balloon, lines }: { look: Look; from: number; dir?: 1 | -1; pace?: number; scale?: number; balloon?: string; lines: readonly string[] }) {
  const g = useRef<THREE.Group>(null);
  const ctl = useMemo<CharCtl>(() => makeCtl({ pose: 'walk', phase: from, mood: 'happy' }), [from]);
  useFrame((state) => {
    const s = from + state.clock.elapsedTime * pace * dir;
    const at = stroll(s);
    // Người đi ngược chiều lệch ra phía ngoài để không đâm vào nhau.
    const out = dir < 0 ? 0.85 : -0.1;
    g.current!.position.set(at.p[0], 0, at.p[2] + out);
    g.current!.rotation.y = at.ry + (dir < 0 ? Math.PI : 0);
    ctl.step = (s * dir * STRIDE) / scale;
  });
  return (
    <group ref={g} scale={scale}>
      <Talker look={look} ctl={ctl} lines={lines} />
      {balloon && (
        <group position={[0.35, 0, 0]}>
          <Cyl a={[0.006, 0.006, 1.2]} p={[0, 1.2, 0]} c="#ffffff" cast={false} />
          <Ball a={0.24} p={[0, 1.95, 0]} s={[1, 1.15, 1]} c={balloon} o={O} />
        </group>
      )}
    </group>
  );
}

function Lamp({ p }: { p: V3 }) {
  const bulb = useMemo(() => newToon('#fff4d6', { e: '#ffe2a8', ei: 0 }), []);
  useFrame(() => {
    bulb.emissiveIntensity = env.lampsOn ? 2 : 0;
  });
  return (
    <group position={p}>
      <Cyl a={[0.045, 0.07, 2.9]} p={[0, 1.45, 0]} c="#2f4a3f" o={0.012} />
      <Ball a={0.17} p={[0, 3.05, 0]} mat={bulb} o={O} cast={false} />
      <Cone a={[0.2, 0.12]} p={[0, 3.24, 0]} c="#2f4a3f" />
    </group>
  );
}

const NOTES = ['🎵 Em ơi Hà Nội phố…', '🎸 Yêu cầu bài gì nào?', 'Cảm ơn bạn nhé!'];

function Busker({ p, ry }: { p: V3; ry: number }) {
  const ctl = useMemo(() => makeCtl({ pose: 'strum', phase: 1.1, mood: 'happy' }), []);
  const beat = useRef(0);
  useFrame((state) => {
    // Chỉ nghe rõ tiếng đàn khi nhân vật đang đứng gần.
    const n = Math.floor(state.clock.elapsedTime / 0.36);
    if (n !== beat.current && stage.heroSpot === 'music' && hash2(n, 3) < 0.8) audio.play('pluck');
    beat.current = n;
  });
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Talker look={NPC_LOOKS[4]} ctl={ctl} lines={NOTES} />
      <group position={[0, 0.66, 0.27]} rotation={[0, 0, -0.3]}>
        <Cyl a={[0.17, 0.17, 0.08]} p={[-0.1, 0, 0]} r={[Math.PI / 2, 0, 0]} c="#c9803f" o={0.012} />
        <Cyl a={[0.13, 0.13, 0.08]} p={[0.1, 0, 0]} r={[Math.PI / 2, 0, 0]} c="#c9803f" o={0.012} />
        <Cyl a={[0.05, 0.05, 0.085]} p={[0.04, 0, 0]} r={[Math.PI / 2, 0, 0]} c="#3a2418" cast={false} />
        <Box a={[0.52, 0.045, 0.035]} p={[0.44, 0, 0.02]} c="#6b4226" />
        <Box a={[0.12, 0.08, 0.03]} p={[0.74, 0, 0.02]} c="#3a2418" />
      </group>
      {/* Hộp đàn mở, bên trong có ít tiền lẻ */}
      <group position={[0.1, 0, 1.0]}>
        <RBox a={[0.9, 0.08, 0.36, 0.03]} p={[0, 0.05, 0]} c="#2b2431" o={O} />
        <Box a={[0.8, 0.02, 0.28]} p={[0, 0.09, 0]} c="#9b2f4f" cast={false} />
        {[-0.25, -0.05, 0.2].map((x, i) => (
          <Box key={x} a={[0.14, 0.01, 0.07]} p={[x, 0.105, i % 2 ? 0.05 : -0.04]} r={[0, i * 0.7, 0]} c={['#7ee787', '#ff9fb2', '#79c0ff'][i]} cast={false} />
        ))}
      </group>
      <RBox a={[0.4, 0.62, 0.34, 0.04]} p={[-0.85, 0.31, 0.1]} c="#22242e" o={O} />
      <Cyl a={[0.12, 0.12, 0.02]} p={[-0.85, 0.34, 0.28]} r={[Math.PI / 2, 0, 0]} c="#454a5a" />
    </group>
  );
}

function IceCream({ p, ry }: { p: V3; ry: number }) {
  const ctl = useMemo(() => makeCtl({ pose: 'stand', phase: 5.2, mood: 'happy' }), []);
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Tap lines={['🍦 Kem cốm, đậu xanh, dừa!']} lift={2.6} motion="bounce" sound="clink">
        <RBox a={[1.5, 0.8, 0.75, 0.06]} p={[0, 0.62, 0]} c="#ffffff" o={O} />
        <Box a={[1.52, 0.18, 0.77]} p={[0, 0.5, 0]} c="#48bfe3" />
        <Poster p={[0, 0.78, 0.39]} size={[1.2, 0.26]} frame="#d62828" draw={KEM} px={512} />
        {[-0.5, 0.5].map((x) => (
          <Cyl key={x} a={[0.2, 0.2, 0.07]} p={[x, 0.2, 0.3]} r={[Math.PI / 2, 0, 0]} c="#2c2f3a" o={O} />
        ))}
        {['#b7e4c7', '#fff1b8', '#ffc8dd'].map((c, i) => (
          <Ball key={c} a={0.14} p={[-0.4 + i * 0.4, 1.06, 0]} s={[1, 0.6, 1]} c={c} o={0.01} />
        ))}
        <Cyl a={[0.025, 0.025, 1.5]} p={[-0.6, 1.7, -0.2]} c="#c9ced6" />
        <Cone a={[1.15, 0.42]} p={[-0.1, 2.45, -0.1]} c="#ff8fab" o={O} seg={10} />
      </Tap>
      <Npc look={NPC_LOOKS[3]} ctl={ctl} p={[0.1, 0, -0.75]} lines={['Mua kem không bạn ơi?', 'Kem cốm vừa ra lò, à vừa ra tủ 😄']} />
    </group>
  );
}

const BALLOONS = ['#ff5d73', '#ffd166', '#4cc9f0', '#9b5de5', '#57cc99', '#ff9f6e', '#ff8fab'];

/** Bờ bên kia: hàng cây và dãy nhà có cửa sổ sáng khi trời tối. */
function farShore() {
  const group = new THREE.Group();
  const win = canvasTex(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffe2a0';
    for (let y = 6; y < h; y += 16) for (let x = 6; x < w; x += 15) if (hash2(x, y) < 0.62) ctx.fillRect(x, y, 7, 9);
  });
  const mat = new THREE.MeshToonMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveMap: win, emissiveIntensity: 0 });
  const houses = Array.from({ length: 34 }, (_, i) => {
    const w = 5 + hash2(i, 3) * 4;
    const tall = hash2(i, 9) < 0.18;
    return { p: [-92 + i * 5.7, 0, -96 - hash2(i, 5) * 7] as V3, s: [w, tall ? 15 + hash2(i, 7) * 6 : 8 + hash2(i, 7) * 7, 6] as V3, c: HOUSE_TINTS[Math.floor(hash2(i, 11) * HOUSE_TINTS.length)] };
  });
  group.add(makeInstanced(UNIT_BOX, mat, houses, { cast: false }));
  const { trunk, crown } = treeGeos();
  const trees = Array.from({ length: 44 }, (_, i) => {
    const s = 0.75 + hash2(i, 21) * 0.5;
    return { p: [-90 + i * 4.2 + hash2(i, 23) * 2, 0, -86 - hash2(i, 25) * 4] as V3, s: [s, s, s] as V3, ry: hash2(i, 27) * 6, c: ['#5fb85a', '#4ea651', '#74c365'][i % 3] };
  });
  group.add(makeInstanced(trunk, toonMat('#8a623f'), trees.map(({ c: _c, ...rest }) => rest), { cast: false }));
  group.add(makeInstanced(crown, new THREE.MeshToonMaterial({ vertexColors: true }), trees, { cast: false }));
  return { group, mat };
}

/** Phố đi bộ Hồ Gươm buổi tối. */
export function LakeSet() {
  const pave = useMemo(() => toonMat('#ffffff', { map: floorTex('pave', '#d8c7b4', '#bfae99', [16, 5]) }), []);
  const water = useMemo(() => newToon('#58b89a', { e: '#1f6f5c', ei: 0.25 }), []);
  const far = useMemo(farShore, []);
  const strings = useMemo(() => ['#ffd166', '#ff8fab', '#7ee787', '#79c0ff'].map((c) => newToon(c, { e: c, ei: 0 })), []);
  const balloons = useRef<THREE.Group>(null);
  const fireworks = useFireworks();
  const season = useSeason();
  const seller = useMemo(() => makeCtl({ pose: 'stand', phase: 8.1, mood: 'happy' }), []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    far.mat.emissiveIntensity = env.night * 0.9;
    strings.forEach((m, i) => (m.emissiveIntensity = env.lampsOn ? 1.2 + Math.sin(t * 2 + i * 1.6) * 0.5 : 0));
    balloons.current!.rotation.z = Math.sin(t * 0.8) * 0.05;
    // Mặt nước hắt sáng theo pháo hoa.
    water.emissive.set('#1f6f5c').lerp(env.flashColor, env.flash * 0.5);
  });

  return (
    <group>
      {/* Đường dạo, bờ kè và mặt hồ */}
      <Box a={[60, 0.4, 7.2]} p={[0, -0.2, 1.3]} mat={pave} cast={false} />
      <Box a={[60, 0.4, 14]} p={[0, -0.24, 11.8]} c="#5d6470" cast={false} />
      <Box a={[60, 0.55, 0.45]} p={[0, -0.12, -2.45]} c="#cdbb9c" o={O} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.55, -52]} material={water}>
        <planeGeometry args={[260, 100]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, -118]} material={toonMat('#9ccc7a')}>
        <planeGeometry args={[320, 70]} />
      </mesh>
      <primitive object={far.group} position={[0, -0.4, 0]} />
      <ThapRua p={[13, -0.6, -52]} s={0.62} />
      <TheHuc p={[-21, -0.6, -34]} s={0.46} />
      {fireworks && <Fireworks p={[-6, -11, -112]} s={0.38} point={9} />}

      {/* Cây lộc vừng ven hồ, đèn, dây đèn */}
      <StreetTree p={[-5.6, 0, -1.7]} s={1.15} />
      <StreetTree p={[7.6, 0, -1.8]} s={1.05} />
      <StreetTree p={[-11.5, 0, -1.6]} />
      <StreetTree p={[13.5, 0, -1.7]} s={1.2} />
      {[-3.3, 4.7, -9, 10.6].map((x) => (
        <Lamp key={x} p={[x, 0, -2.05]} />
      ))}
      {Array.from({ length: 17 }, (_, i) => {
        const u = i / 16;
        return <Ball key={i} a={0.055} p={[-3.3 + 8 * u, 3.0 - Math.sin(u * Math.PI) * 0.5, -2.05]} mat={strings[i % 4]} cast={false} />;
      })}
      <CeilingLamp p={[-3.0, 3.6, 0.6]} power={() => (env.lampsOn ? 1 : 0)} strength={9} hidden />
      <CeilingLamp p={[4.4, 3.6, 0.8]} power={() => (env.lampsOn ? 1 : 0)} strength={9} hidden />

      {/* Ghế đá */}
      {[-1.3, 1.0].map((x) => (
        <group key={x} position={[x, 0, -1.2]}>
          <RBox a={[1.5, 0.1, 0.5, 0.03]} p={[0, 0.42, 0]} c="#c4c9d1" o={O} />
          <Box a={[0.14, 0.38, 0.42]} p={[-0.55, 0.19, 0]} c="#a6acb6" />
          <Box a={[0.14, 0.38, 0.42]} p={[0.55, 0.19, 0]} c="#a6acb6" />
        </group>
      ))}

      <LakeSeason season={season} />
      <IceCream p={[-4.3, 0, -0.9]} ry={0.35} />
      <Busker p={[3.7, 0, -1.0]} ry={-0.75} />

      {/* Người bán bóng bay */}
      <Npc look={NPC_LOOKS[0]} ctl={seller} p={[6.4, 0, 0.2]} ry={-0.7} lines={['🎈 Bóng bay đây!', 'Mua cho bé quả bóng nào']} />
      <group ref={balloons} position={[6.05, 0.7, 0.35]}>
        {BALLOONS.map((c, i) => {
          const x = Math.sin(i * 2.4) * 0.42;
          const y = 1.55 + (i % 3) * 0.36;
          const z = Math.cos(i * 2.4) * 0.35;
          return (
            <group key={c}>
              <Cyl a={[0.005, 0.005, y]} p={[x / 2, y / 2, z / 2]} r={[z / y, 0, -x / y]} c="#ffffff" cast={false} />
              <Ball a={0.24} p={[x, y, z]} s={[1, 1.15, 1]} c={c} o={O} />
            </group>
          );
        })}
      </group>

      <Walker look={NPC_LOOKS[2]} from={7} pace={0.62} lines={['Chụp cho mình tấm ảnh với!', 'Tối nay đông ghê']} />
      <Walker look={NPC_LOOKS[5]} from={8.2} pace={0.62} lines={['Đi hết vòng hồ không?', 'Ăn kem không em? 🍦']} />
      <Walker look={FAMILY_LOOKS.chau} from={14} dir={-1} pace={0.55} scale={0.7} balloon="#ff5d73" lines={['🎈 Bóng của con!', 'Con muốn ăn kem!']} />
      <Walker look={NPC_LOOKS[1]} from={15.2} dir={-1} pace={0.55} lines={['Đi chậm thôi con', 'Chào bạn 👋']} />
    </group>
  );
}
