import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { NPC_LOOKS, makeCtl } from '../character/Character';
import type { PoseName } from '../character/poses';
import { simNow } from '../core/clock';
import { env } from '../core/env';
import { isHotpot } from '../core/routine';
import { stage } from '../core/stage';
import { hanoi } from '../core/time';
import { Ball, Box, Cone, Cyl, RBox, Torus, newToon, type V3 } from '../toon/toon';
import { CeilingLamp, Npc, O, Poster, Steam, Stool, type CamDef, type SpotDef } from './common';
import { PassingVendor } from '../world/Vendors';
import { Awning, House, LowTable, Pavement, StreetTree } from './street';
import { BeerSeason, useSeason } from './Seasonal';
import { Tap } from './Tap';

const T = { x: 0.2, z: -1.15 };

export const BEER_SPOTS: Record<string, SpotDef> = {
  stool: { p: [T.x - 0.42, 0, T.z - 0.8], ry: 0.12, seat: 0.42 },
};

export const BEER_CAM: CamDef = { focus: [-0.2, 1.15, -1.7], pos: [4.6, 4.5, 7.2] };

const SIGN = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#0b5d3b';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 50px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BIA HƠI', w / 2, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('LẨU · LẠC · NEM CHUA RÁN', w / 2, 88);
};

const CHEERS = ['Dzô! 🍻'];

/** Cốc bia hơi có bọt. */
function Beer({ p }: { p: V3 }) {
  return (
    <group position={p}>
      <Tap hit={{ a: [0.2, 0.24, 0.2], p: [0, 0.09, 0] }} sound="clink" motion="hop" lines={CHEERS} lift={0.4}>
        <Cyl a={[0.06, 0.05, 0.15]} p={[0, 0.075, 0]} c="#ffb703" opacity={0.9} />
        <Cyl a={[0.062, 0.062, 0.035]} p={[0, 0.16, 0]} c="#ffffff" />
      </Tap>
    </group>
  );
}

function Plate({ p, c, n = 9 }: { p: V3; c: string; n?: number }) {
  return (
    <group position={p}>
      <Cyl a={[0.13, 0.09, 0.025]} p={[0, 0.012, 0]} c="#ffffff" o={0.01} />
      {Array.from({ length: n }, (_, i) => (
        <Ball key={i} a={0.022} p={[Math.sin(i * 2.4) * 0.024 * Math.sqrt(i + 1), 0.035, Math.cos(i * 2.4) * 0.024 * Math.sqrt(i + 1)]} c={c} cast={false} />
      ))}
    </group>
  );
}

/** Nồi lẩu trên bếp ga mini, kèm đĩa rau và đĩa thịt. */
function Hotpot({ p }: { p: V3 }) {
  const flame = useMemo(() => newToon('#79c0ff', { e: '#4cc9f0', ei: 1.6 }), []);
  useFrame((state) => {
    flame.emissiveIntensity = 1.5 + Math.sin(state.clock.elapsedTime * 21) * 0.4;
  });
  return (
    <group position={p}>
      <Tap sound="clink" motion="bounce" lines={['🍲 Sôi rồi, nhúng đi!']} lift={0.8}>
        <RBox a={[0.4, 0.08, 0.32, 0.02]} p={[0, 0.04, 0]} c="#454a5a" o={0.012} />
        <Cyl a={[0.1, 0.1, 0.03]} p={[0, 0.09, 0]} mat={flame} />
        <Cyl a={[0.21, 0.17, 0.14]} p={[0, 0.18, 0]} c="#c9ced6" o={0.012} />
        <Cyl a={[0.19, 0.19, 0.01]} p={[0, 0.245, 0]} c="#e4572e" />
        {[0, 1, 2, 3, 4].map((i) => (
          <Ball key={i} a={0.034} p={[Math.sin(i * 1.26) * 0.11, 0.25, Math.cos(i * 1.26) * 0.11]} s={[1, 0.5, 1]} c={['#6ab04c', '#f6e58d', '#c0392b'][i % 3]} cast={false} />
        ))}
        {[-0.23, 0.23].map((x) => (
          <Torus key={x} a={[0.035, 0.01]} p={[x, 0.21, 0]} c="#2c2f3a" />
        ))}
      </Tap>
      <Steam p={[0, 0.32, 0]} s={1.7} />
      <Cyl a={[0.14, 0.1, 0.03]} p={[0.42, 0.015, 0.06]} c="#ffffff" o={0.01} />
      <Ball a={0.1} p={[0.42, 0.06, 0.06]} s={[1.1, 0.6, 1.1]} c="#6ab04c" />
      <Cyl a={[0.13, 0.09, 0.025]} p={[-0.43, 0.012, 0.05]} c="#ffffff" o={0.01} />
      {[0, 1, 2, 3].map((i) => (
        <RBox key={i} a={[0.07, 0.015, 0.05, 0.005]} p={[-0.43 + Math.sin(i * 1.6) * 0.05, 0.035 + i * 0.004, 0.05 + Math.cos(i * 1.6) * 0.05]} r={[0, i, 0]} c="#e07a7a" cast={false} />
      ))}
    </group>
  );
}

