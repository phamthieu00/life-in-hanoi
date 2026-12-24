import { useFrame } from '@react-three/fiber';
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useApp } from '../core/clock';
import { env } from '../core/env';
import { stage } from '../core/stage';
import { G, bake, vcMat } from '../toon/toon';
import { Kenney } from './City';
import { R, advance, isFree, rng, spawn, stopAt, trackAt, type Agent, type Body, type Obstacle } from './agents';
import { EDGES } from './roadGraph';
import { signalColor } from './signals';

const NEAR_MIN = 85;
const NEAR_MAX = 230;
const FAR = 270;
let nearEdges: number[] = [];
let nearAt = { x: 1e9, z: 1e9 };

/** Các đoạn đường quanh điểm (x, z); chỉ tính lại khi điểm đó đã dịch đi một quãng. */
function edgesNear(x: number, z: number): number[] {
  if (Math.hypot(x - nearAt.x, z - nearAt.z) < 30) return nearEdges;
  nearAt = { x, z };
  nearEdges = [];
  EDGES.forEach((e, i) => {
    const cx = Math.min(Math.max(x, Math.min(e.ax, e.bx)), Math.max(e.ax, e.bx));
    const cz = Math.min(Math.max(z, Math.min(e.az, e.bz)), Math.max(e.az, e.bz));
    if (Math.hypot(cx - x, cz - z) < NEAR_MAX) nearEdges.push(i);
  });
  return nearEdges;
}

/**
 * Khi xem cận cảnh, xe ở quá xa nhân vật được chuyển về các phố lân cận (ngoài tầm nhìn gần)
 * để phố quanh nhân vật luôn có xe mà không cần hàng nghìn chiếc cho cả thành phố.
 */
function keepNear(a: Agent, x: number, z: number, all: readonly Agent[]): void {
  if (a.init && Math.hypot(a.x - x, a.z - z) < FAR) return;
  const near = edgesNear(x, z);
  if (near.length === 0) return;
  for (let tries = 0; tries < 12; tries++) {
    const i = near[Math.floor(Math.random() * near.length)];
    const e = EDGES[i];
    const t = Math.random() * e.len;
    const px = e.ax + ((e.bx - e.ax) * t) / e.len;
    const pz = e.az + ((e.bz - e.az) * t) / e.len;
    const d = Math.hypot(px - x, pz - z);
    if (d < NEAR_MIN || d > NEAR_MAX) continue;
    const fwd = Math.random() < 0.5;
    const along = fwd ? t : e.len - t;
    // Không đặt xe đè lên xe khác hoặc quá vạch dừng.
    if (along > stopAt({ ...a, edge: i }) || !isFree(a, i, fwd, along, all)) continue;
    a.edge = i;
    a.fwd = fwd;
    a.t = along;
    a.init = false;
    return;
  }
}

/** Mật độ xe theo giờ: cao điểm sáng và chiều, đêm vắng. */
function density(secOfDay: number): number {
  const h = secOfDay / 3600;
  const peak = Math.max(Math.exp(-((h - 8.4) ** 2) / 2.2), Math.exp(-((h - 18.1) ** 2) / 2.6));
  const day = h > 5.5 && h < 22.5 ? 0.42 : 0.1;
  return Math.min(1, day + peak * 0.6);
}

const TINTS = ['#e63946', '#118ab2', '#ffd166', '#f8f9fa', '#2b2d42', '#06d6a0', '#ff8fab', '#f77f00', '#9b5de5', '#adb5bd'];

interface Fleet {
  agents: Agent[];
  tinted: THREE.InstancedMesh;
  fixed: THREE.InstancedMesh;
  scale: number;
}

function makeFleet(count: number, tintedGeo: THREE.BufferGeometry, fixedGeo: THREE.BufferGeometry, speed: [number, number], lane: [number, number], scale: number, body: Body, tints = TINTS): Fleet {
  const tinted = new THREE.InstancedMesh(tintedGeo, vcMat, count);
  const fixed = new THREE.InstancedMesh(fixedGeo, vcMat, count);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) tinted.setColorAt(i, c.set(tints[Math.floor(rng() * tints.length)]));
  for (const m of [tinted, fixed]) {
    m.frustumCulled = false;
    m.castShadow = true;
  }
  const agents: Agent[] = [];
  for (let i = 0; i < count; i++) agents.push(spawn(speed, lane, body, agents));
  return { agents, tinted, fixed, scale };
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Số xe đang chạy của một đội, tuỳ mật độ theo giờ. */
const activeCount = (f: Fleet, active: number) => Math.max(1, Math.round(f.agents.length * active));

