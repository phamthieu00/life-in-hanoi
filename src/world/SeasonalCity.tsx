import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { env } from '../core/env';
import { hash2, mulberry32 } from '../core/rng';
import { useFireworks, useFlagText, useSeason } from '../sets/Seasonal';
import { G, bake, canvasTex, gradientMap, makeInstanced, toonMat, vcMat, type BakePart, type Inst, type V3 } from '../toon/toon';
import { SITES } from './City';
import { Fireworks, glowTex } from './Fireworks';
import { EDGES, ROAD_HALF, XS, ZS, type Edge } from './roadGraph';

/**
 * Trang trí phố theo mùa. Chỉ dựng khi đang trong mùa lễ nên ngày thường không tốn gì.
 * Thứ gì lặp lại dọc phố (dây đèn, cờ, đèn lồng, băng rôn) đều vẽ bằng InstancedMesh.
 */

const SIDE = ROAD_HALF + 2.4;
const DEPTH = 15;
const HG = { x: (XS[9] + XS[10]) / 2, z: (ZS[3] + ZS[5]) / 2 };
/** Đảo nhỏ ở nửa nam Hồ Gươm (phía nam Tháp Rùa), lệch về bờ đông cho người đi đường dễ thấy. */
const ISLE: V3 = [HG.x + 12, 0, HG.z + 66];
/** Cây trên đảo dựng theo cỡ cao khoảng 34 rồi phóng lên cho nổi giữa hồ. */
const ISLE_SCALE = 1.25;

const UP = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

function stick(a: V3, b: V3, radius: number, c: string, seg = 4): BakePart {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _d.length() || 1e-4;
  _e.setFromQuaternion(_q.setFromUnitVectors(UP, _d.divideScalar(len)));
  return {
    g: G.cyl(1, 1, 1, seg),
    c,
    p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    r: [_e.x, _e.y, _e.z],
    s: [radius, len, radius],
  };
}

interface Crossing {
  x: number;
  z: number;
  ry: number;
  id: number;
}

/** Các chỗ có thể căng dây ngang đường: đoạn phố có nhà ở cả hai bên. */
function crossings(step: number): Crossing[] {
  const out: Crossing[] = [];
  EDGES.forEach((e, ei) => {
    if (e.bridge || e.cells[0] !== 'block' || e.cells[1] !== 'block') return;
    const inset = e.horiz ? SIDE + 6 : SIDE + DEPTH + 5;
    const n = Math.floor((e.len - 2 * inset) / step);
    if (n < 0) return;
    const start = (e.len - n * step) / 2;
    for (let k = 0; k <= n; k++) {
      const t = start + k * step;
      out.push({ x: e.horiz ? e.ax + t : e.ax, z: e.horiz ? e.az : e.az + t, ry: e.horiz ? Math.PI / 2 : 0, id: ei * 16 + k });
    }
  });
  return out;
}

/**
 * Đèn quấn quanh thân cây ven đường: hai nhóm bóng nháy so le, đặt đúng vị trí và tỉ lệ của từng cây.
 * Chỉ quấn một nửa số cây cho nhẹ máy.
 */
function trunkLights(trees: Inst[], palette: string[]): { a: THREE.BufferGeometry; b: THREE.BufferGeometry; spots: Inst[] } {
  const bulb = new THREE.IcosahedronGeometry(0.11, 0);
  const groups: BakePart[][] = [[], []];
  const N = 14;
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N;
    const ang = u * 2.5 * Math.PI * 2;
    groups[i % 2].push({ g: bulb, c: palette[i % palette.length], p: [Math.cos(ang) * 0.36, 0.55 + u * 2.6, Math.sin(ang) * 0.36] });
  }
  // Cây ven đường được trồng cách tim đường đúng ROAD_HALF + 1.3.
  const near = (v: number, grid: number[]) => grid.some((g) => Math.abs(Math.abs(v - g) - (ROAD_HALF + 1.3)) < 0.05);
  const spots = trees.filter((t, i) => i % 2 === 0 && (near(t.p[0], XS) || near(t.p[2], ZS))).map(({ p, ry, s }) => ({ p, ry, s }));
  return { a: bake(groups[0]), b: bake(groups[1]), spots };
}

