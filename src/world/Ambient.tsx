import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { kitesUp, lanternsUp } from '../core/ambient';
import { simNow, useApp } from '../core/clock';
import { env } from '../core/env';
import { hash2, lerp, mulberry32, smoothstep } from '../core/rng';
import { activeSeason } from '../core/season';
import { isStudio, stage } from '../core/stage';
import { hanoi } from '../core/time';
import { G, bake, gradientMap } from '../toon/toon';
import { glowTex } from './Fireworks';

const UP = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Vector3();
const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _p = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _col = new THREE.Color();

/** Ghi một đỉnh vào mảng toạ độ: gốc `o` cộng các thành phần theo ba trục f (tới), r (phải), UP. */
function put(pos: Float32Array, at: number, o: THREE.Vector3, f: THREE.Vector3, r: THREE.Vector3, fwd: number, right: number, up: number): void {
  pos[at] = o.x + f.x * fwd + r.x * right;
  pos[at + 1] = o.y + f.y * fwd + r.y * right + up;
  pos[at + 2] = o.z + f.z * fwd + r.z * right;
}

const BIRDS = 9;
/** Trong nhà: đàn chim lượn vòng quanh căn phòng, thấp hơn sàn một chút để lọt vào khung hình. */
const RING = { radius: 31, y: -5.5, speed: 0.11, size: 0.42 };
/** Ngoài trời: cứ bấy nhiêu giây một đàn bay ngang phía xa, mất chừng `PASS_LIFE` giây. */
const PASS_EVERY = 44;
const PASS_LIFE = 30;
const PASS = { dist: 420, size: 2.3 };

/** Đàn chim bay hình chữ V. Chỉ bay ban ngày, lúc trời không mưa. */
function Flock() {
  const camera = useThree((s) => s.camera);
  const overview = useApp((s) => s.overview);
  const mesh = useRef<THREE.Mesh>(null);
  const pass = useRef({ slot: -1, yaw: 0 });
  const flock = useMemo(() => {
    const pos = new Float32Array(BIRDS * 18);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.MeshBasicMaterial({ color: '#3a3350', side: THREE.DoubleSide, fog: false, transparent: true });
    return { pos, geo, mat };
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const fair = (1 - smoothstep(0.15, 0.45, env.night)) * (1 - smoothstep(0.2, 0.5, env.rain)) * (1 - env.fog);
    let size = 0;
    let fade = fair;
    if (fair > 0.02 && !overview) {
      if (isStudio(stage.scene)) {
        const a = t * RING.speed;
        _c.set(stage.focus.x + Math.cos(a) * RING.radius, RING.y + Math.sin(a * 2.3) * 1.6, stage.focus.z + Math.sin(a) * RING.radius);
        _f.set(-Math.sin(a), 0, Math.cos(a));
        size = RING.size;
      } else {
        const slot = Math.floor(t / PASS_EVERY);
        const u = (t - slot * PASS_EVERY) / PASS_LIFE;
        if (u < 1 && hash2(slot, 71) < 0.75) {
          // Đường bay lấy theo hướng camera lúc đàn chim xuất hiện, sau đó giữ nguyên dù camera quay đi.
          if (pass.current.slot !== slot) {
            camera.getWorldDirection(_p);
            pass.current = { slot, yaw: Math.atan2(_p.x, _p.z) };
          }
          const side = hash2(slot, 72) < 0.5 ? -1 : 1;
          const az = pass.current.yaw + side * lerp(-0.62, 0.62, u);
          const el = 0.05 + hash2(slot, 73) * 0.07 + Math.sin(u * Math.PI) * 0.02;
          _c.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(PASS.dist).add(camera.position);
          _f.set(Math.cos(az) * side, 0, -Math.sin(az) * side);
          size = PASS.size;
          fade *= smoothstep(0, 0.08, u) * (1 - smoothstep(0.92, 1, u));
        }
      }
    }
    mesh.current!.visible = size > 0;
    if (size === 0) return;
    _r.crossVectors(_f, UP);
    flock.mat.opacity = fade * 0.9;
    const { pos } = flock;
    for (let i = 0; i < BIRDS; i++) {
      const row = Math.ceil(i / 2);
      const wing = i % 2 === 0 ? 1 : -1;
      _p.copy(_c)
        .addScaledVector(_f, -row * 1.7 * size)
        .addScaledVector(_r, wing * row * 1.35 * size);
      _p.y += (Math.sin(t * 1.3 + i * 2.1) * 0.25 + hash2(i, 5) * 0.8) * size;
      const flap = Math.sin(t * 9 + i * 1.7) * 0.6 * size;
      const o = i * 18;
      put(pos, o, _p, _f, _r, 0.5 * size, 0, 0);
      put(pos, o + 3, _p, _f, _r, -0.35 * size, 0, 0);
      put(pos, o + 6, _p, _f, _r, -0.15 * size, -1.0 * size, flap);
      put(pos, o + 9, _p, _f, _r, 0.5 * size, 0, 0);
      put(pos, o + 12, _p, _f, _r, -0.15 * size, 1.0 * size, flap);
      put(pos, o + 15, _p, _f, _r, -0.35 * size, 0, 0);
    }
    flock.geo.attributes.position.needsUpdate = true;
  });

  return <mesh ref={mesh} geometry={flock.geo} material={flock.mat} frustumCulled={false} visible={false} />;
}

