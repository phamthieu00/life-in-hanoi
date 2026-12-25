import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { NPC_LOOKS, makeCtl } from '../character/Character';
import { env } from '../core/env';
import { stage } from '../core/stage';
import { terms } from '../terminal/engine';
import { Ball, Box, Cyl, RBox } from '../toon/toon';
import {
  Blinker,
  CeilingLamp,
  Chair,
  Desk,
  Keyboard,
  Monitor,
  Mug,
  Npc,
  O,
  Plant,
  Poster,
  ServerRack,
  Shell,
  WallClock,
  WindowPane,
  floorTex,
  type CamDef,
  Stool,
  type SpotDef,
} from './common';
import { LunchBox } from './Meals';
import { OfficeSeason, useSeason } from './Seasonal';

const W = 10;
const D = 7.2;

export const OFFICE_SPOTS: Record<string, SpotDef> = {
  desk: { p: [-3.7, 0, 0.9], ry: -Math.PI / 2, seat: 0.55, alt: 0.75 },
  bento: { p: [-2.35, 0, 2.5], ry: Math.PI / 2, seat: 0.42 },
};

export const OFFICE_CAM: CamDef = { focus: [-2.3, 1.0, 0.1], pos: [4.9, 5.6, 8.6] };

const KANBAN = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#2c2f3a';
  ctx.font = 'bold 15px sans-serif';
  ['TODO', 'DOING', 'DONE'].forEach((t, i) => {
    ctx.fillText(t, 16 + i * (w / 3), 24);
    ctx.fillRect(i * (w / 3), 32, w / 3 - 8, 2);
  });
  const notes = ['#ffd166', '#ff8fab', '#80ed99', '#79c0ff', '#d2a8ff'];
  const counts = [4, 2, 5];
  counts.forEach((n, col) => {
    for (let k = 0; k < n; k++) {
      ctx.fillStyle = notes[(col * 2 + k) % notes.length];
      ctx.fillRect(12 + col * (w / 3) + (k % 2) * 34, 42 + Math.floor(k / 2) * 34, 30, 28);
    }
  });
};

const NEON = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#1a1c2a';
  ctx.fillRect(0, 0, w, h);
  ctx.shadowColor = '#ff7eb6';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#ffb3d1';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('It works on', w / 2, h / 2 - 6);
  ctx.fillText('my machine ™', w / 2, h / 2 + 26);
};

