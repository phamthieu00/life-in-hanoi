import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Scene } from '../config/schedule';
import { useApp } from '../core/clock';
import { env } from '../core/env';
import { stage } from '../core/stage';

const COUNT = 1600;
const HEIGHT = 34;
const OUTDOOR = new Set<Scene>(['city', 'road', 'lunch', 'que', 'lake', 'beer']);

/** Mưa: các vệt nước rơi quanh điểm camera đang nhìn (chỉ vẽ ở cảnh ngoài trời). */
export function Rain() {
  const overview = useApp((s) => s.overview);
  const lines = useRef<THREE.LineSegments>(null);
  const data = useMemo(() => {
    const pos = new Float32Array(COUNT * 6);
    const seeds = new Float32Array(COUNT * 4);
    for (let i = 0; i < COUNT; i++) {
      seeds[i * 4] = Math.random() * 2 - 1;
      seeds[i * 4 + 1] = Math.random();
      seeds[i * 4 + 2] = Math.random() * 2 - 1;
      seeds[i * 4 + 3] = 0.8 + Math.random() * 0.5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { pos, seeds, geo };
  }, []);

  useFrame((state) => {
    const mesh = lines.current!;
    const outdoor = OUTDOOR.has(stage.scene);
    mesh.visible = env.rain > 0.04 && outdoor && !overview;
    if (!mesh.visible) return;
    const t = state.clock.elapsedTime;
    const radius = stage.scene === 'city' || stage.scene === 'road' ? 34 : 12;
    const n = Math.floor(COUNT * Math.min(1, env.rain * 1.1));
    const { pos, seeds } = data;
    for (let i = 0; i < n; i++) {
      const fall = (seeds[i * 4 + 1] + t * 1.15 * seeds[i * 4 + 3]) % 1;
      const y = (1 - fall) * HEIGHT;
      const x = seeds[i * 4] * radius - y * 0.08;
      const z = seeds[i * 4 + 2] * radius;
      pos[i * 6] = x;
      pos[i * 6 + 1] = y;
      pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x + 0.09;
      pos[i * 6 + 4] = y + 1.1;
      pos[i * 6 + 5] = z;
    }
    data.geo.attributes.position.needsUpdate = true;
    data.geo.setDrawRange(0, n * 2);
    mesh.position.set(stage.focus.x, 0, stage.focus.z);
  });

  return (
    <lineSegments ref={lines} geometry={data.geo} frustumCulled={false} visible={false}>
      <lineBasicMaterial color="#d6ebff" transparent opacity={0.55} fog={false} />
    </lineSegments>
  );
}