const FRIENDS: { look: number; p: V3; ry: number; poses: PoseName[]; lines: string[] }[] = [
  { look: 4, p: [T.x + 0.46, 0, T.z - 0.8], ry: -0.12, poses: ['talk', 'drinkSit', 'talk', 'eat'], lines: ['Làm trăm phần trăm nhé!', 'Tháng này cày KPI mệt quá'] },
  { look: 1, p: [T.x - 1.25, 0, T.z + 0.02], ry: Math.PI / 2, poses: ['eat', 'talk', 'drinkSit', 'talk'], lines: ['Bao giờ cưới, báo trước để tập uống', 'Ông vẫn làm chỗ cũ à?'] },
  { look: 2, p: [T.x + 1.25, 0, T.z + 0.02], ry: -Math.PI / 2, poses: ['talk', 'eat', 'talk', 'drinkSit'], lines: ['Uống xong gọi xe ôm nhé, đừng lái 🙅', 'Kể chuyện hồi ký túc xá đi!'] },
];
const PROP = { drinkSit: 'beer', eat: 'chopsticks', toast: 'beer' } as Partial<Record<PoseName, 'beer' | 'chopsticks'>>;

/** Quán bia gần phòng trọ: mùa nóng bia hơi với lạc, mùa lạnh ăn lẩu. */
export function BeerSet() {
  const hot = useMemo(() => isHotpot(hanoi(simNow()).month), []);
  const season = useSeason();
  const mugs = useRef<Group>(null);
  const npc = useMemo(
    () => [
      ...FRIENDS.map((_, i) => makeCtl({ seat: 0.42, phase: 2.1 + i * 4.3, mood: 'happy' })),
      makeCtl({ pose: 'talk', seat: 0.42, phase: 9.4, mood: 'happy' }),
      makeCtl({ pose: 'drinkSit', seat: 0.42, phase: 6.6, prop: 'beer', mood: 'happy' }),
      makeCtl({ pose: 'stand', phase: 4.8, mood: 'happy' }),
    ],
    [],
  );
  useFrame((state) => {
    const { toast } = stage.flags;
    // Đang nâng cốc thì cốc trên bàn đã nằm trong tay mọi người.
    mugs.current!.visible = !toast;
    FRIENDS.forEach((f, i) => {
      const pose = toast ? 'toast' : f.poses[Math.floor((state.clock.elapsedTime + i * 3) / 9) % f.poses.length];
      npc[i].pose = pose;
      npc[i].prop = PROP[pose] ?? 'none';
    });
  });
  const lampPower = () => (env.lampsOn ? 1 : 0);
  const y = 0.465;

  return (
    <group>
      <PassingVendor />
      <Pavement />
      <House x={-5.2} w={4.6} h={12.6} floors={4} seed={51} tint="#f7d0b9" />
      <House x={-0.2} w={5.4} h={9.6} floors={3} seed={63} tint="#cfe3f5" />
      <House x={5.0} w={5.0} h={12.6} floors={4} seed={79} tint="#f8e6a8" />
      <Awning x0={-5.6} x1={2.6} c="#2a9d8f" />
      <Poster p={[-1.5, 3.75, -4.55]} size={[4.2, 1.2]} frame="#063f27" draw={SIGN} px={384} glow />

      <BeerSeason season={season} />

      {/* Quầy bia: bom bia, vòi rót, cốc úp */}
      <group position={[-3.9, 0, -3.3]}>
        <Tap sound="clink" motion="bounce" lines={['🍺 Bom mới về, mát lạnh!']} lift={1.9}>
          <RBox a={[2.0, 0.8, 0.7, 0.05]} p={[0, 0.42, 0]} c="#c89f72" o={O} />
          {[-0.6, 0.05].map((x) => (
            <group key={x} position={[x, 0.84, 0]}>
              <Cyl a={[0.24, 0.24, 0.56]} p={[0, 0.28, 0]} c="#c9ced6" o={O} />
              <Cyl a={[0.255, 0.255, 0.05]} p={[0, 0.14, 0]} c="#9aa1ab" />
              <Cyl a={[0.255, 0.255, 0.05]} p={[0, 0.42, 0]} c="#9aa1ab" />
              <Cyl a={[0.03, 0.03, 0.12]} p={[0, 0.12, 0.28]} r={[Math.PI / 2, 0, 0]} c="#ffd166" />
            </group>
          ))}
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Cyl key={i} a={[0.05, 0.06, 0.14]} p={[0.55 + (i % 3) * 0.14, 0.89 + Math.floor(i / 3) * 0.14, 0.1]} c="#d9f1ff" opacity={0.7} />
          ))}
        </Tap>
      </group>
      <Npc look={NPC_LOOKS[3]} ctl={npc[5]} p={[-3.5, 0, -4.1]} ry={0.25} lines={['Mấy cốc nữa em ơi?', 'Đi xe thì gửi lại quán, mai lấy nhé', 'Lạc luộc hay lạc rang?']} />
      {[0, 1, 2].map((i) => (
        <group key={i} position={[-5.9 + (i % 2) * 0.62, i === 2 ? 0.62 : 0, -2.9 + (i === 2 ? 0.05 : 0)]}>
          <Cyl a={[0.27, 0.27, 0.6]} p={[i === 2 ? 0.3 : 0, 0.3, 0]} c="#c9ced6" o={O} />
        </group>
      ))}

      {/* Bàn của nhóm bạn */}
      <LowTable x={T.x} z={T.z} w={1.7} c="#e63946" leg="#b5232f" />
      <Stool p={[T.x - 0.42, 0, T.z - 0.8]} c="#3d9bff" />
      {FRIENDS.map((f, i) => (
        <group key={i}>
          <Stool p={f.p} c="#3d9bff" />
          <Npc look={NPC_LOOKS[f.look]} ctl={npc[i]} p={f.p} ry={f.ry} lines={f.lines} />
        </group>
      ))}
      <group ref={mugs}>
        <Beer p={[T.x - 0.36, y, T.z - 0.21]} />
        <Beer p={[T.x + 0.36, y, T.z - 0.21]} />
        <Beer p={[T.x - 0.7, y, T.z + 0.16]} />
        <Beer p={[T.x + 0.7, y, T.z + 0.16]} />
      </group>
      {hot ? (
        <Hotpot p={[T.x, y, T.z + 0.04]} />
      ) : (
        <>
          <Plate p={[T.x - 0.1, y, T.z + 0.1]} c="#b5703c" n={14} />
          <Plate p={[T.x + 0.26, y, T.z + 0.12]} c="#e0b050" />
          <Plate p={[T.x - 0.42, y, T.z + 0.06]} c="#6ab04c" />
        </>
      )}

      {/* Bàn bên cạnh */}
      <LowTable x={3.5} z={-2.5} c="#e63946" leg="#b5232f" />
      <Stool p={[3.5, 0, -3.25]} c="#ffd166" />
      <Stool p={[4.55, 0, -2.5]} c="#ffd166" />
      <Npc look={NPC_LOOKS[0]} ctl={npc[3]} p={[3.5, 0, -3.25]} lines={['Bàn bên vui thế nhỉ', 'Cho thêm đĩa nem chua!']} />
      <Npc look={NPC_LOOKS[5]} ctl={npc[4]} p={[4.55, 0, -2.5]} ry={-Math.PI / 2} lines={['Trận tối nay mấy giờ đá? ⚽', 'Mát trời uống bia là nhất']} />
      <Beer p={[3.4, y, -2.62]} />
      <Plate p={[3.7, y, -2.4]} c="#b5703c" n={12} />

      {/* Quạt công nghiệp mùa nóng */}
      {!hot && <Fan p={[2.1, 0, -3.2]} ry={-0.5} />}
      <CeilingLamp p={[0.3, 2.7, -1.9]} power={lampPower} strength={9} shade="#ffd166" />
      <CeilingLamp p={[-3.6, 2.35, -2.75]} power={lampPower} strength={7} shade="#2a9d8f" />
      <CeilingLamp p={[4.2, 2.7, -2.4]} power={lampPower} strength={5} shade="#ffd166" />
      <StreetTree p={[-6.2, 0, -0.3]} />
      <Cone a={[0.2, 0.5]} p={[5.9, 0.25, -0.2]} c="#ff7b2e" o={O} />
      <Box a={[0.44, 0.05, 0.44]} p={[5.9, 0.02, -0.2]} c="#2c2f3a" />
    </group>
  );
}

