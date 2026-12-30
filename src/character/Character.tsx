import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { ConeGeometry, Vector3, type Group, type Mesh } from 'three';
import { JACKET_COLORS, type Jacket } from '../core/outfit';
import { realNow } from '../core/reactions';
import { Ball, Box, Cap, Cone, Cyl, Dome, RBox, Torus, newToon, toonMat } from '../toon/toon';
import { blankPose, canWave, computePose, wave, type Pose, type PoseName } from './poses';

/** Áo mưa cánh dơi: hình nón hở đáy trùm qua vai. */
const RAIN_GEO = new ConeGeometry(0.66, 0.92, 18, 1, true);

export interface Look {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  shoes: string;
  glasses?: boolean;
  hairStyle?: 'short' | 'bun' | 'long' | 'cap';
}

export type Mood = 'normal' | 'happy' | 'panic' | 'sleep' | 'focus' | 'yum';
export type PropName =
  | 'none'
  | 'cup'
  | 'glass'
  | 'brush'
  | 'chopsticks'
  | 'phone'
  | 'can'
  | 'ladle'
  | 'dumbbell'
  | 'book'
  | 'lixi'
  | 'racket'
  | 'beer'
  | 'icecream';

/** Điều khiển nhân vật. Đối tượng thường, sửa trực tiếp mỗi khung hình. */
export interface CharCtl {
  pose: PoseName;
  seat: number;
  typing: number;
  mood: Mood;
  prop: PropName;
  helmet: boolean;
  raincoat: boolean;
  headphones: boolean;
  backpack: boolean;
  /** Mũ ông già Noel (tự ẩn khi đội mũ bảo hiểm). */
  santaHat: boolean;
  /** Áo khoác, khăn quàng, khẩu trang theo thời tiết (xem `src/core/outfit.ts`). */
  jacket: Jacket;
  scarf: boolean;
  mask: boolean;
  /** Lệch pha để các nhân vật không cử động giống hệt nhau. */
  phase: number;
  /** Pha bước chân khi đi bộ (xem PoseInput.step). */
  step?: number | null;
  /** Cú vung vợt và tốc độ chạy trên sân (xem PoseInput). */
  swing?: number | null;
  pace?: number;
  /** Vẫy tay chào người xem tới lúc này (giây thật, xem realNow). */
  waveUntil?: number;
}

const eyeline = new Vector3();

export function makeCtl(init: Partial<CharCtl> = {}): CharCtl {
  return {
    pose: 'stand',
    seat: 0.55,
    typing: 0,
    mood: 'normal',
    prop: 'none',
    helmet: false,
    raincoat: false,
    headphones: false,
    backpack: false,
    santaHat: false,
    jacket: 'none',
    scarf: false,
    mask: false,
    phase: 0,
    ...init,
  };
}

const O = 0.016;

function Dumbbell() {
  return (
    <>
      <Cyl a={[0.022, 0.022, 0.24]} p={[0, 0.02, 0]} r={[0, 0, Math.PI / 2]} c="#b0b6c0" />
      <Cyl a={[0.075, 0.075, 0.06]} p={[0.12, 0.02, 0]} r={[0, 0, Math.PI / 2]} c="#33384a" o={O} />
      <Cyl a={[0.075, 0.075, 0.06]} p={[-0.12, 0.02, 0]} r={[0, 0, Math.PI / 2]} c="#33384a" o={O} />
    </>
  );
}
const POSE_KEYS = Object.keys(blankPose()) as (keyof Pose)[];

