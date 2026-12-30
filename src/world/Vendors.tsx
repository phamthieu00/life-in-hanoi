import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Group } from 'three';
import { simNow, useApp } from '../core/clock';
import { env } from '../core/env';
import { pick, realNow, say } from '../core/reactions';
import { hash2 } from '../core/rng';
import { activeSeason, type Season } from '../core/season';
import { stage } from '../core/stage';
import { hanoi } from '../core/time';
import { VENDOR_KINDS, basketOf, criesOf, flowersOf, vendorShare, type VendorKind } from '../core/vendors';
import { Tap } from '../sets/Tap';
import { G, bake, gradientMap, vcMat, type BakePart } from '../toon/toon';
import { place, spawn, stopAt, type Agent, type Body } from './agents';
import { ADJ, EDGES } from './roadGraph';
import { isSignalised, signalColor } from './signals';
import { keepNear } from './Traffic';
import { SIDEWALK } from './walk';

/**
 * Hàng rong: xe đạp chở hoa, xe đẩy bánh mì, gánh hàng. Giờ nào ra phố và mùa nào bán gì nằm ở `src/core/vendors.ts`.
 * Trên bản đồ thành phố họ đi chậm sát mép đường (gánh hàng đi trên vỉa hè); ở các quán vỉa hè thì thỉnh thoảng có người ghé ngang.
 */

const SKIN = '#f3c39c';
const NON_LA = '#f1dfae';
const WICKER = '#b5895a';

const wheel = (x: number, z: number, r: number, w: number): BakePart => ({ g: G.cyl(r, r, w, 12), c: '#23242c', p: [x, r, z], r: [0, 0, Math.PI / 2] });

/** Một người đứng ở (x, z): quần, áo, đầu. Mũ thì từng loại hàng tự thêm. */
function person(x: number, z: number, shirt: string, seated = false): BakePart[] {
  const up = seated ? 0.12 : 0;
  return [
    { g: G.box(0.24, seated ? 0.5 : 0.72, seated ? 0.32 : 0.2), c: '#3c4763', p: [x, seated ? 0.78 : 0.36, z + (seated ? 0.08 : 0)] },
    { g: G.cap(0.17, 0.34), c: shirt, p: [x, 1.02 + up, z] },
    { g: G.ball(0.16, 10, 8), c: SKIN, p: [x, 1.42 + up, z] },
  ];
}

const nonLa = (x: number, y: number, z: number): BakePart => ({ g: G.cone(0.36, 0.2, 12), c: NON_LA, p: [x, y, z] });

type Pair = [tinted: THREE.BufferGeometry, fixed: THREE.BufferGeometry];

