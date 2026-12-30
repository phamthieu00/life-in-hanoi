import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Scene } from '../config/schedule';
import { fallingAt, firefliesOut, type Falling as FallingKind } from '../core/ambient';
import { simNow, useApp } from '../core/clock';
import { env } from '../core/env';
import { mulberry32, smoothstep } from '../core/rng';
import { activeSeason } from '../core/season';
import { isStudio, stage } from '../core/stage';
import { hanoi } from '../core/time';
import { glowTex } from './Fireworks';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

const MOTES = 70;

/** Bụi li ti lơ lửng trong nắng ở các căn phòng, chỉ thấy ban ngày. */
function Motes() {
  const overview = useApp((s) => s.overview);
  const points = useRef<THREE.Points>(null);
  const data = useMemo(() => {
    const rng = mulberry32(17);
    const seeds = Array.from({ length: MOTES }, () => ({ x: (rng() * 2 - 1) * 5.2, y: 0.3 + rng() * 3, z: (rng() * 2 - 1) * 4.2, a: rng() * 6.28, v: 0.15 + rng() * 0.25 }));
    const pos = new Float32Array(MOTES * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { seeds, pos, geo };
  }, []);

  useFrame((state) => {
    const k = (1 - smoothstep(0.1, 0.5, env.night)) * (1 - env.rain * 0.7);
    const on = isStudio(stage.scene) && !overview && k > 0.03;
    points.current!.visible = on;
    if (!on) return;
    const t = state.clock.elapsedTime;
    data.seeds.forEach((s, i) => {
      data.pos[i * 3] = s.x + Math.sin(t * s.v + s.a) * 0.5;
      data.pos[i * 3 + 1] = 0.3 + ((s.y + t * s.v * 0.12) % 3) + Math.sin(t * s.v * 1.7 + s.a) * 0.12;
      data.pos[i * 3 + 2] = s.z + Math.cos(t * s.v * 0.8 + s.a) * 0.5;
    });
    data.geo.attributes.position.needsUpdate = true;
    (points.current!.material as THREE.PointsMaterial).opacity = 0.6 * k;
  });

  return (
    <points ref={points} geometry={data.geo} frustumCulled={false} visible={false}>
      <pointsMaterial color="#fff7dc" size={0.095} sizeAttenuation map={glowTex()} transparent opacity={0} depthWrite={false} fog={false} />
    </points>
  );
}

const FLIES = 46;
/** Cảnh có vườn, có nước: nơi đom đóm bay. */
const FIREFLY_SCENES = new Set<Scene>(['que', 'lake']);
const FLY_COLOR = new THREE.Color('#d9ff66');

/** Đom đóm chập chờn ở quê và bên hồ trong những đêm ấm. */
function Fireflies() {
  const overview = useApp((s) => s.overview);
  const points = useRef<THREE.Points>(null);
  const data = useMemo(() => {
    const rng = mulberry32(23);
    const seeds = Array.from({ length: FLIES }, () => ({ x: (rng() * 2 - 1) * 10, y: 0.4 + rng() * 2.4, z: (rng() * 2 - 1) * 8, a: rng() * 6.28, v: 0.25 + rng() * 0.35 }));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLIES * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(FLIES * 3), 3));
    return { seeds, geo };
  }, []);

  useFrame((state) => {
    const k = smoothstep(0.55, 0.9, env.night) * (1 - smoothstep(0.1, 0.4, env.rain));
    const on = FIREFLY_SCENES.has(stage.scene) && !overview && k > 0.03 && !env.fireworks && firefliesOut(hanoi(simNow()).month);
    points.current!.visible = on;
    if (!on) return;
    const t = state.clock.elapsedTime;
    const pos = data.geo.attributes.position.array as Float32Array;
    const col = data.geo.attributes.color.array as Float32Array;
    data.seeds.forEach((s, i) => {
      pos[i * 3] = stage.focus.x + s.x + Math.sin(t * s.v + s.a) * 1.1;
      pos[i * 3 + 1] = s.y + Math.sin(t * s.v * 1.6 + s.a * 2) * 0.35;
      pos[i * 3 + 2] = stage.focus.z + s.z + Math.cos(t * s.v * 0.7 + s.a) * 1.1;
      // Mỗi con sáng lên rồi tắt theo nhịp riêng.
      const glow = Math.max(0, Math.sin(t * (0.9 + s.v) + s.a * 3)) ** 3 * k;
      _c.copy(FLY_COLOR).multiplyScalar(glow).toArray(col, i * 3);
    });
    data.geo.attributes.position.needsUpdate = true;
    data.geo.attributes.color.needsUpdate = true;
  });

  return (
    <points ref={points} geometry={data.geo} frustumCulled={false} visible={false}>
      <pointsMaterial size={0.27} sizeAttenuation map={glowTex()} vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
    </points>
  );
}