/** Điểm trên dây võng căng ngang đường (theo trục x cục bộ). */
function spanPoint(u: number, y0: number, sag: number, drop = 0): V3 {
  const w = SIDE - 0.2;
  return [-w + 2 * w * u, y0 - sag * 4 * u * (1 - u) - drop, 0];
}

function starGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? 1 : 0.46;
    const ang = Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) shape.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    else shape.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false });
  g.translate(0, 0, -0.15);
  return g;
}

/** Giải phóng hình và vật liệu riêng của một mùa khi mùa đó kết thúc (vật liệu dùng chung thì giữ lại). */
function useDispose(group: THREE.Group, own: { dispose: () => void }[]) {
  useEffect(
    () => () => {
      group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      for (const item of own) item.dispose();
    },
    [group, own],
  );
}

// ───────────────────────────── Noel ─────────────────────────────

const BULB_COLORS = ['#ff5964', '#ffd23f', '#5ce08a', '#58b8ff'];

const BIG_TIERS = [
  { r: 10.5, h: 11, y: 4.2 },
  { r: 8.6, h: 10, y: 10 },
  { r: 6.8, h: 9, y: 15.6 },
  { r: 5, h: 8, y: 20.8 },
  { r: 3.3, h: 7, y: 25.4 },
];
const BIG_TOP = 32.4;

function buildNoel(trees: Inst[]) {
  // Dây đèn căng ngang phố: hai nhóm bóng nháy so le.
  const cordA: BakePart[] = [];
  const bulbsB: BakePart[] = [];
  const Y0 = 8.2;
  const SAG = 1.5;
  for (let k = 0; k < 8; k++) cordA.push(stick(spanPoint(k / 8, Y0, SAG), spanPoint((k + 1) / 8, Y0, SAG), 0.05, '#23242c'));
  const bulb = new THREE.IcosahedronGeometry(0.27, 1);
  for (let i = 0; i < 11; i++) {
    const part: BakePart = { g: bulb, c: BULB_COLORS[i % BULB_COLORS.length], p: spanPoint((i + 0.5) / 11, Y0, SAG, 0.4) };
    (i % 2 ? bulbsB : cordA).push(part);
  }
  const spots: Inst[] = crossings(28).map((c) => ({ p: [c.x, 0, c.z], ry: c.ry }));
  const matA = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const matB = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const garlands = new THREE.Group();
  garlands.add(makeInstanced(bake(cordA), matA, spots, { cast: false, recv: false }));
  garlands.add(makeInstanced(bake(bulbsB), matB, spots, { cast: false, recv: false }));
  const trunks = trunkLights(trees, BULB_COLORS);
  garlands.add(makeInstanced(trunks.a, matA, trunks.spots, { cast: false, recv: false }));
  garlands.add(makeInstanced(trunks.b, matB, trunks.spots, { cast: false, recv: false }));

  // Cây thông lớn trên đảo nhỏ giữa Hồ Gươm.
  const rng = mulberry32(2412);
  const tree: BakePart[] = [
    { g: G.cyl(13, 14, 1.2, 24), c: '#e7dcc3', p: [0, 0.6, 0] },
    { g: G.cyl(1.3, 1.6, 4, 10), c: '#7a5a3c', p: [0, 3, 0] },
  ];
  const BAUBLES = ['#e63946', '#ffd166', '#4cc9f0', '#ffffff', '#ff8fab'];
  const lights: BakePart[][] = BULB_COLORS.map(() => []);
  let index = 0;
  BIG_TIERS.forEach((t, k) => {
    tree.push({ g: G.cone(t.r, t.h, 16), c: k % 2 ? '#39ad68' : '#2f9e5b', p: [0, t.y + t.h / 2, 0] });
    const nb = 11 - k * 1.5;
    for (let i = 0; i < nb; i++) {
      const ang = (i / nb) * Math.PI * 2 + k * 0.6;
      const rad = t.r * 0.94;
      tree.push({ g: G.ball(0.8, 8, 6), c: BAUBLES[(i + k) % BAUBLES.length], p: [Math.cos(ang) * rad, t.y + t.h * 0.05, Math.sin(ang) * rad] });
    }
    const nl = 16 - k * 2;
    for (let i = 0; i < nl; i++, index++) {
      const ang = ((i + 0.5) / nl) * Math.PI * 2 + k * 0.6;
      const f = 0.36 + (i % 2) * 0.2;
      const rad = t.r * (1 - f) + 0.25;
      lights[index % lights.length].push({ g: G.ball(0.5, 6, 5), c: '#ffffff', p: [Math.cos(ang) * rad, t.y + t.h * f, Math.sin(ang) * rad] });
    }
  });
  const GIFTS = ['#e63946', '#3d9bff', '#ffd166', '#9b5de5', '#52b788', '#ff8fab'];
  GIFTS.forEach((c, i) => {
    const ang = (i / GIFTS.length) * Math.PI * 2 + 0.4;
    const w = 2 + rng() * 1.2;
    const h = 1.6 + rng() * 1.4;
    const p: V3 = [Math.cos(ang) * 9.6, 1.2 + h / 2, Math.sin(ang) * 9.6];
    tree.push({ g: G.box(w, h, w), c, p, r: [0, ang, 0] });
    tree.push({ g: G.box(w * 0.22, h + 0.06, w + 0.06), c: '#ffffff', p, r: [0, ang, 0] });
    tree.push({ g: G.box(w + 0.06, h + 0.06, w * 0.22), c: '#ffffff', p, r: [0, ang, 0] });
  });
  const lightMats = BULB_COLORS.map(() => new THREE.MeshBasicMaterial({ toneMapped: false }));
  const lightGeos = lights.map((parts) => bake(parts));
  const starMat = new THREE.MeshBasicMaterial({ color: '#ffd23f', toneMapped: false });
  const treeGeo = bake(tree);
  const star = starGeometry();
  return { garlands, matA, matB, treeGeo, lightGeos, lightMats, star, starMat, own: [treeGeo, star, ...lightGeos, matA, matB, starMat, ...lightMats] };
}