/** Vẽ `n` xe đầu tiên của đội theo vị trí vừa tính. */
function drawFleet(f: Fleet, n: number, local: boolean, clear: number): void {
  const hx = stage.heroPos.x;
  const hz = stage.heroPos.z;
  for (let i = 0; i < n; i++) {
    const a = f.agents[i];
    _p.set(a.x, 0, a.z);
    if (local) {
      // Né nhân vật chính: xe nào sát quá thì dạt ra một chút.
      const dx = a.x - hx;
      const dz = a.z - hz;
      const d = Math.hypot(dx, dz);
      if (d < clear && d > 1e-3) _p.set(hx + (dx / d) * clear, 0, hz + (dz / d) * clear);
    }
    _q.setFromAxisAngle(UP, a.yaw);
    _s.setScalar(f.scale);
    _m.compose(_p, _q, _s);
    f.tinted.setMatrixAt(i, _m);
    f.fixed.setMatrixAt(i, _m);
  }
  f.tinted.count = n;
  f.fixed.count = n;
  f.tinted.instanceMatrix.needsUpdate = true;
  f.fixed.instanceMatrix.needsUpdate = true;
}

/** Nhân vật (và đám xe đứng quanh khi chờ đèn, tắc đường) là vật cản với xe chạy phía sau. */
function heroObstacle(): Obstacle | null {
  const ride = stage.ride;
  if (!ride || ride.mode === 'walk') return null;
  const at = trackAt(stage.heroPos.x, stage.heroPos.z, stage.heroYaw);
  if (!at) return null;
  const tail = ride.reason === 'jam' ? 16 : 10;
  // Lúc xe đang chạy, xe máy được bám sát hơn; xe lớn luôn giữ khoảng cách để không che camera.
  return { ...at, tailSmall: ride.reason ? tail : 2, tailBig: tail, width: ride.reason ? 4 : 0.8 };
}

interface Crowd {
  slots: { f: number; l: number; phase: number; k: number }[];
  tinted: THREE.InstancedMesh;
  fixed: THREE.InstancedMesh;
  scale: number;
}

/** Đám xe đi cùng chiều, xếp quanh nhân vật: `f` là mét phía trước, `l` là mét lệch sang phải. */
function makeCrowd(src: Fleet, slots: [number, number][]): Crowd {
  const tinted = new THREE.InstancedMesh(src.tinted.geometry, vcMat, slots.length);
  const fixed = new THREE.InstancedMesh(src.fixed.geometry, vcMat, slots.length);
  const c = new THREE.Color();
  slots.forEach((_, i) => tinted.setColorAt(i, c.set(TINTS[Math.floor(rng() * TINTS.length)])));
  for (const m of [tinted, fixed]) {
    m.frustumCulled = false;
    m.castShadow = true;
  }
  return { slots: slots.map(([f, l]) => ({ f, l, phase: rng() * 6.28, k: 0 })), tinted, fixed, scale: src.scale };
}

const JAM_CARS: [number, number][] = [
  [7.5, -0.95],
  [-9.5, -0.95],
  [17.5, -0.95],
];

function jamScooterSlots(): [number, number][] {
  const out: [number, number][] = [];
  for (let f = -15; f <= 24; f += 2.1) {
    for (const lane of [-1.7, -0.55, 0.6, 1.7]) {
      if (rng() < 0.38) continue;
      const pf = f + R(-0.6, 0.6);
      const pl = lane + R(-0.2, 0.2);
      if (Math.hypot(pf, pl) < 1.9) continue;
      if (JAM_CARS.some(([cf, cl]) => Math.abs(pf - cf) < 3.6 && Math.abs(pl - cl) < 1.75)) continue;
      out.push([pf, pl]);
    }
  }
  return out;
}