/** Hình của từng loại hàng rong: phần nhuộm màu theo món hàng và phần giữ nguyên màu. Mặt hướng +z. */
const GEOS: Record<VendorKind, () => Pair> = {
  // Xe đạp chở hoa: thúng hoa to sau yên, một bó nhỏ ở giỏ trước.
  flowers: () => [
    bake(
      [
        [0, 1.36, -0.8, 0.17],
        [0.24, 1.3, -0.72, 0.15],
        [-0.24, 1.3, -0.74, 0.15],
        [0.12, 1.3, -1.04, 0.15],
        [-0.14, 1.32, -1.0, 0.15],
        [0.3, 1.24, -0.96, 0.13],
        [-0.3, 1.22, -0.92, 0.13],
        [0, 1.22, -0.56, 0.13],
        [0.08, 1.14, 0.78, 0.1],
        [-0.08, 1.12, 0.72, 0.1],
      ].map(([x, y, z, r]) => ({ g: G.ball(r, 8, 6), c: '#ffffff', p: [x, y, z] as [number, number, number] })),
    ),
    bake([
      wheel(0, 0.62, 0.3, 0.05),
      wheel(0, -0.62, 0.3, 0.05),
      { g: G.box(0.04, 0.04, 1.1), c: '#3a86ff', p: [0, 0.62, 0] },
      { g: G.box(0.04, 0.5, 0.04), c: '#3a86ff', p: [0, 0.8, 0.5], r: [-0.25, 0, 0] },
      { g: G.box(0.46, 0.04, 0.04), c: '#2f3340', p: [0, 1.04, 0.44] },
      { g: G.box(0.2, 0.06, 0.26), c: '#1d1e26', p: [0, 0.9, -0.2] },
      ...person(0, -0.14, '#8ecae6', true),
      nonLa(0, 1.73, -0.14),
      { g: G.cyl(0.38, 0.28, 0.36, 12), c: WICKER, p: [0, 0.98, -0.82] },
      { g: G.cyl(0.14, 0.11, 0.18, 10), c: WICKER, p: [0, 0.98, 0.75] },
      { g: G.ball(0.2, 8, 6), c: '#5fa55a', p: [0.16, 1.16, -0.86] },
      { g: G.ball(0.2, 8, 6), c: '#4e944f', p: [-0.16, 1.16, -0.78] },
    ]),
  ],
  // Xe đẩy bánh mì: tủ kính, ô che, người bán đẩy phía sau.
  banhmi: () => [
    bake([
      { g: G.cone(0.9, 0.34, 12), c: '#ffffff', p: [0, 2.22, -0.2] },
      { g: G.box(0.84, 0.14, 1.19), c: '#ffffff', p: [0, 0.4, 0.2] },
    ]),
    bake([
      { g: G.rbox(0.8, 0.52, 1.15, 0.04), c: '#f1faee', p: [0, 0.72, 0.2] },
      { g: G.cyl(0.26, 0.26, 0.07, 12), c: '#23242c', p: [0.45, 0.26, 0.2], r: [0, 0, Math.PI / 2] },
      { g: G.cyl(0.26, 0.26, 0.07, 12), c: '#23242c', p: [-0.45, 0.26, 0.2], r: [0, 0, Math.PI / 2] },
      { g: G.box(0.7, 0.36, 0.66), c: '#cfe8f5', p: [0, 1.16, 0.36] },
      { g: G.box(0.74, 0.04, 0.7), c: '#adb5bd', p: [0, 1.36, 0.36] },
      ...[-0.2, 0, 0.2].map((z): BakePart => ({ g: G.cap(0.055, 0.34), c: '#e0a458', p: [0, 1.06, 0.36 + z], r: [0, 0, Math.PI / 2] })),
      { g: G.cap(0.055, 0.3), c: '#d4913d', p: [0, 1.17, 0.36], r: [0, 0, Math.PI / 2] },
      { g: G.cyl(0.02, 0.02, 1.25, 6), c: '#9aa1ab', p: [0, 1.6, -0.2] },
      { g: G.box(0.7, 0.04, 0.04), c: '#9aa1ab', p: [0, 0.98, -0.48] },
      ...person(0, -0.92, '#f8f9fa'),
      { g: G.dome(0.17, Math.PI / 2, 10, 6), c: '#457b9d', p: [0, 1.46, -0.92] },
    ]),
  ],
  // Gánh hàng: đòn gánh trên vai, mỗi đầu một thúng.
  ganh: () => [
    bake([0.92, -0.92].map((z): BakePart => ({ g: G.ball(0.27, 10, 8), c: '#ffffff', p: [0.14, 0.6, z], s: [1, 0.5, 1] }))),
    bake([
      ...person(0, 0, '#9c6644'),
      nonLa(0, 1.61, 0),
      { g: G.cyl(0.022, 0.022, 2.0, 6), c: '#c9a66b', p: [0.14, 1.27, 0], r: [Math.PI / 2, 0, 0] },
      ...[0.92, -0.92].flatMap((z): BakePart[] => [
        { g: G.cyl(0.34, 0.26, 0.2, 12), c: WICKER, p: [0.14, 0.5, z] },
        { g: G.cyl(0.007, 0.007, 0.72, 4), c: '#6b4f2a', p: [0.14, 0.92, z + 0.13], r: [0.36, 0, 0] },
        { g: G.cyl(0.007, 0.007, 0.72, 4), c: '#6b4f2a', p: [0.14, 0.92, z - 0.13], r: [-0.36, 0, 0] },
      ]),
    ]),
  ],
};

const UMBRELLAS = ['#e63946', '#ffb703', '#2a9d8f', '#3a86ff', '#ff8fab'];

/** Màu phần nhuộm của hàng thứ `i`: hoa và quả theo mùa, ô của xe bánh mì thì mỗi xe một màu. */
function tintOf(kind: VendorKind, i: number, month: number, season: Season | null): string {
  if (kind === 'banhmi') return UMBRELLAS[i % UMBRELLAS.length];
  const { colors } = kind === 'flowers' ? flowersOf(month, season) : basketOf(month);
  return colors[i % colors.length];
}