const _c = new THREE.Color();

function NoelCity({ visible, trees }: { visible: boolean; trees: Inst[] }) {
  const built = useMemo(() => buildNoel(trees), [trees]);
  const star = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.SpriteMaterial>(null);
  const aura = useRef<THREE.SpriteMaterial>(null);
  useDispose(built.garlands, built.own);
  useFrame((state) => {
    if (!visible) return;
    const t = state.clock.elapsedTime;
    const n = env.night;
    // Ban ngày bóng đèn chỉ là chấm màu; đêm xuống thì nháy rõ và sáng hẳn lên.
    const flip = Math.floor(t / 0.7) % 2 === 0;
    const hi = 0.9 + n * 0.1;
    const lo = 0.8 - n * 0.45;
    built.matA.color.setScalar(flip ? hi : lo);
    built.matB.color.setScalar(flip ? lo : hi);
    built.lightMats.forEach((m, i) => {
      const on = Math.sin(t * 2.6 + i * (Math.PI / 2)) > -0.55;
      m.color.set(BULB_COLORS[i]).multiplyScalar(on ? 0.9 + n * 0.1 : 0.45 - n * 0.2);
    });
    star.current!.rotation.y = t * 0.6;
    built.starMat.color.copy(_c.set('#e9b82f')).lerp(_c.set('#fff1a8'), n * (0.75 + Math.sin(t * 3) * 0.25));
    halo.current!.opacity = n * 0.85;
    aura.current!.opacity = n * 0.3;
  });
  return (
    <group>
      <primitive object={built.garlands} />
      <group position={ISLE} scale={ISLE_SCALE}>
        <mesh geometry={built.treeGeo} material={vcMat} castShadow receiveShadow dispose={null} />
        {built.lightGeos.map((g, i) => (
          <mesh key={i} geometry={g} material={built.lightMats[i]} dispose={null} />
        ))}
        <mesh ref={star} geometry={built.star} material={built.starMat} position={[0, BIG_TOP + 1.9, 0]} scale={2.5} dispose={null} />
        <sprite position={[0, BIG_TOP + 1.9, 0]} scale={18}>
          <spriteMaterial ref={halo} map={glowTex()} color="#ffe08a" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
        <sprite position={[0, 17, 0]} scale={[52, 58, 1]}>
          <spriteMaterial ref={aura} map={glowTex()} color="#ffd9a0" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      </group>
    </group>
  );
}