export function Character({ look, ctl, helmetColor = '#f5f5f5' }: { look: Look; ctl: CharCtl; helmetColor?: string }) {
  const hips = useRef<Group>(null);
  const torso = useRef<Group>(null);
  const head = useRef<Group>(null);
  const aL = useRef<Group>(null);
  const aR = useRef<Group>(null);
  const fL = useRef<Group>(null);
  const fR = useRef<Group>(null);
  const lL = useRef<Group>(null);
  const lR = useRef<Group>(null);
  const sL = useRef<Group>(null);
  const sR = useRef<Group>(null);
  const eyeL = useRef<Mesh>(null);
  const eyeR = useRef<Mesh>(null);
  const browL = useRef<Mesh>(null);
  const browR = useRef<Mesh>(null);
  const smile = useRef<Mesh>(null);
  const mouthO = useRef<Mesh>(null);
  const helmet = useRef<Group>(null);
  const tuft = useRef<Group>(null);
  const santa = useRef<Group>(null);
  const raincoat = useRef<Mesh>(null);
  const phones = useRef<Group>(null);
  const pack = useRef<Mesh>(null);
  const coat = useRef<(Mesh | null)[]>([]);
  const coatBody = useRef<Mesh>(null);
  const scarf = useRef<Group>(null);
  const mask = useRef<Mesh>(null);
  // Vật liệu riêng của từng nhân vật để đổi màu theo loại áo.
  const coatMat = useMemo(() => newToon(JACKET_COLORS.light), []);
  const worn = useRef<Jacket>('none');
  const props = useRef<Record<string, Group | null>>({});

  const cur = useMemo(() => blankPose(), []);
  const target = useMemo(() => blankPose(), []);
  const first = useRef(true);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime + ctl.phase;
    computePose(target, ctl.pose, t, ctl);
    const waving = realNow() < (ctl.waveUntil ?? 0) && canWave(ctl.pose);
    if (waving) {
      // Ngoảnh về phía camera rồi vẫy tay phải.
      eyeline.copy(state.camera.position);
      hips.current!.parent!.worldToLocal(eyeline);
      wave(target, t, Math.atan2(eyeline.x, eyeline.z));
    }
    const k = first.current ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 11);
    first.current = false;
    for (const key of POSE_KEYS) cur[key] += (target[key] - cur[key]) * k;

    hips.current!.position.y = cur.y;
    torso.current!.rotation.set(cur.lean, cur.twist, cur.roll);
    head.current!.rotation.set(cur.hx, cur.hy, cur.hz);
    aL.current!.rotation.set(cur.alx, 0, cur.alz);
    aR.current!.rotation.set(cur.arx, 0, cur.arz);
    fL.current!.rotation.x = cur.fl;
    fR.current!.rotation.x = cur.fr;
    lL.current!.rotation.set(cur.llx, 0, cur.llz);
    lR.current!.rotation.set(cur.lrx, 0, cur.lrz);
    sL.current!.rotation.x = cur.sl;
    sR.current!.rotation.x = cur.sr;

    // Mặt: chớp mắt và biểu cảm.
    const mood = waving ? 'happy' : ctl.mood;
    const blink = (t * 0.37 + ctl.phase) % 1 < 0.035 ? 0.12 : 1;
    let eye = blink;
    let brow = 0;
    let browY = 0;
    if (mood === 'sleep') eye = 0.1;
    else if (mood === 'happy' || mood === 'yum') eye = Math.min(blink, 0.45);
    else if (mood === 'panic') {
      eye = 1.45;
      brow = 0.45;
      browY = 0.035;
    } else if (mood === 'focus') {
      eye = Math.min(blink, 0.8);
      brow = -0.22;
      browY = -0.012;
    }
    eyeL.current!.scale.y = eyeR.current!.scale.y = 1.25 * eye;
    browL.current!.rotation.z = brow;
    browR.current!.rotation.z = -brow;
    browL.current!.position.y = browR.current!.position.y = 0.405 + browY;
    const open = mood === 'panic' || mood === 'sleep';
    mouthO.current!.visible = open;
    smile.current!.visible = !open;
    mouthO.current!.scale.setScalar(mood === 'sleep' ? 0.55 + Math.sin(t * 1.1) * 0.15 : 1.25);

    helmet.current!.visible = ctl.helmet;
    tuft.current!.visible = !ctl.helmet;
    santa.current!.visible = ctl.santaHat && !ctl.helmet;
    raincoat.current!.visible = ctl.raincoat;
    phones.current!.visible = ctl.headphones && !ctl.helmet;
    pack.current!.visible = ctl.backpack;
    if (worn.current !== ctl.jacket) {
      worn.current = ctl.jacket;
      const on = ctl.jacket !== 'none';
      coatBody.current!.visible = on;
      for (const part of coat.current) if (part) part.visible = on;
      if (ctl.jacket !== 'none') coatMat.color.set(JACKET_COLORS[ctl.jacket]);
      // Áo phao thì phồng hơn hẳn.
      const puff = ctl.jacket === 'puffer' ? 1.09 : 1;
      coatBody.current!.scale.set(1.2 * puff, 1.05, 1.0 * puff);
      for (const part of coat.current) part?.scale.set(puff, 1, puff);
    }
    scarf.current!.visible = ctl.scarf;
    mask.current!.visible = ctl.mask;
    for (const name in props.current) {
      const g = props.current[name];
      // Đồ cầm cả hai tay có thêm bản cho tay trái, tên kết thúc bằng "Left".
      if (g) g.visible = (name === ctl.prop && !waving) || name === `${ctl.prop}Left`;
    }
  });

  const style = look.hairStyle ?? 'short';
  const setProp = (name: string) => (g: Group | null) => {
    props.current[name] = g;
  };
  const coatPart = (i: number) => (m: Mesh | null) => {
    coat.current[i] = m;
  };

  return (
    <group ref={hips} position={[0, 0.52, 0]}>
      <group ref={torso}>
        {/* Thân */}
        <Cap a={[0.2, 0.2]} p={[0, 0.2, 0]} s={[1.08, 1, 0.88]} c={look.shirt} o={O} />
        <Ball a={0.2} p={[0, 0.02, 0]} s={[1.06, 0.62, 0.9]} c={look.pants} o={O} />
        <Cyl a={[0.07, 0.08, 0.08]} p={[0, 0.43, 0]} c={look.skin} />
        <RBox meshRef={pack} a={[0.3, 0.36, 0.16, 0.05]} p={[0, 0.22, -0.24]} c="#ffb703" o={O} visible={false} />
        {/* Áo khoác: trùm ngoài áo, tay dài che cả cẳng tay */}
        <Cap meshRef={coatBody} a={[0.2, 0.2]} p={[0, 0.215, 0]} s={[1.2, 1.05, 1]} mat={coatMat} o={O} visible={false} />
        {/* Khăn quàng */}
        <group ref={scarf} visible={false}>
          <Torus a={[0.175, 0.062]} p={[0, 0.462, 0.01]} r={[Math.PI / 2, 0, 0]} c="#e63946" o={O} />
          <RBox a={[0.09, 0.22, 0.05, 0.02]} p={[0.1, 0.33, 0.225]} r={[0.1, 0, -0.12]} c="#e63946" o={O} />
        </group>
        <mesh
          ref={raincoat}
          position={[0, 0.02, 0.06]}
          scale={[1, 1, 1.3]}
          visible={false}
          geometry={RAIN_GEO}
          material={toonMat('#8fd6ff', { opacity: 0.72, double: true })}
          dispose={null}
        />

        {/* Đầu */}
        <group ref={head} position={[0, 0.44, 0]}>
          <Ball a={0.34} p={[0, 0.3, 0]} s={[1, 0.94, 0.96]} c={look.skin} o={O} />
          <Ball a={0.06} p={[0.335, 0.27, 0]} c={look.skin} />
          <Ball a={0.06} p={[-0.335, 0.27, 0]} c={look.skin} />

          {/* Tóc */}
          <group ref={tuft}>
            {style === 'cap' ? (
              <>
                <Dome a={[0.365, Math.PI * 0.5]} p={[0, 0.32, 0]} c={look.hair} o={O} />
                <RBox a={[0.34, 0.04, 0.2, 0.02]} p={[0, 0.36, 0.38]} c={look.hair} o={O} />
              </>
            ) : (
              <>
                <Dome a={[0.365, Math.PI * 0.56]} p={[0, 0.31, -0.03]} r={[-0.3, 0, 0]} c={look.hair} o={O} />
                <Ball a={0.15} p={[0.09, 0.52, 0.22]} s={[1.5, 0.5, 0.7]} c={look.hair} />
                <Cone a={[0.055, 0.13]} p={[-0.03, 0.69, -0.02]} r={[0, 0, 0.35]} c={look.hair} />
                {style === 'bun' && <Ball a={0.14} p={[0, 0.62, -0.2]} c={look.hair} o={O} />}
                {style === 'long' && <RBox a={[0.56, 0.46, 0.2, 0.09]} p={[0, 0.14, -0.2]} c={look.hair} o={O} />}
              </>
            )}
          </group>

          {/* Mũ bảo hiểm */}
          <group ref={helmet} visible={false}>
            <Dome a={[0.4, Math.PI * 0.56]} p={[0, 0.31, -0.01]} r={[-0.12, 0, 0]} c={helmetColor} o={O} />
            <RBox a={[0.36, 0.035, 0.16, 0.015]} p={[0, 0.4, 0.37]} r={[0.2, 0, 0]} c="#333a48" />
            <Box a={[0.05, 0.02, 0.7]} p={[0, 0.62, -0.02]} r={[0, 0, 0]} c="#e63946" />
          </group>

          {/* Mũ ông già Noel */}
          <group ref={santa} visible={false} position={[0, 0.3, -0.02]} rotation={[-0.2, 0, 0.1]}>
            <Cone a={[0.31, 0.4]} p={[0, 0.4, 0]} c="#e63946" o={O} seg={16} />
            <Cone a={[0.115, 0.26]} p={[0.11, 0.6, 0]} r={[0, 0, -1.15]} c="#e63946" o={O} />
            <Torus a={[0.315, 0.062]} p={[0, 0.2, 0]} r={[Math.PI / 2, 0, 0]} c="#ffffff" o={O} />
            <Ball a={0.08} p={[0.25, 0.54, 0]} c="#ffffff" o={O} />
          </group>

          {/* Tai nghe */}
          <group ref={phones} visible={false}>
            <Torus a={[0.36, 0.026]} arc={Math.PI} p={[0, 0.3, 0]} c="#2f3340" />
            <Cyl a={[0.085, 0.085, 0.07]} p={[0.355, 0.27, 0]} r={[0, 0, Math.PI / 2]} c="#ff5d73" o={O} />
            <Cyl a={[0.085, 0.085, 0.07]} p={[-0.355, 0.27, 0]} r={[0, 0, Math.PI / 2]} c="#ff5d73" o={O} />
          </group>

          {/* Mặt */}
          <Ball meshRef={eyeL} a={0.05} p={[0.125, 0.29, 0.3]} s={[1, 1.25, 0.5]} c="#1d1a26" cast={false} />
          <Ball meshRef={eyeR} a={0.05} p={[-0.125, 0.29, 0.3]} s={[1, 1.25, 0.5]} c="#1d1a26" cast={false} />
          <Ball a={0.016} p={[0.14, 0.315, 0.33]} c="#ffffff" e="#ffffff" ei={0.6} cast={false} />
          <Ball a={0.016} p={[-0.11, 0.315, 0.33]} c="#ffffff" e="#ffffff" ei={0.6} cast={false} />
          <Box meshRef={browL} a={[0.1, 0.024, 0.02]} p={[0.125, 0.405, 0.305]} c={look.hair} cast={false} />
          <Box meshRef={browR} a={[0.1, 0.024, 0.02]} p={[-0.125, 0.405, 0.305]} c={look.hair} cast={false} />
          <Ball a={0.05} p={[0.215, 0.2, 0.262]} s={[1, 0.6, 0.3]} c="#ff9aa8" cast={false} />
          <Ball a={0.05} p={[-0.215, 0.2, 0.262]} s={[1, 0.6, 0.3]} c="#ff9aa8" cast={false} />
          <Torus
            meshRef={smile}
            a={[0.045, 0.013]}
            arc={Math.PI}
            p={[0, 0.19, 0.318]}
            r={[0, 0, Math.PI]}
            c="#8a3b3b"
            cast={false}
          />
          <Ball meshRef={mouthO} a={0.034} p={[0, 0.165, 0.318]} s={[1, 1.2, 0.4]} c="#8a3b3b" cast={false} visible={false} />
          {/* Khẩu trang che kín mũi miệng */}
          <Ball meshRef={mask} a={0.13} p={[0, 0.185, 0.258]} s={[1.5, 0.82, 0.62]} c="#eaf2f8" o={O} cast={false} visible={false} />
          {look.glasses && (
            <>
              <Torus a={[0.088, 0.012]} p={[0.125, 0.29, 0.325]} c="#22222c" cast={false} />
              <Torus a={[0.088, 0.012]} p={[-0.125, 0.29, 0.325]} c="#22222c" cast={false} />
              <Box a={[0.08, 0.012, 0.012]} p={[0, 0.3, 0.335]} c="#22222c" cast={false} />
            </>
          )}
        </group>

        {/* Tay trái (+x) */}
        <group ref={aL} position={[0.255, 0.33, 0]}>
          <Cap a={[0.07, 0.11]} p={[0, -0.1, 0]} c={look.shirt} o={O} />
          <Cap meshRef={coatPart(0)} a={[0.084, 0.11]} p={[0, -0.1, 0]} mat={coatMat} o={O} visible={false} />
          <group ref={fL} position={[0, -0.21, 0]}>
            <Cap a={[0.06, 0.1]} p={[0, -0.09, 0]} c={look.skin} o={O} />
            <Cap meshRef={coatPart(1)} a={[0.073, 0.085]} p={[0, -0.075, 0]} mat={coatMat} o={O} visible={false} />
            <Ball a={0.075} p={[0, -0.2, 0]} c={look.skin} o={O} />
            <group ref={setProp('dumbbellLeft')} visible={false} position={[0, -0.22, 0.02]}>
              <Dumbbell />
            </group>
          </group>
        </group>

        {/* Tay phải (-x), cầm đồ */}
        <group ref={aR} position={[-0.255, 0.33, 0]}>
          <Cap a={[0.07, 0.11]} p={[0, -0.1, 0]} c={look.shirt} o={O} />
          <Cap meshRef={coatPart(2)} a={[0.084, 0.11]} p={[0, -0.1, 0]} mat={coatMat} o={O} visible={false} />
          <group ref={fR} position={[0, -0.21, 0]}>
            <Cap a={[0.06, 0.1]} p={[0, -0.09, 0]} c={look.skin} o={O} />
            <Cap meshRef={coatPart(3)} a={[0.073, 0.085]} p={[0, -0.075, 0]} mat={coatMat} o={O} visible={false} />
            <Ball a={0.075} p={[0, -0.2, 0]} c={look.skin} o={O} />
            <group position={[0, -0.22, 0.04]}>
              <group ref={setProp('dumbbell')} visible={false}>
                <Dumbbell />
              </group>
              <group ref={setProp('cup')} visible={false} rotation={[1.25, 0, 0]}>
                <Cyl a={[0.055, 0.045, 0.1]} p={[0, 0.03, 0]} c="#ffffff" o={O} />
                <Cyl a={[0.047, 0.047, 0.01]} p={[0, 0.082, 0]} c="#5a3a22" />
                <Torus a={[0.03, 0.01]} p={[-0.06, 0.03, 0]} c="#ffffff" />
              </group>
              <group ref={setProp('glass')} visible={false} rotation={[1.25, 0, 0]}>
                <Cyl a={[0.05, 0.04, 0.13]} p={[0, 0.04, 0]} c="#d9a441" opacity={0.75} />
                <Cyl a={[0.052, 0.042, 0.135]} p={[0, 0.04, 0]} c="#ffffff" opacity={0.3} />
              </group>
              <group ref={setProp('brush')} visible={false} rotation={[0.3, 0, 1.2]}>
                <Box a={[0.02, 0.2, 0.02]} p={[0, 0.06, 0]} c="#4cc9f0" />
                <Box a={[0.03, 0.05, 0.03]} p={[0, 0.17, 0.01]} c="#ffffff" />
              </group>
              <group ref={setProp('chopsticks')} visible={false} rotation={[0.9, 0, 0.2]}>
                <Cyl a={[0.008, 0.006, 0.26]} p={[0.012, 0.1, 0]} c="#c58b4e" />
                <Cyl a={[0.008, 0.006, 0.26]} p={[-0.012, 0.1, 0.01]} r={[0, 0, 0.06]} c="#c58b4e" />
              </group>
              <group ref={setProp('phone')} visible={false} rotation={[1.1, 0, 0]}>
                <RBox a={[0.085, 0.16, 0.014, 0.006]} p={[0, 0.06, 0]} c="#22242e" o={O} />
                <Box a={[0.07, 0.14, 0.004]} p={[0, 0.06, -0.009]} c="#9bd4ff" e="#9bd4ff" ei={0.9} />
              </group>
              {/* Sách mở, cầm bằng hai tay: lệch về giữa người. */}
              <group ref={setProp('book')} visible={false} position={[0.14, 0.02, 0.05]} rotation={[0.75, 0, 0]}>
                {[1, -1].map((side) => (
                  <group key={side} rotation={[0, side * 0.3, 0]}>
                    <RBox a={[0.16, 0.24, 0.018, 0.006]} p={[side * 0.08, 0.06, 0.012]} c="#e76f51" o={O} />
                    <Box a={[0.145, 0.22, 0.02]} p={[side * 0.075, 0.06, -0.004]} c="#fffaf0" cast={false} />
                  </group>
                ))}
              </group>
              <group ref={setProp('lixi')} visible={false} position={[0.06, 0.02, 0.03]} rotation={[1.2, 0, 0]}>
                <Box a={[0.1, 0.17, 0.012]} p={[0, 0.05, 0]} c="#d62828" />
                <Ball a={0.022} p={[0, 0.06, 0.006]} s={[1, 1, 0.4]} c="#ffd60a" cast={false} />
              </group>
              <group ref={setProp('racket')} visible={false} rotation={[0.12, 0, 0]}>
                <Cyl a={[0.016, 0.02, 0.16]} p={[0, -0.02, 0]} c="#e63946" />
                <Cyl a={[0.008, 0.008, 0.2]} p={[0, -0.19, 0]} c="#dfe3e8" />
                <Torus a={[0.105, 0.011]} p={[0, -0.395, 0]} s={[1, 1.2, 1]} c="#e63946" />
                <Cyl a={[0.1, 0.1, 0.004]} p={[0, -0.395, 0]} r={[Math.PI / 2, 0, 0]} s={[1, 1, 1.2]} c="#ffffff" opacity={0.45} cast={false} />
              </group>
              <group ref={setProp('beer')} visible={false} rotation={[1.25, 0, 0]}>
                <Cyl a={[0.06, 0.05, 0.15]} p={[0, 0.04, 0]} c="#ffb703" opacity={0.9} />
                <Cyl a={[0.062, 0.062, 0.035]} p={[0, 0.125, 0]} c="#ffffff" />
              </group>
              <group ref={setProp('icecream')} visible={false} rotation={[1.35, 0, 0]}>
                <Cone a={[0.045, 0.13]} p={[0, 0.03, 0]} r={[Math.PI, 0, 0]} c="#e0a458" />
                <Ball a={0.055} p={[0, 0.12, 0]} c="#b7e4c7" />
              </group>
              <group ref={setProp('can')} visible={false} rotation={[1.3, 0, 0]}>
                <Cyl a={[0.075, 0.075, 0.13]} p={[0, 0.04, 0]} c="#52b788" o={O} />
                <Cyl a={[0.015, 0.022, 0.18]} p={[0, 0.1, 0.11]} r={[0.9, 0, 0]} c="#52b788" />
              </group>
              <group ref={setProp('ladle')} visible={false} rotation={[1.5, 0, 0]}>
                <Cyl a={[0.012, 0.012, 0.3]} p={[0, 0.02, 0]} c="#b0b6c0" />
                <Ball a={0.045} p={[0, -0.14, 0]} s={[1, 0.6, 1]} c="#b0b6c0" />
              </group>
            </group>
          </group>
        </group>
      </group>

      {/* Chân */}
      <group ref={lL} position={[0.11, 0, 0]}>
        <Cap a={[0.09, 0.1]} p={[0, -0.115, 0]} c={look.pants} o={O} />
        <group ref={sL} position={[0, -0.23, 0]}>
          <Cap a={[0.075, 0.1]} p={[0, -0.1, 0]} c={look.pants} o={O} />
          <RBox a={[0.15, 0.1, 0.24, 0.045]} p={[0, -0.24, 0.04]} c={look.shoes} o={O} />
        </group>
      </group>
      <group ref={lR} position={[-0.11, 0, 0]}>
        <Cap a={[0.09, 0.1]} p={[0, -0.115, 0]} c={look.pants} o={O} />
        <group ref={sR} position={[0, -0.23, 0]}>
          <Cap a={[0.075, 0.1]} p={[0, -0.1, 0]} c={look.pants} o={O} />
          <RBox a={[0.15, 0.1, 0.24, 0.045]} p={[0, -0.24, 0.04]} c={look.shoes} o={O} />
        </group>
      </group>
    </group>
  );
}

