import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { NPC_LOOKS, makeCtl } from '../character/Character';
import { env } from '../core/env';
import { stage } from '../core/stage';
import { terms } from '../terminal/engine';
import { Ball, Box, Cyl, RBox } from '../toon/toon';
import {
  CeilingLamp,
  Laptop,
  Mug,
  Npc,
  O,
  Plant,
  Poster,
  Shelf,
  Shell,
  Steam,
  WindowPane,
  floorTex,
  type CamDef,
  type SpotDef,
} from './common';
import { CafeSeason, KumquatTree, useSeason } from './Seasonal';

const W = 8.6;
const D = 6.2;

export const CAFE_SPOTS: Record<string, SpotDef> = {
  seat: { p: [-3.72, 0, 0.5], ry: Math.PI / 2, seat: 0.56 },
};

export const CAFE_CAM: CamDef = { focus: [-1.9, 1.0, 0.1], pos: [4.6, 4.8, 7.4] };

const MENU = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#2b3a33';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffe8b6';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('MENU', 20, 38);
  ctx.font = '17px sans-serif';
  const items: [string, string][] = [
    ['Cà phê sữa đá', '29k'],
    ['Nâu đá', '25k'],
    ['Bạc xỉu', '32k'],
    ['Cốt dừa cà phê', '39k'],
    ['Trà đào cam sả', '35k'],
    ['Bánh mì chảo', '45k'],
  ];
  items.forEach(([name, price], i) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillText(name, 20, 72 + i * 27);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(price, w - 58, 72 + i * 27);
  });
};

const SIGN = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#2a1f2d';
  ctx.fillRect(0, 0, w, h);
  ctx.shadowColor = '#ffb347';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffd89b';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CÀ PHÊ ☕', w / 2, h / 2 + 16);
};

function Table({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <Cyl a={[0.44, 0.44, 0.05]} p={[0, 0.735, 0]} c="#e8c9a1" o={O} seg={24} />
      <Cyl a={[0.04, 0.04, 0.7]} p={[0, 0.36, 0]} c="#2c2f3a" />
      <Cyl a={[0.24, 0.26, 0.03]} p={[0, 0.015, 0]} c="#2c2f3a" />
    </group>
  );
}

function CafeChair({ x, z, ry, c }: { x: number; z: number; ry: number; c: string }) {
  return (
    <group position={[x, 0, z]} rotation={[0, ry, 0]}>
      <RBox a={[0.44, 0.06, 0.44, 0.03]} p={[0, 0.43, 0]} c={c} o={O} />
      <RBox a={[0.44, 0.44, 0.05, 0.03]} p={[0, 0.72, -0.21]} c={c} o={O} />
      {[
        [-0.18, -0.18],
        [0.18, -0.18],
        [-0.18, 0.18],
        [0.18, 0.18],
      ].map(([px, pz], i) => (
        <Cyl key={i} a={[0.02, 0.02, 0.42]} p={[px, 0.21, pz]} c="#8d6e63" />
      ))}
    </group>
  );
}

