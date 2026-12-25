import { useMemo } from 'react';
import * as THREE from 'three';
import { Ball, Box, Cyl, RBox, canvasTex, gradientMap, toonMat, type V3 } from '../toon/toon';
import { makeFacade } from '../world/City';
import { O, floorTex } from './common';

/** Đồ dùng chung cho các quán vỉa hè. */

export function House({ x, w, h, floors, seed, tint }: { x: number; w: number; h: number; floors: number; seed: number; tint: string }) {
  const mats = useMemo(() => {
    const f = makeFacade(floors, seed);
    const side = new THREE.MeshToonMaterial({ color: tint, gradientMap });
    const front = new THREE.MeshToonMaterial({ color: tint, map: f.map, gradientMap });
    return [side, side, side, side, front, side];
  }, [floors, seed, tint]);
  return (
    <mesh position={[x, h / 2, -6.6]} material={mats} castShadow receiveShadow>
      <boxGeometry args={[w, h, 4]} />
    </mesh>
  );
}

export function LowTable({ x, z, w = 0.95, c = '#3d9bff', leg = '#2f7fd6' }: { x: number; z: number; w?: number; c?: string; leg?: string }) {
  const px = w / 2 - 0.075;
  return (
    <group position={[x, 0, z]}>
      <RBox a={[w, 0.05, 0.62, 0.02]} p={[0, 0.44, 0]} c={c} o={O} />
      {[
        [-px, -0.25],
        [px, -0.25],
        [-px, 0.25],
        [px, 0.25],
      ].map(([lx, lz], i) => (
        <Cyl key={i} a={[0.025, 0.03, 0.42]} p={[lx, 0.21, lz]} c={leg} />
      ))}
    </group>
  );
}

export function Glass({ p }: { p: V3 }) {
  return (
    <group position={p}>
      <Cyl a={[0.05, 0.04, 0.13]} p={[0, 0.065, 0]} c="#d9a441" opacity={0.8} />
      <Cyl a={[0.053, 0.043, 0.14]} p={[0, 0.07, 0]} c="#ffffff" opacity={0.3} />
    </group>
  );
}

/** Nền quán: vỉa hè lát gạch, bó vỉa và một dải mặt đường. */
export function Pavement() {
  const mat = useMemo(() => toonMat('#ffffff', { map: floorTex('pave', '#d9cdb8', '#c2b59d', [7, 4]) }), []);
  return (
    <>
      <RBox a={[15.6, 0.6, 12.6, 0.12]} p={[0, -0.52, -0.5]} c="#3d3654" o={0.03} />
      <Box a={[15, 0.24, 7]} p={[0, -0.12, -3]} mat={mat} cast={false} />
      <Box a={[15, 0.14, 5]} p={[0, -0.17, 3]} c="#4b4e59" cast={false} />
      <Box a={[15, 0.26, 0.3]} p={[0, -0.11, 0.5]} c="#f1f1f1" cast={false} />
      {[-6, -3, 0, 3, 6].map((x) => (
        <Box key={x} a={[1.4, 0.15, 0.16]} p={[x, -0.165, 3]} c="#ffd866" cast={false} />
      ))}
    </>
  );
}

/** Mái bạt kẻ sọc trên hai cột trước. `x0`, `x1` là hai mép. */
export function Awning({ x0, x1, c = '#e63946' }: { x0: number; x1: number; c?: string }) {
  const stripes = useMemo(() => {
    const tex = canvasTex(128, 32, (ctx, w, h) => {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? '#ffffff' : c;
        ctx.fillRect((i * w) / 8, 0, w / 8, h);
      }
    });
    return toonMat('#ffffff', { map: tex, double: true });
  }, [c]);
  return (
    <>
      <mesh position={[(x0 + x1) / 2, 2.75, -3.5]} rotation={[0.28, 0, 0]} material={stripes} castShadow>
        <boxGeometry args={[x1 - x0, 0.06, 2.6]} />
      </mesh>
      <Cyl a={[0.035, 0.035, 2.5]} p={[x0 + 0.2, 1.25, -2.35]} c="#8d949e" />
      <Cyl a={[0.035, 0.035, 2.5]} p={[x1 - 0.2, 1.25, -2.35]} c="#8d949e" />
    </>
  );
}

export function StreetTree({ p, s = 1 }: { p: V3; s?: number }) {
  return (
    <group position={p} scale={s}>
      <Cyl a={[0.16, 0.22, 2.6]} p={[0, 1.3, 0]} c="#8a623f" o={O} />
      <Ball a={1.25} p={[0, 3.3, 0]} c="#5fb85a" o={0.03} />
      <Ball a={0.85} p={[0.9, 2.8, 0.3]} c="#74c365" o={0.03} />
      <Ball a={0.8} p={[-0.8, 2.9, -0.3]} c="#4ea651" o={0.03} />
    </group>
  );
}