function updateCrowd(c: Crowd, dt: number, t: number, mode: 'jam' | 'light' | ''): void {
  const yaw = stage.heroYaw;
  const sx = Math.sin(yaw);
  const sz = Math.cos(yaw);
  const ease = 1 - Math.exp(-dt * 5);
  let any = false;
  c.slots.forEach((slot, i) => {
    // Chờ đèn đỏ thì chỉ có xe dừng ngang hàng và phía sau; tắc đường thì kín cả đoạn phố.
    const want = mode === 'jam' || (mode === 'light' && slot.f < 1.2 && slot.f > -9) ? 1 : 0;
    slot.k += (want - slot.k) * ease;
    if (slot.k > 0.02) any = true;
    const f = slot.f + (mode === 'jam' ? Math.sin(t * 0.7 + slot.phase) * 0.35 : 0);
    _p.set(stage.heroPos.x + sx * f - sz * slot.l, 0, stage.heroPos.z + sz * f + sx * slot.l);
    _q.setFromAxisAngle(UP, yaw + Math.sin(t * 0.5 + slot.phase) * 0.04);
    _s.setScalar(slot.k > 0.02 ? c.scale * slot.k : 0);
    _m.compose(_p, _q, _s);
    c.tinted.setMatrixAt(i, _m);
    c.fixed.setMatrixAt(i, _m);
  });
  c.tinted.visible = c.fixed.visible = any;
  c.tinted.instanceMatrix.needsUpdate = true;
  c.fixed.instanceMatrix.needsUpdate = true;
}

const TRUCKS = ['racing/vehicle-truck-green', 'racing/vehicle-truck-purple', 'racing/vehicle-truck-red', 'racing/vehicle-truck-yellow'];