// ───────────────────────────── Tết ─────────────────────────────

function sidePoint(e: Edge, t: number, sg: number, off: number): [number, number] {
  return e.horiz ? [e.ax + t, e.az + sg * off] : [e.ax + sg * off, e.az + t];
}
/** Góc quay để mặt trước (+z) nhìn ra đường. */
const faceYaw = (e: Edge, sg: number) => (e.horiz ? (sg > 0 ? Math.PI : 0) : sg > 0 ? -Math.PI / 2 : Math.PI / 2);

const NEW_YEAR = 'CHÚC MỪNG NĂM MỚI';

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, rad: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? rad : rad * 0.4;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

/** Cờ đỏ sao vàng trước nhà. Trả về các vật liệu / ảnh cần giải phóng. */
function addFlags(group: THREE.Group, R: (lo: number, hi: number) => number): { dispose: () => void }[] {
  // Cờ đỏ sao vàng cắm chếch ra từ mặt tiền nhà.
  const flags: Inst[] = [];
  for (const e of EDGES) {
    if (e.bridge) continue;
    for (const k of [0, 1] as const) {
      if (e.cells[k] !== 'block') continue;
      const sg = k === 0 ? -1 : 1;
      const inset = e.horiz ? SIDE : SIDE + DEPTH + 1;
      for (let t = inset + R(2, 8); t < e.len - inset - 2; t += R(12, 20)) {
        const [x, z] = sidePoint(e, t, sg, SIDE - 0.05);
        if (SITES.some((s) => Math.hypot(s.x - x, s.z - z) < 15)) continue;
        flags.push({ p: [x, R(5.4, 6.6), z], ry: faceYaw(e, sg), s: R(0.9, 1.2) });
      }
    }
  }
  const TILT = 0.66;
  const pole = bake([{ g: G.box(0.08, 3.2, 0.08), c: '#8d949e', p: [0, 1.6 * Math.cos(TILT), 1.6 * Math.sin(TILT)], r: [TILT, 0, 0] }]);
  const cloth = new THREE.PlaneGeometry(1.9, 1.3);
  cloth.translate(0.95, 2.5, 0);
  cloth.rotateY(-Math.PI / 2);
  cloth.rotateX(TILT);
  const flagTex = canvasTex(96, 64, (ctx, w, h) => {
    ctx.fillStyle = '#da251d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffff00';
    drawStar(ctx, w / 2, h / 2, h * 0.3);
  });
  group.add(makeInstanced(pole, vcMat, flags, { cast: false }));
  group.add(makeInstanced(cloth, toonMat('#ffffff', { map: flagTex, double: true }), flags, { recv: false }));
  return [flagTex];
}

/** Chia các chỗ căng dây: một ít treo băng rôn, phần còn lại (tới ngưỡng `upTo`) treo dây trang trí. */
function hangings(upTo: number): { strings: Inst[]; banners: Inst[] } {
  const strings: Inst[] = [];
  const banners: Inst[] = [];
  for (const c of crossings(28)) {
    const h = hash2(c.id, 77);
    if (h < 0.16) banners.push({ p: [c.x, 0, c.z], ry: c.ry });
    else if (h < upTo) strings.push({ p: [c.x, 0, c.z], ry: c.ry });
  }
  return { strings, banners };
}

