import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { stage } from '../core/stage';
import { Ball, Box, G, RBox, bake, vcMat, type BakePart, type V3 } from '../toon/toon';

const PINKS = ['#ff8fb1', '#ffa9c4', '#ff7aa2', '#ffc4d6'];

/** Cành đào buộc đứng sau xe. */
function branchGeo() {
  const parts: BakePart[] = [{ g: G.cyl(0.016, 0.026, 1.0, 5), c: '#5b3a29', p: [0, 0.5, 0] }];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const y = 0.42 + i * 0.075;
    const len = 0.34 - i * 0.018;
    const tip: V3 = [Math.cos(a) * len * 0.7, y + len * 0.6, Math.sin(a) * len * 0.7];
    parts.push({ g: G.cyl(0.007, 0.011, len, 4), c: '#5b3a29', p: [tip[0] / 2, y + len * 0.3, tip[2] / 2], r: [Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8] });
    for (let k = 0; k < 4; k++) {
      const u = 0.35 + k * 0.22;
      parts.push({ g: G.ball(0.038, 6, 5), c: PINKS[(i + k) % PINKS.length], p: [tip[0] * u, y + len * 0.6 * u, tip[2] * u] });
    }
  }
  return bake(parts);
}

/** Đồ buộc sau xe khi đi đường xa: về quê ăn Tết thì có cành đào, lúc lên lại thì cả bao đồ mẹ gói cho. */
export function Luggage() {
  const root = useRef<Group>(null);
  const tet = useRef<Group>(null);
  const gifts = useRef<Group>(null);
  const branch = useMemo(branchGeo, []);
  useFrame(() => {
    const load = stage.road?.load;
    root.current!.visible = !!load;
    tet.current!.visible = load === 'tet';
    gifts.current!.visible = load === 'gifts';
  });
  return (
    <group ref={root} position={[0, 0.6, -0.72]} visible={false}>
      <RBox a={[0.46, 0.26, 0.32, 0.08]} p={[0, 0.14, 0]} c="#3d7ea6" o={0.016} />
      <Box a={[0.05, 0.28, 0.34]} p={[0.12, 0.14, 0]} c="#22242e" cast={false} />
      <Box a={[0.05, 0.28, 0.34]} p={[-0.12, 0.14, 0]} c="#22242e" cast={false} />
      <group ref={tet}>
        <RBox a={[0.3, 0.2, 0.26, 0.02]} p={[0, 0.37, 0]} c="#c1121f" o={0.014} />
        <Box a={[0.31, 0.21, 0.04]} p={[0, 0.37, 0]} c="#ffd60a" cast={false} />
        <mesh geometry={branch} material={vcMat} position={[0.2, 0.05, -0.12]} rotation={[-0.3, 0, -0.12]} castShadow dispose={null} />
      </group>
      <group ref={gifts}>
        <Ball a={0.22} p={[0, 0.42, 0]} s={[1.05, 0.95, 0.8]} c="#e9d8a6" o={0.016} />
        <Ball a={0.06} p={[0, 0.65, 0]} c="#c9b27c" />
        <RBox a={[0.17, 0.08, 0.17, 0.02]} p={[0.3, 0.1, 0]} r={[0, 0, 0.2]} c="#4a9a4f" o={0.012} />
        <RBox a={[0.17, 0.08, 0.17, 0.02]} p={[-0.3, 0.1, 0]} r={[0, 0, -0.2]} c="#4a9a4f" o={0.012} />
      </group>
    </group>
  );
}
