import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type ReactNode } from 'react';
import type { Group } from 'three';
import { Tap } from '../sets/Tap';
import { Ball, Box, Cyl, RBox, Torus, canvasTex, newToon, toonMat } from '../toon/toon';

export interface BikeCtl {
  /** Tốc độ (đơn vị/giây) để quay bánh. */
  speed: number;
  /** Góc nghiêng khi vào cua (radian). */
  lean: number;
  light: boolean;
}

/** Độ cao hông của người ngồi trên xe. */
export const BIKE_SEAT = 0.62;
/** Vị trí người ngồi so với tâm xe (trục z). */
export const BIKE_RIDER_Z = -0.2;

const O = 0.018;
const HORN = ['📯 Bíp bíp!'];

/** Xe tay ga, đầu xe hướng +z, gốc toạ độ ở mặt đất giữa hai bánh. */
export function Motorbike({ color, plate, ctl, children }: { color: string; plate: string; ctl?: BikeCtl; children?: ReactNode }) {
  const body = useRef<Group>(null);
  const wheelF = useRef<Group>(null);
  const wheelR = useRef<Group>(null);
  const headlight = useMemo(() => newToon('#fff7d6', { e: '#fff1b8', ei: 0 }), []);
  const tail = useMemo(() => newToon('#ff4d4d', { e: '#ff2a2a', ei: 0.4 }), []);
  const plateTex = useMemo(
    () =>
      canvasTex(128, 96, (ctx, w, h) => {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#1b1b1b';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, w - 6, h - 6);
        ctx.fillStyle = '#1b1b1b';
        ctx.font = 'bold 34px sans-serif';
        ctx.textAlign = 'center';
        const [top, bottom] = plate.split(' ');
        ctx.fillText(top ?? '', w / 2, 40);
        ctx.fillText(bottom ?? '', w / 2, 80);
      }),
    [plate],
  );
  const plateMat = useMemo(() => toonMat('#ffffff', { map: plateTex }), [plateTex]);

  useFrame((_, dt) => {
    if (!ctl) return;
    const spin = (ctl.speed * dt) / 0.2;
    wheelF.current!.rotation.x += spin;
    wheelR.current!.rotation.x += spin;
    body.current!.rotation.z += (-ctl.lean - body.current!.rotation.z) * Math.min(1, dt * 6);
    headlight.emissiveIntensity = ctl.light ? 2.2 : 0;
    tail.emissiveIntensity = ctl.light ? 1.6 : 0.4;
  });

  const wheel = (
    <>
      <Torus a={[0.15, 0.06]} r={[0, Math.PI / 2, 0]} c="#22232b" o={O} />
      <Cyl a={[0.1, 0.1, 0.07]} r={[0, 0, Math.PI / 2]} c="#c9ced6" />
      <Box a={[0.04, 0.26, 0.03]} c="#8d949e" />
    </>
  );

  return (
    <Tap lines={HORN} lift={1.6} sound="beep" motion="bounce">
      <group ref={body}>
        <group ref={wheelF} position={[0, 0.21, 0.6]}>
          {wheel}
        </group>
        <group ref={wheelR} position={[0, 0.21, -0.55]}>
          {wheel}
        </group>

        {/* Sàn để chân và yếm trước */}
        <RBox a={[0.36, 0.07, 0.62, 0.03]} p={[0, 0.25, 0.05]} c="#2f3340" o={O} />
        <RBox a={[0.38, 0.5, 0.09, 0.04]} p={[0, 0.5, 0.42]} r={[-0.3, 0, 0]} c={color} o={O} />
        <RBox a={[0.2, 0.09, 0.4, 0.04]} p={[0, 0.42, 0.62]} r={[0.1, 0, 0]} c={color} o={O} />
        <Cyl a={[0.025, 0.025, 0.4]} p={[0.09, 0.4, 0.56]} r={[-0.35, 0, 0]} c="#aeb4bd" />
        <Cyl a={[0.025, 0.025, 0.4]} p={[-0.09, 0.4, 0.56]} r={[-0.35, 0, 0]} c="#aeb4bd" />

        {/* Đầu xe, tay lái, đèn, gương */}
        <Cyl a={[0.04, 0.04, 0.28]} p={[0, 0.76, 0.36]} r={[-0.35, 0, 0]} c="#2f3340" />
        <RBox a={[0.3, 0.16, 0.16, 0.06]} p={[0, 0.86, 0.34]} c={color} o={O} />
        <Ball a={0.075} p={[0, 0.85, 0.43]} s={[1.2, 1, 0.5]} mat={headlight} />
        <Cyl a={[0.022, 0.022, 0.62]} p={[0, 0.9, 0.28]} r={[0, 0, Math.PI / 2]} c="#2f3340" />
        <Cyl a={[0.032, 0.032, 0.13]} p={[0.3, 0.9, 0.28]} r={[0, 0, Math.PI / 2]} c="#16171d" />
        <Cyl a={[0.032, 0.032, 0.13]} p={[-0.3, 0.9, 0.28]} r={[0, 0, Math.PI / 2]} c="#16171d" />
        <Cyl a={[0.01, 0.01, 0.2]} p={[0.2, 1.0, 0.27]} r={[0, 0, -0.35]} c="#2f3340" />
        <Cyl a={[0.01, 0.01, 0.2]} p={[-0.2, 1.0, 0.27]} r={[0, 0, 0.35]} c="#2f3340" />
        <Ball a={0.055} p={[0.25, 1.1, 0.27]} s={[1, 0.8, 0.3]} c="#cfd8e3" o={O} />
        <Ball a={0.055} p={[-0.25, 1.1, 0.27]} s={[1, 0.8, 0.3]} c="#cfd8e3" o={O} />

        {/* Thân sau, yên, đèn hậu, biển số, ống xả */}
        <RBox a={[0.38, 0.3, 0.72, 0.1]} p={[0, 0.4, -0.4]} c={color} o={O} />
        <RBox a={[0.32, 0.1, 0.74, 0.05]} p={[0, 0.555, -0.3]} c="#1d1e26" o={O} />
        <RBox a={[0.2, 0.07, 0.05, 0.02]} p={[0, 0.5, -0.77]} mat={tail} />
        <Box a={[0.2, 0.15, 0.012]} p={[0, 0.34, -0.8]} r={[0.2, Math.PI, 0]} mat={plateMat} />
        <RBox a={[0.2, 0.05, 0.3, 0.02]} p={[0, 0.42, -0.72]} r={[0.5, 0, 0]} c="#2f3340" />
        <Cyl a={[0.045, 0.04, 0.42]} p={[-0.2, 0.26, -0.5]} r={[Math.PI / 2 - 0.12, 0, 0]} c="#9aa1ab" o={O} />
        {children}
      </group>
    </Tap>
  );
}