/** Băng rôn chữ vàng nền đỏ căng ngang phố. */
function addBanners(group: THREE.Group, banners: Inst[], text: string) {
  const bannerTex = canvasTex(1024, 128, (ctx, w, h) => {
    ctx.fillStyle = '#c1121f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#ffd60a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Chữ dài thì thu nhỏ cho vừa giữa hai ngôi sao.
    let size = 78;
    do ctx.font = `bold ${size}px sans-serif`;
    while (ctx.measureText(text).width > w - 230 && (size -= 4) > 30);
    ctx.fillText(text, w / 2, h / 2 + 6);
    drawStar(ctx, 70, h / 2, 34);
    drawStar(ctx, w - 70, h / 2, 34);
  });
  const front = new THREE.PlaneGeometry(12.6, 1.6);
  const back = front.clone().rotateY(Math.PI);
  const bannerGeo = mergeGeometries([front, back], false)!;
  bannerGeo.translate(0, 7.9, 0);
  const bannerMat = new THREE.MeshToonMaterial({ map: bannerTex, gradientMap, emissive: new THREE.Color('#ffffff'), emissiveMap: bannerTex, emissiveIntensity: 0.15 });
  group.add(makeInstanced(bannerGeo, bannerMat, banners, { recv: false }));
  const ropes = bake([
    stick([-(SIDE - 0.1), 9.4, 0], [-6.3, 8.6, 0], 0.04, '#23242c'),
    stick([SIDE - 0.1, 9.4, 0], [6.3, 8.6, 0], 0.04, '#23242c'),
  ]);
  group.add(makeInstanced(ropes, vcMat, banners, { cast: false, recv: false }));
  return { bannerTex, bannerMat };
}

function buildTet(trees: Inst[]) {
  const rng = mulberry32(20270206);
  const R = (lo: number, hi: number) => lo + rng() * (hi - lo);
  const group = new THREE.Group();
  const flagOwn = addFlags(group, R);

  // Dây đèn lồng và băng rôn căng ngang phố.
  const { strings, banners } = hangings(0.62);
  const Y0 = 8.4;
  const SAG = 1.2;
  const lantern: BakePart[] = [];
  for (let k = 0; k < 8; k++) lantern.push(stick(spanPoint(k / 8, Y0, SAG), spanPoint((k + 1) / 8, Y0, SAG), 0.045, '#23242c'));
  for (const u of [0.14, 0.32, 0.5, 0.68, 0.86]) {
    const [x, y] = spanPoint(u, Y0, SAG);
    lantern.push({ g: G.box(0.05, 0.5, 0.05), c: '#23242c', p: [x, y - 0.25, 0] });
    lantern.push({ g: G.ball(0.58, 8, 6), c: '#e5262d', p: [x, y - 0.95, 0], s: [1, 0.9, 1] });
    lantern.push({ g: G.cyl(0.24, 0.3, 0.16, 8), c: '#f2c14e', p: [x, y - 0.45, 0] });
    lantern.push({ g: G.cyl(0.3, 0.24, 0.16, 8), c: '#f2c14e', p: [x, y - 1.45, 0] });
    lantern.push({ g: G.box(0.1, 0.7, 0.1), c: '#d62828', p: [x, y - 1.88, 0] });
  }
  const lanternMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap, emissive: new THREE.Color('#ff2a1f'), emissiveIntensity: 0 });
  group.add(makeInstanced(bake(lantern), lanternMat, strings, { recv: false }));

  const { bannerTex, bannerMat } = addBanners(group, banners, NEW_YEAR);

  // Đèn vàng đỏ quấn thân cây ven đường.
  const trunks = trunkLights(trees, ['#ffd23f', '#ff5964', '#ffb347', '#ffd23f', '#ff5964']);
  const trunkA = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const trunkB = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  group.add(makeInstanced(trunks.a, trunkA, trunks.spots, { cast: false, recv: false }));
  group.add(makeInstanced(trunks.b, trunkB, trunks.spots, { cast: false, recv: false }));

  // Cây đào lớn trong chậu trên đảo nhỏ giữa Hồ Gươm.
  const PINKS = ['#ff8fb1', '#ffa9c4', '#ff7aa2', '#ffc4d6'];
  const peach: BakePart[] = [
    { g: G.cyl(13, 14, 1.2, 24), c: '#e7dcc3', p: [0, 0.6, 0] },
    { g: G.cyl(4.6, 3.6, 3.6, 14), c: '#c96a3d', p: [0, 3, 0] },
    { g: G.cyl(5, 5, 0.6, 14), c: '#a8522c', p: [0, 4.9, 0] },
    { g: G.cyl(4.72, 4.4, 0.9, 14), c: '#d62828', p: [0, 3.4, 0] },
    stick([0, 5, 0], [0.8, 12, 0.4], 1.0, '#5b3a29', 7),
  ];
  const ico = (r: number) => new THREE.IcosahedronGeometry(r, 1);
  const blob = (x: number, y: number, z: number, r: number) => peach.push({ g: ico(r), c: PINKS[Math.floor(rng() * PINKS.length)], p: [x, y, z] });
  blob(0.8, 20, 0.4, 4.6);
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + R(-0.3, 0.3);
    const reach = R(7, 10.5);
    const top: V3 = [0.8 + Math.cos(ang) * reach, R(15, 23), 0.4 + Math.sin(ang) * reach];
    peach.push(stick([0.8, 11.5, 0.4], top, 0.42, '#5b3a29', 6));
    blob(top[0], top[1] + 0.8, top[2], R(3.2, 4.4));
    blob(0.8 + (top[0] - 0.8) * 0.55 + R(-1, 1), 11.5 + (top[1] - 11.5) * 0.6 + R(0, 2), 0.4 + (top[2] - 0.4) * 0.55 + R(-1, 1), R(2.4, 3.2));
    // Đèn lồng nhỏ treo dưới tán.
    peach.push({ g: G.box(0.08, 1.6, 0.08), c: '#23242c', p: [top[0], top[1] - 3.4, top[2]] });
    peach.push({ g: G.ball(0.9, 8, 6), c: '#e5262d', p: [top[0], top[1] - 4.8, top[2]], s: [1, 0.9, 1] });
    peach.push({ g: G.box(0.14, 0.9, 0.14), c: '#f2c14e', p: [top[0], top[1] - 6, top[2]] });
  }
  const peachGeo = bake(peach);
  return { group, lanternMat, bannerMat, trunkA, trunkB, peachGeo, own: [peachGeo, lanternMat, bannerMat, trunkA, trunkB, ...flagOwn, bannerTex] };
}