export function CafeSet() {
  const floor = useMemo(() => floorTex('checker', '#f3e9dc', '#d9c2a7', [5, 4]), []);
  const term = terms.cafe;
  const season = useSeason();
  const friend = useRef<Group>(null);
  const work = useRef<Group>(null);
  const npc = useMemo(
    () => [
      makeCtl({ pose: 'cook', phase: 2.2, mood: 'happy' }),
      makeCtl({ pose: 'phone', prop: 'phone', phase: 5.5 }),
      makeCtl({ pose: 'drinkSit', prop: 'cup', phase: 9.1, mood: 'happy' }),
      makeCtl({ pose: 'talk', seat: 0.56, phase: 4.4, mood: 'happy' }),
    ],
    [],
  );
  useFrame((state) => {
    npc[0].pose = Math.sin(state.clock.elapsedTime * 0.11) > 0.2 ? 'cook' : 'stand';
    npc[0].santaHat = season === 'noel';
    // Tối đi với bạn: cất laptop, có người ngồi đối diện.
    friend.current!.visible = stage.flags.friend;
    work.current!.visible = !stage.flags.friend;
    const sipping = Math.sin(state.clock.elapsedTime * 0.19) > 0.5;
    npc[3].pose = sipping ? 'drinkSit' : 'talk';
    npc[3].prop = sipping ? 'cup' : 'none';
  });
  const lampPower = () => 0.2 + (env.lampsOn ? 0.8 : 0);

  return (
    <Shell w={W} d={D} floor={floor} wall="#fff4e0" dado="#7fb69b">
      <CeilingLamp p={[-2.9, 2.55, 0.5]} power={lampPower} strength={6} shade="#ff9f6e" />
      <CeilingLamp p={[0.4, 2.55, 1.0]} power={lampPower} strength={6} shade="#ffd166" />
      <CeilingLamp p={[0.4, 2.55, -1.7]} power={lampPower} strength={5} shade="#7fb69b" />

      {/* Ghế băng và bàn của nhân vật chính, cạnh cửa sổ */}
      <WindowPane p={[-4.28, 1.95, 0.5]} r={[0, Math.PI / 2, 0]} size={[3.2, 1.35]} curtain="#ffd6a5" />
      <RBox a={[0.62, 0.46, 3.6, 0.06]} p={[-3.95, 0.23, 0.5]} c="#7fb69b" o={O} />
      <RBox a={[0.16, 0.6, 3.6, 0.06]} p={[-4.18, 0.75, 0.5]} c="#7fb69b" o={O} />
      <Ball a={0.2} p={[-3.95, 0.56, 1.9]} s={[1, 0.6, 1]} c="#ffd166" o={O} />
      <Ball a={0.2} p={[-3.95, 0.56, -0.9]} s={[1, 0.6, 1]} c="#ff8fab" o={O} />
      <Table x={-3.0} z={0.5} />
      <group ref={work}>
        <Laptop p={[-3.05, 0.76, 0.5]} r={[0, -Math.PI / 2, 0]} term={term} />
      </group>
      <group ref={friend} visible={false}>
        <CafeChair x={-2.2} z={0.5} ry={-Math.PI / 2} c="#ff9f6e" />
        <Npc look={NPC_LOOKS[1]} ctl={npc[3]} p={[-2.2, 0, 0.5]} ry={-Math.PI / 2} lines={['Lâu lắm mới gặp nhau!', 'Kể nốt chuyện hôm trước đi']} />
      </group>
      <group position={[-2.85, 0.76, 0.98]}>
        <Cyl a={[0.055, 0.045, 0.14]} p={[0, 0.07, 0]} c="#b5651d" opacity={0.85} o={0.012} />
        <Cyl a={[0.05, 0.05, 0.03]} p={[0, 0.13, 0]} c="#f5e6cc" />
        <Cyl a={[0.006, 0.006, 0.2]} p={[0.02, 0.16, 0]} r={[0, 0, -0.25]} c="#ef476f" />
      </group>
      <Mug p={[-2.8, 0.76, 0.08]} c="#ffffff" />
      <Steam p={[-2.8, 0.9, 0.08]} />

      {/* Bàn khách */}
      <Table x={-0.2} z={1.3} />
      <CafeChair x={-0.95} z={1.3} ry={Math.PI / 2} c="#ff9f6e" />
      <CafeChair x={0.55} z={1.3} ry={-Math.PI / 2} c="#ff9f6e" />
      <Npc look={NPC_LOOKS[5]} ctl={npc[1]} p={[-0.95, 0, 1.3]} ry={Math.PI / 2} lines={['Quán này bánh ngon lắm 🍰', 'Bọn mình ngồi đây hơi lâu rồi']} />
      <Npc look={NPC_LOOKS[4]} ctl={npc[2]} p={[0.55, 0, 1.3]} ry={-Math.PI / 2} lines={['Cho xin mật khẩu wifi?', 'Chụp hộ mình tấm ảnh 📸']} />
      <Mug p={[-0.3, 0.76, 1.2]} c="#ffd166" />
      <Table x={2.6} z={2.2} />
      <CafeChair x={2.6} z={1.45} ry={0} c="#7fb69b" />
      <CafeChair x={2.6} z={2.95} ry={Math.PI} c="#7fb69b" />
      <Plant p={[2.6, 0.76, 2.2]} kind="cactus" s={0.4} pot="#ffffff" />

      {/* Quầy pha chế */}
      <RBox a={[3.3, 1.0, 0.8, 0.05]} p={[2.3, 0.5, -1.85]} c="#8d6e63" o={O} />
      <RBox a={[3.4, 0.07, 0.9, 0.02]} p={[2.3, 1.03, -1.85]} c="#f3e9dc" o={O} />
      <RBox a={[0.62, 0.5, 0.46, 0.06]} p={[1.35, 1.32, -1.95]} c="#e63946" o={O} />
      <Cyl a={[0.05, 0.05, 0.16]} p={[1.22, 1.14, -1.68]} c="#c9ced6" />
      <Cyl a={[0.05, 0.05, 0.16]} p={[1.48, 1.14, -1.68]} c="#c9ced6" />
      <Box a={[0.5, 0.05, 0.02]} p={[1.35, 1.48, -1.71]} c="#2c2f3a" cast={false} />
      <Steam p={[1.35, 1.6, -1.95]} s={1.2} />
      <RBox a={[0.9, 0.42, 0.5, 0.04]} p={[3.2, 1.27, -1.85]} c="#d9f1ff" opacity={0.55} o={O} />
      <Ball a={0.09} p={[3.0, 1.15, -1.85]} s={[1, 0.6, 1]} c="#f4a261" />
      <Ball a={0.09} p={[3.25, 1.15, -1.8]} s={[1, 0.6, 1]} c="#ffd6a5" />
      <Ball a={0.08} p={[3.45, 1.15, -1.9]} s={[1, 0.7, 1]} c="#ff8fab" />
      <RBox a={[0.3, 0.24, 0.04, 0.02]} p={[2.25, 1.2, -1.6]} r={[-0.3, 0, 0]} c="#2c2f3a" o={0.012} />
      <Npc look={NPC_LOOKS[3]} ctl={npc[0]} p={[2.2, 0, -2.62]} lines={['Bạn uống gì ạ? ☕', 'Bạc xỉu hôm nay ngon lắm!', 'Mật khẩu wifi ghi trên bảng ạ']} />

      {/* Tường sau: menu, biển hiệu, kệ */}
      <Poster p={[2.6, 2.3, -3.08]} size={[1.9, 1.5]} frame="#8d6e63" draw={MENU} px={320} />
      <Poster p={[-1.4, 2.45, -3.08]} size={[2.2, 0.8]} frame="#2a1f2d" draw={SIGN} glow px={384} />
      <Shelf p={[-1.4, 1.55, -3.09]} w={1.9} items={6} />
      <Plant p={[-0.6, 1.58, -2.95]} kind="bush" s={0.5} pot="#ffffff" />
      <Plant p={[-3.7, 0, 2.7]} kind="monstera" s={1.6} pot="#e76f51" />
      {/* Ngày Tết cây quất thay chậu cây cao để không che câu đối. */}
      {season === 'tet' ? <KumquatTree p={[0.3, 0, -2.7]} s={0.85} /> : <Plant p={[0.3, 0, -2.75]} kind="tall" s={1.2} pot="#ffd166" />}
      <CafeSeason season={season} />
      <Plant p={[3.9, 0, 2.75]} kind="bush" s={1.2} pot="#7fb69b" />
    </Shell>
  );
}