/** Hướng (radian, tính từ trục +z) của từng cánh diều; chọn sao cho ở quê, bên hồ và trên quốc lộ đều thấy ít nhất một cái. */
const KITES: { az: number; el: number; c: string; tail: string }[] = [
  { az: -2.72, el: 0.075, c: '#ff5964', tail: '#ffd23f' },
  { az: -2.3, el: 0.11, c: '#3ec1d3', tail: '#ffffff' },
  { az: 0.2, el: 0.09, c: '#ffd23f', tail: '#ff5964' },
  { az: -0.3, el: 0.13, c: '#9b5de5', tail: '#7cff9b' },
  { az: 1.9, el: 0.1, c: '#7cff9b', tail: '#ff8fe0' },
];
const KITE_DIST = 640;
const KITE_SIZE = 13;
/** Mỗi cánh diều: thân hình thoi (2 tam giác) và 4 mắt đuôi. */
const KITE_VERTS = 18;

/** Diều thả buổi chiều mùa hè, nhìn thấy ở các cảnh có bầu trời. */
function Kites() {
  const camera = useThree((s) => s.camera);
  const overview = useApp((s) => s.overview);
  const mesh = useRef<THREE.Mesh>(null);
  const kites = useMemo(() => {
    const pos = new Float32Array(KITES.length * KITE_VERTS * 3);
    const col = new Float32Array(KITES.length * KITE_VERTS * 3);
    KITES.forEach((k, i) => {
      for (let v = 0; v < KITE_VERTS; v++) {
        _col.set(v < 6 ? k.c : k.tail);
        // Nửa thân bên phải sẫm hơn một chút cho có khối.
        if (v >= 3 && v < 6) _col.multiplyScalar(0.82);
        _col.toArray(col, (i * KITE_VERTS + v) * 3);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, transparent: true });
    return { pos, geo, mat };
  }, []);

  useFrame((state) => {
    const t = hanoi(simNow());
    const calm = (1 - smoothstep(0.05, 0.25, env.rain)) * (1 - env.storm) * (1 - env.fog);
    const on = !overview && !isStudio(stage.scene) && calm > 0.05 && kitesUp(t.secOfDay / 3600, t.month);
    mesh.current!.visible = on;
    if (!on) return;
    const now = state.clock.elapsedTime;
    kites.mat.opacity = calm;
    KITES.forEach((k, i) => {
      const az = k.az + Math.sin(now * 0.21 + i * 1.9) * 0.025;
      const el = k.el + Math.sin(now * 0.33 + i) * 0.008;
      _c.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(KITE_DIST).add(camera.position);
      // Mặt diều quay về phía camera, nghiêng lắc nhẹ theo gió.
      _f.set(Math.cos(az), 0, -Math.sin(az));
      const tilt = Math.sin(now * 0.9 + i * 2.3) * 0.22;
      const ax = Math.cos(tilt) * KITE_SIZE;
      const ay = Math.sin(tilt) * KITE_SIZE;
      const vert = (n: number, x: number, y: number) => {
        const o = (i * KITE_VERTS + n) * 3;
        kites.pos[o] = _c.x + _f.x * (x * ax - y * ay);
        kites.pos[o + 1] = _c.y + x * ay + y * ax;
        kites.pos[o + 2] = _c.z + _f.z * (x * ax - y * ay);
      };
      vert(0, 0, 1);
      vert(1, -0.62, 0.15);
      vert(2, 0, -1.15);
      vert(3, 0, 1);
      vert(4, 0, -1.15);
      vert(5, 0.62, 0.15);
      for (let j = 0; j < 4; j++) {
        const y = -1.45 - j * 0.62;
        const sway = Math.sin(now * 2.4 + i + j * 0.9) * (0.12 + j * 0.1);
        vert(6 + j * 3, sway, y + 0.24);
        vert(7 + j * 3, sway - 0.2, y - 0.14);
        vert(8 + j * 3, sway + 0.2, y - 0.14);
      }
    });
    kites.geo.attributes.position.needsUpdate = true;
  });

  return <mesh ref={mesh} geometry={kites.geo} material={kites.mat} frustumCulled={false} visible={false} />;
}

const BALLOONS = 3;
const LANTERNS = 12;
const BALLOON_COLORS = ['#ff5964', '#ffd23f', '#3ec1d3', '#9b5de5', '#ff8fe0', '#7cff9b'];
/** Một lượt bay lên: từ dưới đáy khung hình lên quá mép trên. */
const RISE_FROM = -26;
const RISE_TO = 10;

interface Floater {
  /** Lệch sang hai bên so với hướng "phía sau căn phòng" (radian) và khoảng cách tới tâm cảnh. */
  side: number;
  dist: number;
  period: number;
  offset: number;
  size: number;
}

function floaters(n: number, seed: number, period: [number, number]): Floater[] {
  const rng = mulberry32(seed);
  return Array.from({ length: n }, () => ({
    side: (rng() * 2 - 1) * 1.55,
    dist: 15 + rng() * 22,
    period: lerp(period[0], period[1], rng()),
    offset: rng(),
    size: 0.8 + rng() * 0.5,
  }));
}

/**
 * Vật bay lên chầm chậm phía sau các căn phòng: ban ngày thỉnh thoảng có quả bóng bay tuột tay ai đó,
 * đêm Tết và Trung Thu thì đèn trời.
 */
function Floaters() {
  const overview = useApp((s) => s.overview);
  const set = useMemo(() => {
    const balloonGeo = bake([
      { g: G.ball(0.5, 14, 10), c: '#ffffff', s: [1, 1.18, 1] },
      { g: G.cone(0.09, 0.14, 8), c: '#dddddd', p: [0, -0.63, 0], r: [Math.PI, 0, 0] },
      { g: G.cyl(0.012, 0.012, 1.5, 5), c: '#8a8a9a', p: [0, -1.42, 0] },
    ]);
    const balloons = new THREE.InstancedMesh(balloonGeo, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap }), BALLOONS);
    // Đèn trời: thân giấy loe ở trên, sáng dần về phía ngọn lửa ở đáy.
    const lanternGeo = bake([
      { g: G.cyl(0.44, 0.38, 0.4, 10), c: '#ff8a3c', p: [0, 0.25, 0] },
      { g: G.cyl(0.38, 0.29, 0.4, 10), c: '#ffb04f', p: [0, -0.15, 0] },
      { g: G.cyl(0.29, 0.27, 0.12, 10), c: '#ffe08a', p: [0, -0.41, 0] },
    ]);
    const lanterns = new THREE.InstancedMesh(lanternGeo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }), LANTERNS);
    for (const m of [balloons, lanterns]) {
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow = false;
    }
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LANTERNS * 3), 3));
    const glows = new THREE.Points(glowGeo, new THREE.PointsMaterial({ color: '#ff9d4a', size: 3.4, sizeAttenuation: true, map: glowTex(), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    glows.frustumCulled = false;
    return { balloons, lanterns, glows, glowGeo, balloonItems: floaters(BALLOONS, 5, [52, 84]), lanternItems: floaters(LANTERNS, 8, [30, 46]) };
  }, []);

  useFrame((state) => {
    const studio = isStudio(stage.scene) && !overview;
    const day = studio && env.night < 0.25 && env.rain < 0.2;
    const night = studio && env.night > 0.6 && env.rain < 0.2 && lanternsUp(activeSeason(simNow()));
    set.balloons.visible = day;
    set.lanterns.visible = night;
    set.glows.visible = night;
    if (!day && !night) return;
    const t = state.clock.elapsedTime;
    // Hướng từ camera mặc định của cảnh nhìn ra phía sau căn phòng.
    const back = Math.atan2(stage.focus.x - stage.camPos.x, stage.focus.z - stage.camPos.z);
    const place = (mesh: THREE.InstancedMesh, items: Floater[], tag: number, chance: number, tint: boolean) => {
      items.forEach((it, i) => {
        const turn = t / it.period + it.offset;
        const cycle = Math.floor(turn);
        const u = turn - cycle;
        // Mỗi lượt đổi chỗ một chút; lượt nào không trúng xác suất thì ẩn bằng cách thu về 0.
        const show = hash2(cycle, tag + i) < chance;
        const az = back + it.side + (hash2(cycle, tag + 40 + i) - 0.5) * 0.5;
        const sway = Math.sin(t * 0.5 + i * 2.2) * 0.6;
        _p.set(stage.focus.x + Math.sin(az) * it.dist + sway, lerp(RISE_FROM, RISE_TO, u), stage.focus.z + Math.cos(az) * it.dist);
        _q.setFromEuler(_e.set(Math.sin(t * 0.7 + i) * 0.08, i, Math.sin(t * 0.55 + i * 1.3) * 0.1));
        mesh.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(show ? it.size : 0)));
        if (!tint) _p.toArray(set.glowGeo.attributes.position.array, i * 3);
        if (tint) mesh.setColorAt(i, _col.set(BALLOON_COLORS[Math.floor(hash2(cycle, tag + 80 + i) * BALLOON_COLORS.length)]));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (tint && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    if (day) place(set.balloons, set.balloonItems, 300, 0.55, true);
    if (night) {
      place(set.lanterns, set.lanternItems, 500, 1, false);
      set.glowGeo.attributes.position.needsUpdate = true;
    }
  });

  return (
    <>
      <primitive object={set.balloons} />
      <primitive object={set.lanterns} />
      <primitive object={set.glows} />
    </>
  );
}

const FLIES = 14;
const FLY_COLORS = ['#e63946', '#f77f00', '#e63946', '#2a9d8f', '#f4a261', '#3a86ff'];
/** Bay lượn trong vòng bấy nhiêu quanh nhân vật, ở độ cao thấp (đúng như câu "bay thấp thì mưa"). */
const FLY_RING: [number, number] = [1.3, 4.4];
const FLY_HEIGHT: [number, number] = [0.45, 1.7];
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();

/** Điểm đậu thứ `k` của con chuồn chuồn `i`, so với nhân vật. */
function flyPoint(i: number, k: number, out: THREE.Vector3): THREE.Vector3 {
  const a = hash2(i * 131 + k, 801) * Math.PI * 2;
  const r = lerp(FLY_RING[0], FLY_RING[1], hash2(i * 131 + k, 803));
  return out.set(Math.cos(a) * r, lerp(FLY_HEIGHT[0], FLY_HEIGHT[1], hash2(i * 131 + k, 805)), Math.sin(a) * r);
}

/**
 * Chuồn chuồn bay thấp quanh nhân vật lúc trời sắp mưa (xem `env.omen`). Chỉ có ở cảnh ngoài trời.
 * Mỗi con lao một đoạn ngắn rồi lơ lửng tại chỗ, đúng kiểu bay của chuồn chuồn.
 */
function Dragonflies() {
  const overview = useApp((s) => s.overview);
  const set = useMemo(() => {
    const body = bake([
      { g: G.cyl(0.013, 0.006, 0.24, 6), c: '#ffffff', p: [0, 0, -0.11], r: [Math.PI / 2, 0, 0] },
      { g: G.ball(0.03, 8, 6), c: '#ffffff', p: [0, 0, 0.03], s: [1, 1, 1.5] },
      { g: G.ball(0.024, 8, 6), c: '#3a3350', p: [0, 0.004, 0.085] },
    ]);
    const bodies = new THREE.InstancedMesh(body, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap }), FLIES);
    // Bốn cánh mỏng trong suốt: hai cánh trước dài, hai cánh sau ngắn hơn một chút.
    const wing = new Float32Array(4 * 9);
    [
      [1, 0.045, 0.2],
      [-1, 0.045, 0.2],
      [1, -0.01, 0.17],
      [-1, -0.01, 0.17],
    ].forEach(([side, z, span], n) => wing.set([0, 0.012, z + 0.022, 0, 0.012, z - 0.022, side * span, 0.02, z - 0.012], n * 9));
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.BufferAttribute(wing, 3));
    const wings = new THREE.InstancedMesh(wingGeo, new THREE.MeshBasicMaterial({ color: '#e8f6ff', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }), FLIES);
    for (let i = 0; i < FLIES; i++) bodies.setColorAt(i, _col.set(FLY_COLORS[i % FLY_COLORS.length]));
    for (const m of [bodies, wings]) {
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow = false;
      m.visible = false;
    }
    return { bodies, wings, pos: Array.from({ length: FLIES }, () => new THREE.Vector3()), yaw: new Float32Array(FLIES), live: false };
  }, []);

  useFrame((state, delta) => {
    const on = env.omen > 0.05 && !overview && !isStudio(stage.scene) && stage.scene !== 'road';
    set.bodies.visible = set.wings.visible = on;
    if (!on) {
      set.live = false;
      return;
    }
    const t = state.clock.elapsedTime;
    const count = Math.max(1, Math.round(FLIES * Math.min(1, env.omen * 1.2)));
    const chase = set.live ? 1 - Math.exp(-Math.min(delta, 0.1) * 2.6) : 1;
    set.live = true;
    for (let i = 0; i < FLIES; i++) {
      const hop = 1.5 + hash2(i, 807) * 1.6;
      const turn = t / hop + hash2(i, 809) * 7;
      const k = Math.floor(turn);
      const u = turn - k;
      flyPoint(i, k - 1, _from);
      flyPoint(i, k, _to);
      // Lao nhanh trong phần đầu của mỗi nhịp, phần còn lại lơ lửng và rung nhẹ.
      const dash = smoothstep(0, 0.32, u);
      _p.copy(_from).lerp(_to, dash);
      _p.x += Math.sin(t * 5.3 + i * 1.9) * 0.05;
      _p.y += Math.sin(t * 4.1 + i * 2.7) * 0.06;
      _p.add(stage.heroPos);
      // Nhân vật đang đi thì đàn chuồn chuồn bám theo, hơi tụt lại phía sau.
      set.pos[i].lerp(_p, chase);
      if (dash < 1) set.yaw[i] = Math.atan2(_to.x - _from.x, _to.z - _from.z);
      const shown = i < count ? 1.7 : 0;
      _q.setFromEuler(_e.set(0, set.yaw[i], Math.sin(t * 3 + i) * 0.12, 'YXZ'));
      set.bodies.setMatrixAt(i, _m.compose(set.pos[i], _q, _s.setScalar(shown)));
      // Cánh đập nhanh hơn tốc độ khung hình, nên chỉ cần đổi góc qua lại là đủ thấy nhoè.
      _q.setFromEuler(_e.set(0, set.yaw[i], Math.sin(t * 61 + i * 2.3) * 0.55, 'YXZ'));
      set.wings.setMatrixAt(i, _m.compose(set.pos[i], _q, _s.setScalar(shown)));
    }
    set.bodies.instanceMatrix.needsUpdate = true;
    set.wings.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <primitive object={set.bodies} />
      <primitive object={set.wings} />
    </>
  );
}

/** Những thứ bay lượn làm nền: chim, diều, bóng bay, đèn trời, chuồn chuồn. */
export function Ambient() {
  return (
    <>
      <Flock />
      <Kites />
      <Floaters />
      <Dragonflies />
    </>
  );
}