/** Cả nhà ở quê: ông, bà, cháu. */
export const FAMILY_LOOKS: Record<'ong' | 'ba' | 'chau', Look> = {
  ong: { skin: '#e3ac84', hair: '#dfe3e8', shirt: '#8a6f55', pants: '#4a4038', shoes: '#6b4a32', hairStyle: 'short', glasses: true },
  ba: { skin: '#efc19b', hair: '#c7ccd4', shirt: '#9b2f4f', pants: '#2b2433', shoes: '#6b4a32', hairStyle: 'bun' },
  chau: { skin: '#f8d3b2', hair: '#2b2431', shirt: '#ffd23f', pants: '#3d7ea6', shoes: '#e63946', hairStyle: 'short' },
};

/** Vài kiểu nhân vật phụ. */
export const NPC_LOOKS: Look[] = [
  { skin: '#f3c39c', hair: '#3a2a22', shirt: '#ff8fab', pants: '#4a4e69', shoes: '#ffffff', hairStyle: 'bun' },
  { skin: '#e9b78f', hair: '#1f1f28', shirt: '#80ed99', pants: '#33415c', shoes: '#22223b', hairStyle: 'short', glasses: true },
  { skin: '#f7d1b0', hair: '#5a3825', shirt: '#ffd166', pants: '#5c677d', shoes: '#f8f9fa', hairStyle: 'long' },
  { skin: '#eebd96', hair: '#e63946', shirt: '#f8f9fa', pants: '#22223b', shoes: '#e63946', hairStyle: 'cap' },
  { skin: '#f1c6a2', hair: '#2b2d42', shirt: '#b5179e', pants: '#3d405b', shoes: '#f8f9fa', hairStyle: 'short' },
  { skin: '#e8b48a', hair: '#463f3a', shirt: '#4cc9f0', pants: '#2b2d42', shoes: '#ffd166', hairStyle: 'bun', glasses: true },
];
