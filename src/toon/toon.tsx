import { Outlines } from '@react-three/drei';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];

/** Màu nét viền. */
export const INK = '#2a2133';

/** Bảng 3 bậc sáng tối cho kiểu tô hoạt hình. */
export const gradientMap = (() => {
  const tex = new THREE.DataTexture(new Uint8Array([118, 188, 255]), 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
})();

export interface MatOpts {
  /** Màu tự phát sáng và cường độ. */
  e?: string;
  ei?: number;
  opacity?: number;
  double?: boolean;
  map?: THREE.Texture;
}

const matCache = new Map<string, THREE.MeshToonMaterial>();

/** Vật liệu toon dùng chung theo màu (có cache). Đừng sửa trực tiếp vật liệu trả về. */
export function toonMat(color: string, o: MatOpts = {}): THREE.MeshToonMaterial {
  const key = `${color}|${o.e ?? ''}|${o.ei ?? ''}|${o.opacity ?? ''}|${o.double ? 1 : 0}|${o.map?.uuid ?? ''}`;
  let mat = matCache.get(key);
  if (!mat) {
    mat = newToon(color, o);
    matCache.set(key, mat);
  }
  return mat;
}

/** Vật liệu toon riêng (không cache) cho thứ cần đổi màu/độ sáng theo thời gian. */
export function newToon(color: string, o: MatOpts = {}): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({ color, gradientMap });
  if (o.e) {
    mat.emissive = new THREE.Color(o.e);
    mat.emissiveIntensity = o.ei ?? 1;
  }
  if (o.opacity !== undefined && o.opacity < 1) {
    mat.transparent = true;
    mat.opacity = o.opacity;
    mat.depthWrite = false;
  }
  if (o.double) mat.side = THREE.DoubleSide;
  if (o.map) mat.map = o.map;
  return mat;
}

/** Vật liệu toon lấy màu theo đỉnh, dùng cho hình đã gộp bằng `bake`. */
export const vcMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });

const geoCache = new Map<string, THREE.BufferGeometry>();

function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