export function OfficeSet() {
  const floor = useMemo(() => floorTex('tile', '#cfd8e3', '#b8c3d1', [5, 4]), []);
  const chair = useRef<Group>(null);
  const boxes = useRef<Group>(null);
  const teas = useRef<Group>(null);
  const atDesks = useRef<Group>(null);
  const atTable = useRef<Group>(null);
  const term = terms.office;
  const season = useSeason();
  const npc = useMemo(
    () => [
      makeCtl({ pose: 'type', typing: 0.8, phase: 1.3, headphones: true }),
      makeCtl({ pose: 'type', typing: 0.6, phase: 4.1, mood: 'focus' }),
      makeCtl({ pose: 'think', phase: 7.7 }),
      makeCtl({ pose: 'eat', seat: 0.42, phase: 2.9, mood: 'yum' }),
      makeCtl({ pose: 'talk', seat: 0.42, phase: 5.2, mood: 'happy' }),
    ],
    [],
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const target = stage.heroSpot === 'desk' ? stage.heroYaw : -Math.PI / 2;
    chair.current!.rotation.y += (target - chair.current!.rotation.y) * 0.2;
    // Đồng nghiệp thỉnh thoảng đổi việc.
    npc[0].pose = Math.sin(t * 0.07) > 0.7 ? 'drinkSit' : 'type';
    npc[0].prop = npc[0].pose === 'drinkSit' ? 'cup' : 'none';
    npc[2].pose = Math.sin(t * 0.05 + 2) > 0 ? 'type' : 'think';
    npc[2].typing = 0.7;
    // Giờ cơm trưa: hai đồng nghiệp rời bàn ra ngồi ăn cùng.
    const { bento, tea } = stage.flags;
    atDesks.current!.visible = !bento;
    atTable.current!.visible = bento;
    boxes.current!.visible = bento && !tea;
    teas.current!.visible = bento && tea;
    npc[3].pose = tea ? 'talk' : 'eat';
    npc[3].prop = tea ? 'none' : 'chopsticks';
    npc[4].pose = tea || Math.sin(t * 0.21) > 0.2 ? 'talk' : 'eat';
    npc[4].prop = npc[4].pose === 'eat' ? 'chopsticks' : 'none';
    const scared = term.mood === 'panic';
    npc[1].mood = scared ? 'panic' : 'focus';
    npc[1].santaHat = season === 'noel';
  });

  const lampPower = () => (env.lampsOn ? 1 : 0.06);

  return (
    <Shell w={W} d={D} h={3.4} floor={floor} wall="#f4f7fb" dado="#9ad1d4">
      <Blinker />
      <CeilingLamp p={[-1.5, 2.75, 0.4]} power={lampPower} color="#fff6e0" strength={8} shade="#ffffff" />
      <CeilingLamp p={[2.6, 2.75, -0.6]} power={lampPower} color="#fff6e0" strength={8} shade="#ffffff" />

      <WindowPane p={[-2.3, 1.95, -3.58]} size={[2.3, 1.35]} curtain="#9ad1d4" />
      <WindowPane p={[1.2, 1.95, -3.58]} size={[2.3, 1.35]} curtain="#9ad1d4" />
      <WallClock p={[-0.55, 2.85, -3.55]} />
      <Poster p={[3.75, 2.1, -3.58]} size={[1.7, 0.9]} draw={NEON} glow px={320} />
      <Poster p={[-4.99, 2.0, -1.9]} r={[0, Math.PI / 2, 0]} size={[1.9, 1.15]} frame="#b8c3d1" draw={KANBAN} px={320} />

      {/* Bàn của nhân vật chính, dọc tường trái */}
      <group position={[-4.45, 0, 0.6]} rotation={[0, Math.PI / 2, 0]}>
        <Desk c="#f0d9b5" />
        <Monitor p={[-0.3, 0.74, -0.2]} term={term} kind="term" />
        <Monitor p={[0.7, 0.74, -0.14]} r={[0, -0.42, 0]} size={[0.8, 0.5]} term={term} kind="dash" />
        <Keyboard p={[-0.3, 0.755, 0.2]} />
        <Mug p={[0.4, 0.74, 0.28]} c="#ffffff" />
        <Plant p={[-0.98, 0.74, -0.15]} kind="cactus" s={0.5} pot="#ffd166" />
        <Ball a={0.08} p={[0.98, 0.82, 0.18]} c="#ffd166" o={0.012} />
        <Ball a={0.022} p={[1.0, 0.85, 0.255]} c="#ff9f1c" cast={false} />
        <pointLight position={[-0.3, 1.2, 0.5]} color="#9bd4ff" intensity={1.6} distance={4} decay={1.8} />
      </group>
      <group ref={chair} position={[-3.7, 0, 0.9]} rotation={[0, -Math.PI / 2, 0]}>
        <Chair p={[0, 0, 0]} c="#3d9bff" />
      </group>

      {/* Cụm bàn đồng nghiệp ở giữa */}
      <group position={[0.4, 0, 0.3]}>
        <Desk c="#f0d9b5" />
        <Monitor p={[-0.3, 0.74, -0.2]} />
        <Keyboard p={[-0.3, 0.755, 0.2]} />
        <Mug p={[0.5, 0.74, 0.2]} c="#ff8fab" />
      </group>
      <Chair p={[0.1, 0, 1.05]} r={[0, Math.PI, 0]} c="#ff8fab" />
      <group position={[0.4, 0, -0.62]} rotation={[0, Math.PI, 0]}>
        <Desk c="#f0d9b5" />
        <Monitor p={[-0.3, 0.74, -0.2]} />
        <Keyboard p={[-0.3, 0.755, 0.2]} />
        <Plant p={[0.6, 0.74, 0.1]} kind="bush" s={0.45} pot="#ffffff" />
      </group>
      <Chair p={[0.7, 0, -1.37]} c="#80ed99" />
      <Npc look={NPC_LOOKS[1]} ctl={npc[1]} p={[0.7, 0, -1.37]} lines={['Ai restart staging đấy?', 'PR của mình xem giúp với 🙏', 'Họp 5 phút nhé!']} />

      {/* Bàn sát tường sau bên phải */}
      <group position={[3.3, 0, -3.05]}>
        <Desk w={2.0} c="#f0d9b5" />
        <Monitor p={[-0.2, 0.74, -0.2]} />
        <Keyboard p={[-0.2, 0.755, 0.2]} />
      </group>
      <Chair p={[3.1, 0, -2.3]} r={[0, Math.PI, 0]} c="#ffd166" />
      <group ref={atDesks}>
        <Npc look={NPC_LOOKS[0]} ctl={npc[0]} p={[0.1, 0, 1.05]} ry={Math.PI} lines={['Chiều trà sữa không? 🧋', 'Deadline mai đấy']} />
        <Npc look={NPC_LOOKS[2]} ctl={npc[2]} p={[3.1, 0, -2.3]} ry={Math.PI} lines={['Pha cà phê cho cả team đây ☕']} />
      </group>

      {/* Bàn thấp ăn trưa. Phía gần camera để trống cho khỏi che nhân vật chính. */}
      <Cyl a={[0.62, 0.62, 0.05]} p={[-1.5, 0.44, 2.5]} c="#f0d9b5" o={O} seg={24} />
      <Cyl a={[0.05, 0.05, 0.42]} p={[-1.5, 0.21, 2.5]} c="#8d6e63" />
      <Cyl a={[0.3, 0.32, 0.03]} p={[-1.5, 0.015, 2.5]} c="#8d6e63" />
      <Stool p={[-2.35, 0, 2.5]} c="#3d9bff" h={0.3} />
      <Stool p={[-1.86, 0, 1.73]} c="#ffd166" h={0.3} />
      <Stool p={[-0.85, 0, 1.95]} c="#ff8fab" h={0.3} />
      <group ref={atTable} visible={false}>
        <Npc look={NPC_LOOKS[0]} ctl={npc[3]} p={[-0.85, 0, 1.95]} ry={-0.87} lines={['Trưa nay ăn gì ngon thế?', 'Chia mình miếng trứng 🍳']} />
        <Npc look={NPC_LOOKS[2]} ctl={npc[4]} p={[-1.86, 0, 1.73]} ry={0.44} lines={['Ăn xong ngủ trưa 15 phút nhé', 'Mời bạn!']} />
      </group>
      <group ref={boxes} visible={false}>
        <LunchBox p={[-1.85, 0.465, 2.52]} ry={Math.PI / 2} />
        <LunchBox p={[-1.62, 0.465, 2.16]} c="#57cc99" ry={0.44} />
        <LunchBox p={[-1.2, 0.465, 2.28]} c="#ff8fab" ry={-0.87} />
      </group>
      <group ref={teas} visible={false}>
        <Mug p={[-1.9, 0.465, 2.42]} c="#ffffff" drink="#d9a441" />
        <Mug p={[-1.62, 0.465, 2.14]} c="#57cc99" drink="#d9a441" />
        <Mug p={[-1.2, 0.465, 2.26]} c="#ff8fab" drink="#d9a441" />
      </group>

      {/* Tủ rack, cây nước, góc cà phê */}
      <ServerRack p={[-4.4, 0, -3.1]} units={9} />
      <ServerRack p={[-3.5, 0, -3.1]} units={9} />
      <group position={[-0.55, 0, -3.25]}>
        <RBox a={[0.42, 1.0, 0.42, 0.05]} p={[0, 0.5, 0]} c="#ffffff" o={O} />
        <Cyl a={[0.17, 0.17, 0.46]} p={[0, 1.25, 0]} c="#8fd3ff" opacity={0.75} o={O} />
        <Cyl a={[0.1, 0.17, 0.08]} p={[0, 1.02, 0]} c="#8fd3ff" opacity={0.75} />
        <Box a={[0.06, 0.05, 0.06]} p={[-0.08, 0.78, 0.23]} c="#ef476f" cast={false} />
        <Box a={[0.06, 0.05, 0.06]} p={[0.08, 0.78, 0.23]} c="#118ab2" cast={false} />
      </group>
      <group position={[4.35, 0, 1.2]} rotation={[0, -Math.PI / 2, 0]}>
        <RBox a={[1.7, 0.9, 0.6, 0.04]} p={[0, 0.45, 0]} c="#ffffff" o={O} />
        <RBox a={[1.76, 0.06, 0.66, 0.02]} p={[0, 0.93, 0]} c="#8d6e63" o={O} />
        <RBox a={[0.4, 0.46, 0.36, 0.05]} p={[-0.45, 1.19, -0.05]} c="#2c2f3a" o={O} />
        <Box a={[0.24, 0.1, 0.02]} p={[-0.45, 1.3, 0.135]} c="#ffd866" e="#ffd866" ei={1.2} cast={false} />
        <Cyl a={[0.05, 0.05, 0.1]} p={[-0.45, 1.02, 0.14]} c="#ffffff" />
        {/* Ngày Tết chỗ này bày khay mứt và bánh chưng. */}
        {season !== 'tet' && (
          <>
            <Mug p={[0.1, 0.96, 0.1]} c="#ffd166" />
            <Mug p={[0.28, 0.96, -0.05]} c="#80ed99" />
            <Mug p={[0.46, 0.96, 0.12]} c="#ff8fab" />
          </>
        )}
        <Plant p={[0.7, 0.96, -0.1]} kind="bush" s={0.5} pot="#ffffff" />
      </group>

      {/* Góc nghỉ: ghế lười và cây */}
      <Ball a={0.5} p={[3.6, 0.28, 2.7]} s={[1.1, 0.62, 1.1]} c="#ff9f6e" o={O} />
      <Ball a={0.42} p={[2.5, 0.24, 3.0]} s={[1.1, 0.62, 1.1]} c="#9b5de5" o={O} />
      <Plant p={[-4.5, 0, 3.1]} kind="monstera" s={1.5} pot="#e76f51" />
      <Plant p={[4.5, 0, -3.1]} kind="tall" s={1.3} pot="#ffffff" />
      {/* Mùa Noel / Tết: cây thông hoặc cây quất đứng thay chậu cây này. */}
      {season !== 'noel' && season !== 'tet' && <Plant p={[-2.2, 0, -3.2]} kind="bush" s={1.1} pot="#9ad1d4" />}
      <OfficeSeason season={season} />
    </Shell>
  );
}
