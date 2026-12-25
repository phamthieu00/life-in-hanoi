import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { NPC_LOOKS, makeCtl } from '../character/Character';
import { env } from '../core/env';
import { Ball, Box, Cyl, RBox } from '../toon/toon';
import { Tap } from './Tap';
import { CeilingLamp, Npc, O, Plant, Poster, Shell, WallClock, WindowPane, floorTex, type CamDef, type SpotDef } from './common';

const W = 8.6;
const D = 6.2;

export const GYM_SPOTS: Record<string, SpotDef> = {
  treadmill: { p: [-3.0, 0.2, -1.6], ry: 0 },
  dumbbell: { p: [-0.4, 0, -1.5], ry: 0 },
  squat: { p: [-0.9, 0, 0.6], ry: 0.5 },
  bench: { p: [1.9, 0.66, 0.9], ry: 0, lie: true, bubble: [0, 1.0, -0.5] },
  cooler: { p: [3.2, 0, -1.7], ry: -0.4 },
  mat: { p: [-2.5, 0.05, 1.6], ry: 0.6 },
  matLie: { p: [-2.1, 0.25, 2.2], ry: 0.6, lie: true, bubble: [-0.4, 1.1, -0.6] },
};

export const GYM_CAM: CamDef = { focus: [-0.3, 0.9, -0.2], pos: [4.8, 5.2, 7.6] };

const SIGN = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#2a1f2d';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NO PAIN NO GAIN', w / 2, h / 2 + 16);
};

function Treadmill({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <RBox a={[0.8, 0.18, 1.7, 0.06]} p={[0, 0.09, 0]} c="#33384a" o={O} />
      <Box a={[0.56, 0.02, 1.45]} p={[0, 0.19, 0]} c="#15171f" cast={false} />
      {[-0.36, 0.36].map((px) => (
        <group key={px}>
          <Cyl a={[0.035, 0.035, 1.0]} p={[px, 0.62, 0.68]} c="#c9ced6" />
          <Cyl a={[0.025, 0.025, 0.6]} p={[px, 1.0, 0.4]} r={[Math.PI / 2, 0, 0]} c="#c9ced6" />
        </group>
      ))}
      <RBox a={[0.78, 0.26, 0.08, 0.03]} p={[0, 1.14, 0.72]} r={[-0.35, 0, 0]} c="#f94f8a" o={O} />
    </group>
  );
}

function Bench({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      {/* Người nằm: đầu quay về -z, hông ở khoảng z - 0.52. */}
      <RBox a={[0.5, 0.12, 1.35, 0.05]} p={[0, 0.4, -0.75]} c="#e63946" o={O} />
      {[-1.3, -0.2].map((pz) => (
        <Box key={pz} a={[0.42, 0.34, 0.08]} p={[0, 0.17, pz]} c="#33384a" />
      ))}
    </group>
  );
}