/** Dòng xe trên phố: xe máy, ô tô, xe buýt (dựng bằng code) và xe bán tải (model Kenney). */
export function Traffic({ visible }: { visible: boolean }) {
  const fleets = useMemo(() => {
    const wheel = (x: number, z: number, r: number, w: number) => ({ g: G.cyl(r, r, w, 10), c: '#23242c', p: [x, r, z] as [number, number, number], r: [0, 0, Math.PI / 2] as [number, number, number] });
    const scooters = makeFleet(
      300,
      bake([
        { g: G.box(0.36, 0.3, 0.95), c: '#ffffff', p: [0, 0.42, -0.15] },
        { g: G.box(0.36, 0.5, 0.09), c: '#ffffff', p: [0, 0.55, 0.4], r: [-0.3, 0, 0] },
        { g: G.ball(0.21, 10, 8), c: '#ffffff', p: [0, 1.42, -0.08] },
      ]),
      bake([
        wheel(0, 0.58, 0.2, 0.1),
        wheel(0, -0.55, 0.2, 0.1),
        { g: G.box(0.3, 0.08, 0.7), c: '#1d1e26', p: [0, 0.6, -0.25] },
        { g: G.cap(0.17, 0.22), c: '#e9e9ef', p: [0, 0.98, -0.12], r: [0.25, 0, 0] },
        { g: G.ball(0.18, 10, 8), c: '#f3c39c', p: [0, 1.34, -0.05] },
        { g: G.box(0.34, 0.2, 0.42), c: '#3c4763', p: [0, 0.7, 0.05] },
        { g: G.box(0.55, 0.05, 0.05), c: '#2f3340', p: [0, 0.9, 0.3] },
      ]),
      [1.8, 4.2],
      [1.0, 3.6],
      1,
      { len: 1.7, width: 0.6 },
    );
    const cars = makeFleet(
      44,
      bake([
        { g: G.rbox(1.7, 0.62, 3.8, 0.2), c: '#ffffff', p: [0, 0.62, 0] },
        { g: G.rbox(1.5, 0.1, 2.0, 0.04), c: '#ffffff', p: [0, 1.48, -0.15] },
      ]),
      bake([
        wheel(0.82, 1.2, 0.33, 0.22),
        wheel(-0.82, 1.2, 0.33, 0.22),
        wheel(0.82, -1.2, 0.33, 0.22),
        wheel(-0.82, -1.2, 0.33, 0.22),
        { g: G.rbox(1.52, 0.56, 1.9, 0.12), c: '#2b3a4a', p: [0, 1.18, -0.15] },
        { g: G.box(1.3, 0.14, 0.06), c: '#fff7d6', p: [0, 0.7, 1.9] },
        { g: G.box(1.3, 0.12, 0.06), c: '#e63946', p: [0, 0.72, -1.9] },
      ]),
      [2.4, 4.4],
      [2.0, 3.0],
      1.25,
      { len: 4.8, width: 2.1 },
    );
    const buses = makeFleet(
      8,
      bake([{ g: G.rbox(2.4, 2.5, 9, 0.25), c: '#ffffff', p: [0, 1.75, 0] }]),
      bake([
        wheel(1.15, 3.0, 0.5, 0.3),
        wheel(-1.15, 3.0, 0.5, 0.3),
        wheel(1.15, -2.8, 0.5, 0.3),
        wheel(-1.15, -2.8, 0.5, 0.3),
        { g: G.box(2.44, 0.9, 7.6), c: '#2b3a4a', p: [0, 2.2, -0.3] },
        { g: G.box(2.1, 1.1, 0.06), c: '#2b3a4a', p: [0, 2.1, 4.5] },
        { g: G.box(2.44, 0.3, 9.02), c: '#e63946', p: [0, 0.95, 0] },
      ]),
      [2.2, 3.4],
      [2.4, 2.8],
      1.15,
      { len: 10.4, width: 2.8 },
      ['#ffd23f', '#3bb273', '#ffd23f'],
    );
    const trucks = Array.from({ length: 6 }, () => spawn([2.4, 4], [2.0, 3.0], { len: 5, width: 2.2 }));
    const jamScooters = makeCrowd(scooters, jamScooterSlots());
    const jamCars = makeCrowd(cars, JAM_CARS);
    return { scooters, cars, buses, trucks, jamScooters, jamCars };
  }, []);

  const truckRefs = useRef<(THREE.Group | null)[]>([]);

  useFrame((state, delta) => {
    if (!visible) return;
    const dt = Math.min(delta, 0.1);
    const d = density(env.secOfDay);
    const local = !useApp.getState().overview && stage.scene === 'city';
    const nScooters = activeCount(fleets.scooters, d);
    const nCars = activeCount(fleets.cars, 0.35 + d * 0.65);
    const nBuses = activeCount(fleets.buses, d > 0.2 ? 1 : 0.25);
    const all = [...fleets.scooters.agents.slice(0, nScooters), ...fleets.cars.agents.slice(0, nCars), ...fleets.buses.agents.slice(0, nBuses), ...fleets.trucks];
    if (local) for (const a of all) keepNear(a, stage.heroPos.x, stage.heroPos.z, all);
    const now = performance.now() / 1000;
    advance(all, dt, (node, horiz) => signalColor(node, horiz, now), local ? heroObstacle() : null);
    // Người đi bộ ở trên vỉa hè nên xe không cần dạt ra xa.
    const walking = stage.ride?.mode === 'walk';
    drawFleet(fleets.scooters, nScooters, local, walking ? 1 : 1.7);
    drawFleet(fleets.cars, nCars, local, walking ? 2 : 3.4);
    drawFleet(fleets.buses, nBuses, local, walking ? 2.5 : 5.5);
    const mode = local && stage.ride?.mode === 'bike' ? stage.ride.reason : '';
    updateCrowd(fleets.jamScooters, dt, state.clock.elapsedTime, mode);
    updateCrowd(fleets.jamCars, dt, state.clock.elapsedTime, mode);
    fleets.trucks.forEach((a, i) => {
      const g = truckRefs.current[i];
      if (g) {
        g.position.set(a.x, 0.04, a.z);
        g.rotation.y = a.yaw;
      }
    });
  });

  return (
    <group visible={visible}>
      <primitive object={fleets.scooters.tinted} />
      <primitive object={fleets.scooters.fixed} />
      <primitive object={fleets.cars.tinted} />
      <primitive object={fleets.cars.fixed} />
      <primitive object={fleets.buses.tinted} />
      <primitive object={fleets.buses.fixed} />
      <primitive object={fleets.jamScooters.tinted} />
      <primitive object={fleets.jamScooters.fixed} />
      <primitive object={fleets.jamCars.tinted} />
      <primitive object={fleets.jamCars.fixed} />
      <Suspense fallback={null}>
        {fleets.trucks.map((_, i) => (
          <group
            key={i}
            ref={(g) => {
              truckRefs.current[i] = g;
            }}
          >
            <Kenney file={TRUCKS[i % TRUCKS.length]} p={[0, 0, 0]} s={1.5} />
          </group>
        ))}
      </Suspense>
    </group>
  );
}