function TetCity({ visible, trees }: { visible: boolean; trees: Inst[] }) {
  const built = useMemo(() => buildTet(trees), [trees]);
  useDispose(built.group, built.own);
  useFrame((state) => {
    if (!visible) return;
    const n = env.night;
    built.lanternMat.emissiveIntensity = n * 0.6;
    built.bannerMat.emissiveIntensity = 0.12 + n * 0.3;
    const flip = Math.floor(state.clock.elapsedTime / 0.9) % 2 === 0;
    const hi = 0.9 + n * 0.1;
    const lo = 0.8 - n * 0.4;
    built.trunkA.color.setScalar(flip ? hi : lo);
    built.trunkB.color.setScalar(flip ? lo : hi);
  });
  return (
    <group>
      <primitive object={built.group} />
      <group position={ISLE} scale={ISLE_SCALE}>
        <mesh geometry={built.peachGeo} material={vcMat} castShadow receiveShadow dispose={null} />
      </group>
    </group>
  );
}

// ───────────────────────────── Cờ hoa ngày lễ ─────────────────────────────

function buildFlagCity(text: string) {
  const rng = mulberry32(19450902);
  const group = new THREE.Group();
  const own = addFlags(group, (lo, hi) => lo + rng() * (hi - lo));
  const { strings, banners } = hangings(0.5);
  const { bannerTex, bannerMat } = addBanners(group, banners, text);
  // Dây cờ đuôi nheo đỏ vàng.
  const Y0 = 8.4;
  const SAG = 1.1;
  const parts: BakePart[] = [];
  for (let k = 0; k < 8; k++) parts.push(stick(spanPoint(k / 8, Y0, SAG), spanPoint((k + 1) / 8, Y0, SAG), 0.045, '#23242c'));
  const tri = new THREE.CylinderGeometry(1, 1, 0.08, 3).rotateX(Math.PI / 2).rotateZ(Math.PI);
  for (let i = 0; i < 15; i++) parts.push({ g: tri, c: i % 2 ? '#ffd23f' : '#da251d', p: spanPoint((i + 0.5) / 15, Y0, SAG, 0.42), s: 0.5 });
  group.add(makeInstanced(bake(parts), vcMat, strings, { recv: false }));

  // Cột cờ lớn trên đảo giữa Hồ Gươm.
  const isle = bake([
    { g: G.cyl(13, 14, 1.2, 24), c: '#e7dcc3', p: [0, 0.6, 0] },
    { g: G.cyl(5, 6, 2.2, 8), c: '#d9c7a0', p: [0, 2.3, 0] },
    { g: G.cyl(3.4, 4.2, 2, 8), c: '#cdb98e', p: [0, 4.3, 0] },
    { g: G.cyl(0.28, 0.4, 28, 8), c: '#e6e9ee', p: [0, 19, 0] },
    { g: G.ball(0.7, 10, 8), c: '#ffd23f', p: [0, 33.4, 0] },
    ...Array.from({ length: 14 }, (_, i): BakePart => ({ g: G.ball(1.3, 8, 6), c: i % 2 ? '#ffd23f' : '#e5383b', p: [Math.cos((i / 14) * Math.PI * 2) * 9.5, 1.7, Math.sin((i / 14) * Math.PI * 2) * 9.5], s: [1, 0.8, 1] })),
  ]);
  const cloth = bake([
    { g: G.box(13.5, 9, 0.18), c: '#da251d', p: [6.9, 0, 0] },
    { g: starGeometry(), c: '#ffde00', p: [6.9, 0, 0], s: [2.5, 2.5, 0.9] },
  ]);
  return { group, bannerMat, isle, cloth, own: [...own, isle, cloth, bannerMat, bannerTex] };
}