/** Số hàng rong trên cả bản đồ (lúc đông nhất), tốc độ, khoảng cách tới tim đường và kích thước. */
const SPEC: Record<VendorKind, { count: number; speed: [number, number]; lane: [number, number]; body: Body; bob: number }> = {
  flowers: { count: 18, speed: [1.1, 1.6], lane: [3.7, 4.0], body: { len: 2.1, width: 0.7 }, bob: 0 },
  banhmi: { count: 14, speed: [0.6, 0.85], lane: [3.85, 4.1], body: { len: 2.4, width: 0.9 }, bob: 0.02 },
  ganh: { count: 18, speed: [0.55, 0.75], lane: [SIDEWALK - 0.25, SIDEWALK + 0.3], body: { len: 2.2, width: 0.7 }, bob: 0.035 },
};

/** Tới gần nhân vật chừng này thì tính là "bắt gặp". */
const MEET = 13;

/** Đi thêm `dt` giây: dừng trước vạch khi đèn chưa xanh, tới ngã tư thì ưu tiên đi thẳng (đi chậm mà rẽ thì trông như trượt). */
function step(a: Agent, dt: number, now: number): void {
  const e = EDGES[a.edge];
  const node = a.fwd ? e.b : e.a;
  const line = stopAt(a);
  let next = a.t + a.speed * dt;
  if (a.t <= line && next > line && isSignalised(node) && signalColor(node, e.horiz, now) !== 'green') next = line;
  a.t = next;
  if (a.t <= e.len) return;
  const options = (ADJ.get(node) ?? []).filter((i) => i !== a.edge);
  const straight = options.filter((i) => EDGES[i].horiz === e.horiz);
  const from = straight.length > 0 ? straight : options;
  if (from.length === 0) a.fwd = !a.fwd;
  else {
    a.edge = from[Math.floor(Math.random() * from.length)];
    a.fwd = EDGES[a.edge].a === node;
  }
  a.t = 0;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/** Hàng rong đi trên phố của bản đồ thành phố. */
export function Vendors({ visible }: { visible: boolean }) {
  const teams = useMemo(
    () =>
      VENDOR_KINDS.map((kind) => {
        const spec = SPEC[kind];
        const [tintedGeo, fixedGeo] = GEOS[kind]();
        const tinted = new THREE.InstancedMesh(tintedGeo, vcMat, spec.count);
        const fixed = new THREE.InstancedMesh(fixedGeo, vcMat, spec.count);
        for (const m of [tinted, fixed]) {
          m.frustumCulled = false;
          m.castShadow = true;
        }
        const agents: Agent[] = [];
        for (let i = 0; i < spec.count; i++) agents.push(spawn(spec.speed, spec.lane, spec.body, agents));
        return { kind, spec, tinted, fixed, agents };
      }),
    [],
  );
  const tintKey = useRef('');

  useFrame((state, delta) => {
    if (!visible) return;
    const dt = Math.min(delta, 0.1);
    const local = !useApp.getState().overview && stage.scene === 'city';
    const ms = simNow();
    const month = hanoi(ms).month;
    const season = activeSeason(ms);
    const key = `${month}|${season}`;
    if (key !== tintKey.current) {
      tintKey.current = key;
      for (const team of teams) {
        for (let i = 0; i < team.spec.count; i++) team.tinted.setColorAt(i, _c.set(tintOf(team.kind, i, month, season)));
        if (team.tinted.instanceColor) team.tinted.instanceColor.needsUpdate = true;
      }
    }
    const hour = env.secOfDay / 3600;
    const now = performance.now() / 1000;
    const t = state.clock.elapsedTime;
    const hx = stage.heroPos.x;
    const hz = stage.heroPos.z;
    let met = '';
    let nearest = MEET;
    for (const team of teams) {
      const n = Math.round(team.spec.count * vendorShare(team.kind, hour, env.rain));
      for (let i = 0; i < n; i++) {
        const a = team.agents[i];
        if (local) keepNear(a, hx, hz, team.agents);
        step(a, dt, now);
        place(a, dt);
        const d = Math.hypot(a.x - hx, a.z - hz);
        if (local && d < nearest) {
          nearest = d;
          met = team.kind;
        }
        const walk = t * 5.5 + i * 1.7;
        _p.set(a.x, Math.abs(Math.sin(walk)) * team.spec.bob, a.z);
        _q.setFromEuler(_e.set(0, a.yaw, team.spec.bob ? Math.sin(walk) * 0.025 : 0, 'YXZ'));
        _m.compose(_p, _q, _s.setScalar(1));
        team.tinted.setMatrixAt(i, _m);
        team.fixed.setMatrixAt(i, _m);
      }
      team.tinted.count = team.fixed.count = n;
      team.tinted.instanceMatrix.needsUpdate = true;
      team.fixed.instanceMatrix.needsUpdate = true;
    }
    if (met) {
      stage.vendor.kind = met;
      stage.vendor.until = realNow() + 0.8;
    }
  });

  return (
    <group visible={visible}>
      {teams.map((team) => (
        <group key={team.kind}>
          <primitive object={team.tinted} />
          <primitive object={team.fixed} />
        </group>
      ))}
    </group>
  );
}

/** Một lượt ghé ngang: đi vào, dừng mời khách một lúc, rồi đi tiếp. Tính bằng giây thật. */
const PASS_EVERY = 52;
const PASS_SPEED = 1.05;
const PASS_REST = 11;

/**
 * Hàng rong ghé ngang quán vỉa hè: đi dọc mép đường trước quán, dừng lại một lúc ở `rest` rồi đi tiếp.
 * `z` là vị trí trên mặt đường, `span` là nửa bề ngang của cảnh. Bấm vào thì nghe rao hàng.
 */
export function PassingVendor({ z = 1.5, span = 7.1, rest = -3.1 }: { z?: number; span?: number; rest?: number }) {
  const parts = useMemo(
    () =>
      VENDOR_KINDS.map((kind) => {
        const [tintedGeo, fixedGeo] = GEOS[kind]();
        return { kind, tintedGeo, fixedGeo, tint: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap }) };
      }),
    [],
  );
  const root = useRef<Group>(null);
  const shown = useRef<(Group | null)[]>([]);
  const kindNow = useRef<VendorKind>('ganh');

  useFrame((state) => {
    const g = root.current!;
    const t = state.clock.elapsedTime;
    const cycle = Math.floor(t / PASS_EVERY);
    const u = t - cycle * PASS_EVERY;
    const hour = env.secOfDay / 3600;
    // Chỉ những loại hàng đang ra phố giờ này mới ghé; không có ai thì lượt này bỏ trống.
    const out = VENDOR_KINDS.filter((kind) => vendorShare(kind, hour, env.rain) > 0.3);
    const dir = hash2(cycle, 811) < 0.5 ? 1 : -1;
    const toRest = Math.abs(rest + dir * span) / PASS_SPEED;
    const total = toRest + PASS_REST + Math.abs(dir * span - rest) / PASS_SPEED;
    if (out.length === 0 || u > total || useApp.getState().speed > 10) {
      g.visible = false;
      return;
    }
    const kind = out[Math.floor(hash2(cycle, 813) * out.length)];
    kindNow.current = kind;
    const resting = u >= toRest && u < toRest + PASS_REST;
    const x = u < toRest ? -dir * span + dir * PASS_SPEED * u : resting ? rest : rest + dir * PASS_SPEED * (u - toRest - PASS_REST);
    const ms = simNow();
    const month = hanoi(ms).month;
    const season = activeSeason(ms);
    parts.forEach((part, i) => {
      const mesh = shown.current[i];
      if (mesh) mesh.visible = part.kind === kind;
      if (part.kind === kind) part.tint.color.set(tintOf(kind, cycle, month, season));
    });
    // Hiện ra và biến mất ở mép cảnh bằng cách phóng to / thu nhỏ nhanh.
    const edge = Math.min(1, u / 0.5, (total - u) / 0.5);
    const walk = t * 5.5;
    const bob = resting ? 0 : SPEC[kind].bob;
    g.visible = true;
    g.position.set(x, Math.abs(Math.sin(walk)) * bob, z);
    // Lúc dừng thì quay mặt vào quán mời khách.
    g.rotation.set(0, resting ? Math.PI : (dir * Math.PI) / 2, 0);
    g.scale.setScalar(Math.max(0.001, edge));
    stage.vendor.kind = kind;
    stage.vendor.until = realNow() + 0.8;
  });

  const cry = (group: Group, n: number) => {
    const ms = simNow();
    say(group, pick(criesOf(kindNow.current, hanoi(ms).month, activeSeason(ms)), n), 2.1);
  };

  return (
    <group ref={root} visible={false}>
      <Tap onTap={cry} motion="bounce">
        {parts.map((part, i) => (
          <group
            key={part.kind}
            ref={(g) => {
              shown.current[i] = g;
            }}
          >
            <mesh geometry={part.tintedGeo} material={part.tint} castShadow dispose={null} />
            <mesh geometry={part.fixedGeo} material={vcMat} castShadow dispose={null} />
          </group>
        ))}
      </Tap>
    </group>
  );
}
