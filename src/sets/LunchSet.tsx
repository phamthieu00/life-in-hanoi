import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { NPC_LOOKS, makeCtl } from '../character/Character';
import { Motorbike } from '../character/Motorbike';
import { ME } from '../config/me';
import { env } from '../core/env';
import { stage } from '../core/stage';
import { Ball, Box, Cone, Cyl, RBox } from '../toon/toon';
import { Bowl, CeilingLamp, Npc, O, Poster, Steam, Stool, type CamDef, type SpotDef } from './common';
import { LunchSeason, useSeason } from './Seasonal';
import { PassingVendor } from '../world/Vendors';
import { Awning, Glass, House, LowTable, Pavement, StreetTree } from './street';

export const LUNCH_SPOTS: Record<string, SpotDef> = {
  stool: { p: [0.3, 0, -1.95], ry: 0, seat: 0.42 },
};

export const LUNCH_CAM: CamDef = { focus: [-0.4, 1.2, -1.9], pos: [5.4, 5.2, 7.8] };

const SIGN = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#c1121f';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PHỞ BÒ', w / 2, 50);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('BÚN CHẢ · TRÀ ĐÁ', w / 2, 84);
};

/** Quán phở vỉa hè gần văn phòng. */
export function LunchSet() {
  const bowls = useRef<Group>(null);
  const teas = useRef<Group>(null);
  const eating = useRef(true);
  const season = useSeason();
  const npc = useMemo(
    () => [
      makeCtl({ pose: 'eat', seat: 0.42, prop: 'chopsticks', phase: 1.7, mood: 'yum' }),
      makeCtl({ pose: 'talk', seat: 0.42, phase: 3.3, mood: 'happy' }),
      makeCtl({ pose: 'cook', prop: 'ladle', phase: 6.1 }),
      makeCtl({ pose: 'phone', seat: 0.42, prop: 'phone', phase: 8.8 }),
    ],
    [],
  );

  useFrame(() => {
    const tea = stage.flags.tea;
    eating.current = !tea;
    bowls.current!.visible = !tea;
    teas.current!.visible = tea;
    npc[0].pose = tea ? 'talk' : 'eat';
    npc[0].prop = tea ? 'none' : 'chopsticks';
    npc[0].mood = tea ? 'happy' : 'yum';
    npc[2].santaHat = season === 'noel';
  });

  const lampPower = () => (env.lampsOn ? 1 : 0);

  return (
    <group>
      <Pavement />
      <PassingVendor />

      {/* Dãy nhà phía sau */}
      <House x={-5.2} w={4.6} h={9.6} floors={3} seed={11} tint="#f8e6a8" />
      <House x={-0.4} w={5.0} h={12.6} floors={4} seed={23} tint="#d3ead8" />
      <House x={4.9} w={5.6} h={9.8} floors={3} seed={37} tint="#f7d0b9" />

      {/* Mái bạt, biển hiệu, xe phở */}
      <Awning x0={-5.8} x1={0.6} />
      <Poster p={[-2.6, 3.7, -4.55]} size={[4.2, 1.2]} frame="#7a0c14" draw={SIGN} px={384} />
      <group position={[-3.9, 0, -3.1]}>
        <RBox a={[1.9, 0.85, 0.8, 0.05]} p={[0, 0.5, 0]} c="#f1faee" o={O} />
        <Box a={[1.9, 0.12, 0.8]} p={[0, 0.12, 0]} c="#457b9d" />
        <Cyl a={[0.16, 0.16, 0.06]} p={[-0.7, 0.14, 0.42]} r={[Math.PI / 2, 0, 0]} c="#23242c" />
        <Cyl a={[0.16, 0.16, 0.06]} p={[0.7, 0.14, 0.42]} r={[Math.PI / 2, 0, 0]} c="#23242c" />
        <RBox a={[1.0, 0.5, 0.6, 0.03]} p={[0.4, 1.18, 0]} c="#d9f1ff" opacity={0.5} o={O} />
        <Ball a={0.1} p={[0.2, 1.02, 0]} c="#6ab04c" />
        <Ball a={0.1} p={[0.45, 1.02, 0.1]} c="#f6e58d" />
        <Ball a={0.09} p={[0.7, 1.02, -0.05]} c="#eb4d4b" />
        <Cyl a={[0.3, 0.27, 0.45]} p={[-0.55, 1.15, 0]} c="#c9ced6" o={O} />
        <Cyl a={[0.27, 0.27, 0.02]} p={[-0.55, 1.37, 0]} c="#e9b872" />
        <Steam p={[-0.55, 1.45, 0]} s={2.2} />
        {[0, 1, 2, 3].map((i) => (
          <Cyl key={i} a={[0.13, 0.08, 0.05]} p={[1.15, 0.96 + i * 0.045, 0.2]} c="#ffffff" />
        ))}
      </group>
      <Npc look={NPC_LOOKS[0]} ctl={npc[2]} p={[-4.3, 0, -3.95]} ry={0.25} lines={['Ăn gì cô làm cho? 🍜', 'Thêm quẩy không cháu?']} />

      <LunchSeason season={season} />

      {/* Bàn của nhân vật chính */}
      <LowTable x={0.3} z={-1.2} />
      <Stool p={[0.3, 0, -1.95]} c="#e63946" h={0.3} />
      <Stool p={[1.4, 0, -1.35]} c="#e63946" h={0.3} />
      <Stool p={[-0.6, 0, -1.25]} c="#e63946" h={0.3} />
      <Npc look={NPC_LOOKS[1]} ctl={npc[0]} p={[1.4, 0, -1.35]} ry={-Math.PI / 2} lines={['Hôm nay đến lượt ai trả nhỉ?', 'Cay quá 🌶️']} />
      <Npc look={NPC_LOOKS[2]} ctl={npc[1]} p={[-0.6, 0, -1.25]} ry={Math.PI / 2} lines={['Cho em thêm trà đá!', 'Ăn nhanh còn về họp']} />
      <group ref={bowls}>
        <Bowl p={[0.3, 0.47, -1.38]} />
        <Steam p={[0.3, 0.62, -1.38]} on={eating} />
        <Bowl p={[0.68, 0.47, -1.28]} soup="#f0c27b" />
        <Bowl p={[-0.02, 0.47, -1.22]} />
      </group>
      <group ref={teas} visible={false}>
        <Glass p={[0.2, 0.47, -1.36]} />
        <Glass p={[0.62, 0.47, -1.2]} />
        <Glass p={[0.0, 0.47, -1.2]} />
        <Cyl a={[0.1, 0.1, 0.02]} p={[0.3, 0.48, -0.98]} c="#ffffff" />
        <Ball a={0.03} p={[0.27, 0.5, -0.98]} c="#3a2a1a" cast={false} />
        <Ball a={0.03} p={[0.33, 0.5, -0.95]} c="#3a2a1a" cast={false} />
      </group>
      <Cyl a={[0.045, 0.045, 0.12]} p={[0.56, 0.53, -0.95]} c="#e63946" />
      <Cyl a={[0.05, 0.05, 0.1]} p={[0.05, 0.52, -0.95]} c="#8d6e63" />

      {/* Ô che nắng mưa cho bàn của nhân vật chính */}
      <Cyl a={[0.22, 0.26, 0.12]} p={[1.0, 0.06, -2.1]} c="#5d6470" />
      <Cyl a={[0.03, 0.03, 3.1]} p={[1.0, 1.55, -2.1]} c="#c9ced6" />
      <Cone a={[1.9, 0.5]} p={[1.0, 3.1, -2.1]} c="#2a9d8f" o={O} />

      {/* Đèn quán, bật khi trời tối */}
      <CeilingLamp p={[0.75, 2.6, -1.75]} power={lampPower} strength={9} shade="#ffd166" />
      <CeilingLamp p={[-3.4, 2.35, -2.75]} power={lampPower} strength={7} shade="#e63946" />

      {/* Bàn bên cạnh */}
      <LowTable x={3.3} z={-2.3} />
      <Stool p={[3.3, 0, -3.05]} c="#ffd166" h={0.3} />
      <Stool p={[4.2, 0, -2.3]} c="#ffd166" h={0.3} />
      <Npc look={NPC_LOOKS[4]} ctl={npc[3]} p={[3.3, 0, -3.05]} lines={['Quán đông thế nhỉ', 'Một suất mang về ạ']} />
      <Glass p={[3.3, 0.47, -2.4]} />

      {/* Ấm trà đá, cây, cột điện, xe dựng vỉa hè */}
      <Stool p={[-1.6, 0, -2.6]} c="#3d9bff" h={0.3} />
      <Cyl a={[0.16, 0.18, 0.26]} p={[-1.6, 0.45, -2.6]} c="#c9ced6" o={0.014} />
      <Cyl a={[0.03, 0.02, 0.2]} p={[-1.4, 0.5, -2.6]} r={[0, 0, -1.0]} c="#c9ced6" />
      <StreetTree p={[-5.2, 0, -0.2]} />
      <group position={[-7.1, 0, 0.1]}>
        <Cyl a={[0.1, 0.13, 6]} p={[0, 3, 0]} c="#70757f" />
        <Box a={[1.6, 0.1, 0.1]} p={[0, 5.5, 0]} c="#5d6470" />
        <Box a={[0.5, 0.6, 0.4]} p={[0.35, 4.3, 0]} c="#8d949e" />
        {[0, 1, 2, 3].map((i) => (
          <Cyl key={i} a={[0.012, 0.012, 15]} p={[7.2, 5.3 - i * 0.22, (i - 1.5) * 0.12]} r={[0, 0, Math.PI / 2 + 0.01 * (i - 1)]} c="#23242c" cast={false} />
        ))}
      </group>
      <group position={[2.4, 0, -0.1]} rotation={[0, Math.PI / 2 + 0.1, -0.12]}>
        <Motorbike color={ME.bike.color} plate={ME.bike.plate} />
      </group>
      <group position={[3.9, 0, -0.1]} rotation={[0, Math.PI / 2 - 0.05, -0.12]}>
        <Motorbike color="#118ab2" plate="30-H7 123.45" />
      </group>
      <group position={[5.3, 0, -0.15]} rotation={[0, Math.PI / 2 + 0.02, -0.12]}>
        <Motorbike color="#f8f9fa" plate="29-P1 888.88" />
      </group>
    </group>
  );
}