function FlagCity({ visible, text }: { visible: boolean; text: string }) {
  const built = useMemo(() => buildFlagCity(text), [text]);
  const cloth = useRef<THREE.Mesh>(null);
  useDispose(built.group, built.own);
  useFrame((state) => {
    if (!visible) return;
    built.bannerMat.emissiveIntensity = 0.12 + env.night * 0.3;
    cloth.current!.rotation.y = 0.5 + Math.sin(state.clock.elapsedTime * 0.9) * 0.14;
  });
  return (
    <group>
      <primitive object={built.group} />
      <group position={ISLE} scale={ISLE_SCALE}>
        <mesh geometry={built.isle} material={vcMat} castShadow receiveShadow dispose={null} />
        <mesh ref={cloth} geometry={built.cloth} material={vcMat} position={[0, 28, 0]} castShadow dispose={null} />
      </group>
    </group>
  );
}

// ───────────────────────────── Trung Thu ─────────────────────────────

function buildMoonCity(trees: Inst[]) {
  const group = new THREE.Group();
  const { strings, banners } = hangings(0.62);
  const Y0 = 8.4;
  const SAG = 1.2;
  const cord: BakePart[] = [];
  const glow: BakePart[] = [];
  for (let k = 0; k < 8; k++) cord.push(stick(spanPoint(k / 8, Y0, SAG), spanPoint((k + 1) / 8, Y0, SAG), 0.045, '#23242c'));
  const star = starGeometry();
  const PAPER = ['#ff4d4d', '#ffd23f', '#ff4d4d', '#4ddb7a', '#ff4d4d'];
  [0.14, 0.32, 0.5, 0.68, 0.86].forEach((u, i) => {
    const [x, y] = spanPoint(u, Y0, SAG);
    cord.push({ g: G.box(0.05, 0.5, 0.05), c: '#23242c', p: [x, y - 0.25, 0] });
    cord.push({ g: new THREE.TorusGeometry(0.82, 0.045, 5, 24), c: '#e8c07a', p: [x, y - 1.28, 0] });
    glow.push({ g: star, c: PAPER[i], p: [x, y - 1.28, 0], s: 0.74 });
  });
  group.add(makeInstanced(bake(cord), vcMat, [...strings, ...banners], { recv: false }));
  const paper = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  group.add(makeInstanced(bake(glow), paper, [...strings, ...banners], { recv: false }));
  const trunks = trunkLights(trees, ['#ffd23f', '#ff5964', '#5ce08a', '#ffb347']);
  const trunkA = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const trunkB = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  group.add(makeInstanced(trunks.a, trunkA, trunks.spots, { cast: false, recv: false }));
  group.add(makeInstanced(trunks.b, trunkB, trunks.spots, { cast: false, recv: false }));

  // Đèn ông sao khổng lồ trên đảo giữa Hồ Gươm.
  const base = bake([
    { g: G.cyl(13, 14, 1.2, 24), c: '#e7dcc3', p: [0, 0.6, 0] },
    { g: G.cyl(4.4, 5.4, 2.4, 12), c: '#c1121f', p: [0, 2.4, 0] },
    { g: G.cyl(4.6, 4.6, 0.4, 12), c: '#ffd166', p: [0, 3.7, 0] },
    { g: G.cyl(0.5, 0.6, 8, 8), c: '#e8c07a', p: [0, 7.4, 0] },
    { g: new THREE.TorusGeometry(12.6, 0.42, 6, 48), c: '#e8c07a', p: [0, 22, 0] },
    ...Array.from({ length: 12 }, (_, i): BakePart => ({ g: G.cyl(1.5, 1.6, 1.2, 12), c: i % 2 ? '#c9803f' : '#fdf3df', p: [Math.cos((i / 12) * Math.PI * 2) * 9.6, 1.8, Math.sin((i / 12) * Math.PI * 2) * 9.6] })),
  ]);
  const bigPaper = new THREE.MeshBasicMaterial({ color: '#ff4d4d', toneMapped: false });
  return { group, paper, trunkA, trunkB, base, star, bigPaper, own: [base, star, paper, trunkA, trunkB, bigPaper] };
}