function Fan({ p, ry }: { p: V3; ry: number }) {
  const blades = useRef<Group>(null);
  const head = useRef<Group>(null);
  useFrame((state, dt) => {
    blades.current!.rotation.z += dt * 16;
    head.current!.rotation.y = Math.sin(state.clock.elapsedTime * 0.6) * 0.5;
  });
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Cyl a={[0.26, 0.3, 0.06]} p={[0, 0.03, 0]} c="#2c2f3a" o={O} />
      <Cyl a={[0.035, 0.035, 1.3]} p={[0, 0.68, 0]} c="#9aa1ab" />
      <group ref={head} position={[0, 1.4, 0]}>
        <Torus a={[0.38, 0.018]} p={[0, 0, 0.1]} c="#2c2f3a" />
        <Torus a={[0.2, 0.01]} p={[0, 0, 0.13]} c="#2c2f3a" />
        <Cyl a={[0.1, 0.1, 0.16]} r={[Math.PI / 2, 0, 0]} c="#2c2f3a" />
        <group ref={blades} position={[0, 0, 0.09]}>
          {[0, 1, 2].map((i) => (
            <group key={i} rotation={[0, 0, (i * Math.PI * 2) / 3]}>
              <RBox a={[0.13, 0.3, 0.015, 0.005]} p={[0, 0.19, 0]} r={[0, 0.4, 0]} c="#79c0ff" />
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}