function Rack({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      {[-0.95, 0.95].map((px) => (
        <Box key={px} a={[0.08, 0.95, 0.5]} p={[px, 0.47, 0]} c="#33384a" />
      ))}
      {[0.4, 0.85].map((y, row) => (
        <group key={y}>
          <Box a={[2.0, 0.06, 0.42]} p={[0, y, 0]} c="#9aa1ab" />
          {[-0.7, -0.23, 0.23, 0.7].map((px, i) => (
            <group key={px} position={[px, y + 0.12, 0]}>
              <Tap hit={{ a: [0.26, 0.26, 0.42] }} sound="clink" motion="hop" lines={[`${(row * 4 + i + 1) * 2} kg 💪`]} lift={0.4}>
                <Cyl a={[0.025, 0.025, 0.3]} r={[Math.PI / 2, 0, 0]} c="#b0b6c0" />
                {[-0.14, 0.14].map((pz) => (
                  <Cyl key={pz} a={[0.07 + 0.012 * i, 0.07 + 0.012 * i, 0.07]} p={[0, 0, pz]} r={[Math.PI / 2, 0, 0]} c={row ? '#f94f8a' : '#3d9bff'} o={0.012} />
                ))}
              </Tap>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

export function GymSet() {
  const floor = useMemo(() => floorTex('tile', '#4a4560', '#5d5878', [6, 4]), []);
  const npc = useMemo(
    () => [
      makeCtl({ pose: 'walk', phase: 3.1, mood: 'focus', headphones: true }),
      makeCtl({ pose: 'curl', prop: 'dumbbell', phase: 7.4, mood: 'focus' }),
    ],
    [],
  );
  useFrame((state) => {
    // Bạn tập bên cạnh: tập một lúc lại đứng nghỉ.
    const lifting = Math.sin(state.clock.elapsedTime * 0.14) > -0.3;
    npc[1].pose = lifting ? 'curl' : 'stand';
  });
  const lampPower = () => 0.35 + (env.lampsOn ? 0.65 : 0);

  return (
    <Shell w={W} d={D} floor={floor} wall="#f1eefb" dado="#f94f8a">
      <CeilingLamp p={[-2.6, 2.7, -0.4]} power={lampPower} strength={6} shade="#ffd166" />
      <CeilingLamp p={[1.6, 2.7, 0.2]} power={lampPower} strength={6} shade="#9bd4ff" />

      <WindowPane p={[-4.28, 1.9, 0.6]} r={[0, Math.PI / 2, 0]} size={[2.6, 1.3]} curtain="#9bd4ff" />

      {/* Gương trên tường sau */}
      <RBox a={[3.3, 1.9, 0.06, 0.03]} p={[-0.4, 1.3, -3.06]} c="#c9ced6" o={O} cast={false} />
      <Box a={[3.15, 1.75, 0.02]} p={[-0.4, 1.3, -3.02]} c="#cfeaf7" e="#cfeaf7" ei={0.25} cast={false} />
      <Box a={[0.06, 1.6, 0.01]} p={[-1.4, 1.3, -3.0]} r={[0, 0, -0.6]} c="#ffffff" cast={false} />

      <Poster p={[2.5, 2.35, -3.08]} size={[2.3, 0.7]} frame="#2a1f2d" draw={SIGN} glow px={448} />
      <WallClock p={[-3.0, 2.5, -3.08]} />

      <Treadmill x={-3.0} z={-1.6} />
      <Treadmill x={-1.95} z={-1.6} />
      <Npc look={NPC_LOOKS[1]} ctl={npc[0]} p={[-1.95, 0.2, -1.6]} lines={['Còn 2 km nữa!', 'Phù… chào bạn 😮‍💨']} />

      <Rack x={0.9} z={-2.55} />
      <Bench x={1.9} z={0.9} />
      <Npc look={NPC_LOOKS[5]} ctl={npc[1]} p={[3.5, 0, 0.1]} ry={-0.5} lines={['Đỡ mình hiệp cuối nhé?', 'Hôm nay ngày tay 💪']} />

      {/* Thảm giãn cơ, bóng tập, bình nước */}
      <RBox a={[1.0, 0.05, 1.6, 0.02]} p={[-2.5, 0.025, 1.6]} r={[0, 0.6, 0]} c="#57cc99" />
      <Ball a={0.38} p={[-3.7, 0.38, 2.4]} c="#9b5de5" o={O} />
      <group position={[3.75, 0, -2.3]}>
        <RBox a={[0.46, 0.95, 0.46, 0.05]} p={[0, 0.48, 0]} c="#ffffff" o={O} />
        <Cyl a={[0.19, 0.19, 0.42]} p={[0, 1.17, 0]} c="#7fd3ff" opacity={0.75} o={O} />
        <Box a={[0.08, 0.06, 0.04]} p={[0, 0.72, 0.25]} c="#3d9bff" />
      </group>
      <Plant p={[3.9, 0, 2.7]} kind="monstera" s={1.3} pot="#f94f8a" />
    </Shell>
  );
}