function MoonCity({ visible, trees }: { visible: boolean; trees: Inst[] }) {
  const built = useMemo(() => buildMoonCity(trees), [trees]);
  const halo = useRef<THREE.SpriteMaterial>(null);
  useDispose(built.group, built.own);
  useFrame((state) => {
    if (!visible) return;
    const t = state.clock.elapsedTime;
    const n = env.night;
    built.paper.color.setScalar(0.82 + n * 0.18 + Math.sin(t * 4.3) * Math.sin(t * 1.9) * 0.05 * n);
    built.bigPaper.color.set('#e8403c').lerp(_c.set('#ff6a4d'), n * (0.7 + Math.sin(t * 2.2) * 0.3));
    const flip = Math.floor(t / 0.9) % 2 === 0;
    built.trunkA.color.setScalar(flip ? 0.9 + n * 0.1 : 0.8 - n * 0.4);
    built.trunkB.color.setScalar(flip ? 0.8 - n * 0.4 : 0.9 + n * 0.1);
    halo.current!.opacity = n * 0.5;
  });
  return (
    <group>
      <primitive object={built.group} />
      <group position={ISLE} scale={ISLE_SCALE}>
        <group rotation={[0, 0.5, 0]}>
          <mesh geometry={built.base} material={vcMat} castShadow receiveShadow dispose={null} />
          <mesh geometry={built.star} material={built.bigPaper} position={[0, 22, 0]} scale={[11.6, 11.6, 5]} castShadow dispose={null} />
        </group>
        <sprite position={[0, 22, 0]} scale={52}>
          <spriteMaterial ref={halo} map={glowTex()} color="#ff9a6a" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      </group>
    </group>
  );
}

/** Đặt trong `City`: tự hiện đồ trang trí phố theo mùa và pháo hoa trên Hồ Gươm. */
export function SeasonalCity({ visible, trees }: { visible: boolean; trees: Inst[] }) {
  const season = useSeason();
  const fireworks = useFireworks();
  const text = useFlagText();
  return (
    <>
      {season === 'noel' && <NoelCity visible={visible} trees={trees} />}
      {season === 'tet' && <TetCity visible={visible} trees={trees} />}
      {season === 'cohoa' && <FlagCity key={text} visible={visible} text={text} />}
      {season === 'trungthu' && <MoonCity visible={visible} trees={trees} />}
      {fireworks && visible && <Fireworks p={[HG.x, 0, HG.z]} />}
    </>
  );
}