export const G = {
  box: (w: number, h: number, d: number) => cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
  rbox: (w: number, h: number, d: number, r = 0.05) =>
    cached(`rb${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2))),
  ball: (r: number, ws = 20, hs = 14) => cached(`s${r},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs)),
  dome: (r: number, theta = Math.PI / 2, ws = 20, hs = 10) =>
    cached(`d${r},${theta},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, theta)),
  cyl: (rt: number, rb: number, h: number, seg = 18, open = false) =>
    cached(`c${rt},${rb},${h},${seg},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)),
  cap: (r: number, len: number) => cached(`k${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 5, 12)),
  cone: (r: number, h: number, seg = 14, open = false) =>
    cached(`n${r},${h},${seg},${open}`, () => new THREE.ConeGeometry(r, h, seg, 1, open)),
  torus: (r: number, tube: number, arc = Math.PI * 2, rs = 8, ts = 20) =>
    cached(`t${r},${tube},${arc},${rs},${ts}`, () => new THREE.TorusGeometry(r, tube, rs, ts, arc)),
  plane: (w: number, h: number) => cached(`p${w},${h}`, () => new THREE.PlaneGeometry(w, h)),
  circle: (r: number, seg = 24) => cached(`ci${r},${seg}`, () => new THREE.CircleGeometry(r, seg)),
};

export interface PrimProps {
  /** Vị trí, góc xoay (radian), tỉ lệ. */
  p?: V3;
  r?: V3;
  s?: V3 | number;
  /** Màu. */
  c?: string;
  /** Viền nét: true hoặc độ dày. */
  o?: boolean | number;
  cast?: boolean;
  recv?: boolean;
  e?: string;
  ei?: number;
  opacity?: number;
  double?: boolean;
  mat?: THREE.Material | THREE.Material[];
  visible?: boolean;
  children?: ReactNode;
  meshRef?: React.Ref<THREE.Mesh>;
}

function Prim({ geo, ...q }: PrimProps & { geo: THREE.BufferGeometry }) {
  const material = q.mat ?? toonMat(q.c ?? '#ffffff', { e: q.e, ei: q.ei, opacity: q.opacity, double: q.double });
  const s = typeof q.s === 'number' ? ([q.s, q.s, q.s] as V3) : q.s;
  return (
    <mesh
      ref={q.meshRef}
      geometry={geo}
      material={material}
      position={q.p ?? [0, 0, 0]}
      rotation={q.r ?? [0, 0, 0]}
      scale={s ?? [1, 1, 1]}
      castShadow={q.cast ?? true}
      receiveShadow={q.recv ?? true}
      visible={q.visible ?? true}
      dispose={null}
    >
      {q.o ? <Outlines thickness={typeof q.o === 'number' ? q.o : 0.02} color={INK} /> : null}
      {q.children}
    </mesh>
  );
}

type A<N extends number> = N extends 2
  ? [number, number]
  : N extends 3
    ? [number, number, number]
    : [number, number, number, number];

export const Box = ({ a, ...q }: PrimProps & { a: A<3> }) => <Prim geo={G.box(...a)} {...q} />;
export const RBox = ({ a, ...q }: PrimProps & { a: A<3> | A<4> }) => (
  <Prim geo={G.rbox(a[0], a[1], a[2], a[3] ?? 0.05)} {...q} />
);
export const Ball = ({ a, ...q }: PrimProps & { a: number }) => <Prim geo={G.ball(a)} {...q} />;
export const Dome = ({ a, ...q }: PrimProps & { a: A<2> }) => <Prim geo={G.dome(a[0], a[1])} {...q} />;
export const Cyl = ({ a, seg, ...q }: PrimProps & { a: A<3>; seg?: number }) => (
  <Prim geo={G.cyl(a[0], a[1], a[2], seg ?? 18)} {...q} />
);
export const Cap = ({ a, ...q }: PrimProps & { a: A<2> }) => <Prim geo={G.cap(...a)} {...q} />;
export const Cone = ({ a, seg, ...q }: PrimProps & { a: A<2>; seg?: number }) => (
  <Prim geo={G.cone(a[0], a[1], seg ?? 14)} {...q} />
);
export const Torus = ({ a, arc, ...q }: PrimProps & { a: A<2>; arc?: number }) => (
  <Prim geo={G.torus(a[0], a[1], arc ?? Math.PI * 2)} {...q} />
);

export interface BakePart {
  g: THREE.BufferGeometry;
  c: string;
  p?: V3;
  r?: V3;
  s?: V3 | number;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/** Gộp nhiều khối thành một hình có màu theo đỉnh (để vẽ hàng loạt bằng InstancedMesh). */
export function bake(parts: BakePart[]): THREE.BufferGeometry {
  const geos = parts.map((part) => {
    const g = part.g.index ? part.g.toNonIndexed() : part.g.clone();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    const sc = part.s ?? 1;
    _p.set(...(part.p ?? [0, 0, 0]));
    _q.setFromEuler(_e.set(...(part.r ?? [0, 0, 0])));
    if (typeof sc === 'number') _s.set(sc, sc, sc);
    else _s.set(...sc);
    g.applyMatrix4(_m.compose(_p, _q, _s));
    _c.set(part.c);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      colors[i * 3] = _c.r;
      colors[i * 3 + 1] = _c.g;
      colors[i * 3 + 2] = _c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  });
  const merged = mergeGeometries(geos, false);
  if (!merged) throw new Error('bake: không gộp được hình');
  return merged;
}

export interface Inst {
  p: V3;
  ry?: number;
  rx?: number;
  rz?: number;
  s?: V3 | number;
  c?: string;
}

/** Tạo InstancedMesh từ danh sách vị trí. Dùng với <primitive object={...} />. */
export function makeInstanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material | THREE.Material[],
  items: Inst[],
  opts: { cast?: boolean; recv?: boolean } = {},
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  mesh.count = items.length;
  const tinted = items.some((it) => it.c);
  items.forEach((it, i) => {
    _p.set(...it.p);
    _q.setFromEuler(_e.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0, 'YXZ'));
    const sc = it.s ?? 1;
    if (typeof sc === 'number') _s.set(sc, sc, sc);
    else _s.set(...sc);
    mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    if (tinted) mesh.setColorAt(i, _c.set(it.c ?? '#ffffff'));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = opts.recv ?? true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Tạo texture từ canvas 2D. */
export function canvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