const FALLING = 170;
const OUTDOOR = new Set<Scene>(['city', 'road', 'lunch', 'que', 'lake', 'beer']);
const LOOK: Record<FallingKind, { colors: string[]; size: number; speed: number }> = {
  petals: { colors: ['#ffc2d4', '#ff9ebb', '#ffe0ea', '#ffb3c8'], size: 0.06, speed: 0.75 },
  leaves: { colors: ['#f2b134', '#e8871e', '#d9a520', '#c96f1a', '#f6c453'], size: 0.11, speed: 1.15 },
};

/**
 * Cánh đào mùa xuân và lá vàng mùa thu rơi quanh nhân vật ở các cảnh ngoài trời.
 * Hình gốc dài 2 đơn vị nên `size` 0.06 là cánh hoa dài cỡ 12 cm; trên phố camera ở xa hơn nên phóng to thêm.
 */
function Falling() {
  const overview = useApp((s) => s.overview);
  const data = useMemo(() => {
    const rng = mulberry32(41);
    // Hình thoi bầu, hơi gập theo sống giữa cho giống chiếc lá.
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 1, -0.55, 0.12, 0, 0, 0, -1, 0, 0, 1, 0, 0, -1, 0.55, 0.12, 0], 3));
    geo.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true }), FALLING);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const seeds = Array.from({ length: FALLING }, () => ({ x: rng() * 2 - 1, y: rng(), z: rng() * 2 - 1, a: rng() * 6.28, v: 0.7 + rng() * 0.6, tint: rng(), spin: 0.8 + rng() * 1.6 }));
    return { mesh, seeds, kind: null as FallingKind | null };
  }, []);

  useFrame((state) => {
    const ms = simNow();
    const kind = fallingAt(hanoi(ms).month, activeSeason(ms));
    const calm = 1 - smoothstep(0.3, 0.7, env.rain);
    const on = kind !== null && OUTDOOR.has(stage.scene) && !overview && calm > 0.05;
    data.mesh.visible = on;
    if (!on || !kind) return;
    const look = LOOK[kind];
    if (data.kind !== kind) {
      data.kind = kind;
      data.seeds.forEach((s, i) => data.mesh.setColorAt(i, _c.set(look.colors[Math.floor(s.tint * look.colors.length)])));
      if (data.mesh.instanceColor) data.mesh.instanceColor.needsUpdate = true;
    }
    const t = state.clock.elapsedTime;
    const wide = stage.scene === 'city' || stage.scene === 'road';
    const radius = wide ? 26 : 9;
    const height = wide ? 16 : 9;
    (data.mesh.material as THREE.MeshBasicMaterial).opacity = calm;
    data.seeds.forEach((s, i) => {
      const fall = (s.y + (t * look.speed * s.v) / height) % 1;
      const y = (1 - fall) * height;
      _p.set(stage.focus.x + s.x * radius + Math.sin(t * 0.9 * s.v + s.a) * 0.8 - y * 0.12, y, stage.focus.z + s.z * radius + Math.cos(t * 0.7 * s.v + s.a) * 0.6);
      _q.setFromEuler(_e.set(t * s.spin + s.a, s.a + t * 0.3, Math.sin(t * s.spin * 0.7 + s.a) * 1.2));
      data.mesh.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(look.size * (0.75 + s.tint * 0.5) * (wide ? 1.7 : 1))));
    });
    data.mesh.instanceMatrix.needsUpdate = true;
  });

  return <primitive object={data.mesh} />;
}

/** Các hạt nhỏ làm cảnh sống động hơn: bụi nắng, đom đóm, lá và cánh hoa rơi. */
export function Particles() {
  return (
    <>
      <Motes />
      <Fireflies />
      <Falling />
    </>
  );
}
