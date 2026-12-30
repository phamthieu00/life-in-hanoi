import { Html, useGLTF } from '@react-three/drei';
import { htmlPortal } from '../ui/portal';
import { useFrame } from '@react-three/fiber';
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ME } from '../config/me';
import { simNow, useApp } from '../core/clock';
import { env } from '../core/env';
import { crownColor } from '../core/flowers';
import { hanoi } from '../core/time';
import { mulberry32 } from '../core/rng';
import { Ball, Box, Cone, Cyl, G, bake, canvasTex, gradientMap, makeInstanced, toonMat, vcMat, type Inst, type V3 } from '../toon/toon';
import { Landmarks } from './Landmarks';
import { ADJ, EDGES, ROAD_HALF, XS, ZS, cellAt, nodePos, placeBuilding, type Edge } from './roadGraph';
import { SeasonalCity } from './SeasonalCity';

/** Mép nhà cách tim đường. */
const SIDE = ROAD_HALF + 2.4;
const DEPTH = 15;
const FLOOR_H = 3.1;

export const HOUSE_TINTS = ['#f8e6a8', '#f5ecd9', '#d3ead8', '#d2e5f3', '#f7d0b9', '#f4c9d2', '#e6e6e6', '#b0dad3', '#eccb72', '#ffffff', '#f2b8a0', '#c8d6f0'];
const SIGN_COLORS = ['#e63946', '#118ab2', '#06a77d', '#f77f00', '#7b2cbf', '#d62828', '#0077b6'];
const FRAME_COLORS = ['#3d7a5c', '#7a5236', '#f4f4f4', '#365f91', '#8a8f98'];
/** Màu xanh sẵn có của tán cây; cây nào đổi màu theo mùa hoa thì xem `src/core/flowers.ts`. */
const TREE_TINTS = ['#5fb85a', '#4ea651', '#74c365', '#3f9b54', '#66bb6a', '#5fb85a', '#4ea651', '#58b060', '#6cc070', '#49a352'];
const AWNING_COLORS = ['#e63946', '#118ab2', '#2a9d8f', '#f4a261', '#ffd166', '#9b5de5', '#ef476f'];

export interface Facade {
  map: THREE.CanvasTexture;
  glow: THREE.CanvasTexture;
}

function twin(w: number, h: number, draw: (a: CanvasRenderingContext2D, b: CanvasRenderingContext2D) => void): Facade {
  let glow!: THREE.CanvasTexture;
  const map = canvasTex(w, h, (a) => {
    glow = canvasTex(w, h, (b) => {
      b.fillStyle = '#000000';
      b.fillRect(0, 0, w, h);
      draw(a, b);
    });
  });
  return { map, glow };
}

/** Mặt tiền nhà ống: tầng trệt là cửa hàng, các tầng trên có ban công. `glow` là phần cửa sổ sáng đèn. */
export function makeFacade(floors: number, seed: number): Facade {
  const W = 128;
  const FH = 64;
  const H = FH * floors;
  const rng = mulberry32(seed);
  const pick = <T,>(items: T[]) => items[Math.floor(rng() * items.length)];
  return twin(W, H, (a, b) => {
    a.fillStyle = '#f7f2e8';
    a.fillRect(0, 0, W, H);
    const frame = pick(FRAME_COLORS);
    for (let f = 0; f < floors; f++) {
      const y = H - (f + 1) * FH;
      if (f === 0) {
        a.fillStyle = pick(SIGN_COLORS);
        a.fillRect(4, y + 3, 120, 14);
        a.fillStyle = '#ffffff';
        const letters = 6 + Math.floor(rng() * 6);
        for (let k = 0; k < letters; k++) a.fillRect(12 + k * 9, y + 7, 6, 6);
        b.fillStyle = '#6b5223';
        b.fillRect(4, y + 3, 120, 14);
        const closed = rng() < 0.3;
        a.fillStyle = closed ? '#aab3bd' : '#39404d';
        a.fillRect(10, y + 20, 108, 44);
        if (closed) {
          a.fillStyle = '#8f99a4';
          for (let ly = y + 24; ly < y + 64; ly += 6) a.fillRect(10, ly, 108, 1.5);
        } else {
          for (let k = 0; k < 5; k++) {
            a.fillStyle = pick(AWNING_COLORS);
            a.fillRect(16 + k * 20, y + 40 + Math.floor(rng() * 10), 14, 14);
          }
          b.fillStyle = '#ffdf9e';
          b.fillRect(10, y + 20, 108, 44);
        }
        continue;
      }
      a.fillStyle = '#d9cfbb';
      a.fillRect(0, y + 57, W, 5);
      const n = rng() < 0.5 ? 1 : 2;
      const ww = n === 1 ? 54 : 34;
      for (let k = 0; k < n; k++) {
        const x = n === 1 ? 37 : 18 + k * 58;
        a.fillStyle = frame;
        a.fillRect(x, y + 10, ww, 47);
        a.fillStyle = '#a8cfe6';
        a.fillRect(x + 4, y + 14, ww - 8, 39);
        a.fillStyle = frame;
        a.fillRect(x + ww / 2 - 1, y + 10, 2, 47);
        if (rng() < 0.5) {
          b.fillStyle = pick(['#ffd98a', '#ffe7b3', '#cfe6ff', '#ffc87a']);
          b.fillRect(x + 4, y + 14, ww - 8, 39);
        }
      }
      a.fillStyle = '#5d6470';
      for (let x = 4; x < W; x += 8) a.fillRect(x, y + 42, 1.5, 15);
      a.fillRect(0, y + 41, W, 2);
      if (rng() < 0.35) {
        a.fillStyle = '#eceff3';
        a.fillRect(100, y + 26, 20, 13);
        a.fillStyle = '#b8c0c9';
        a.fillRect(102, y + 30, 16, 1.5);
        a.fillRect(102, y + 34, 16, 1.5);
      }
      if (rng() < 0.45) {
        a.fillStyle = '#5fb85a';
        a.beginPath();
        a.arc(10 + rng() * 108, y + 44, 7, 0, Math.PI * 2);
        a.fill();
      }
    }
    a.fillStyle = '#e6dcc8';
    a.fillRect(0, 0, W, 4);
  });
}

/** Mặt kính của cao ốc. */
function makeGlass(seed: number, base: string): Facade {
  const W = 128;
  const H = 256;
  const rng = mulberry32(seed);
  const c = new THREE.Color();
  return twin(W, H, (a, b) => {
    a.fillStyle = base;
    a.fillRect(0, 0, W, H);
    for (let r = 0; r < 16; r++) {
      for (let col = 0; col < 8; col++) {
        c.set(base).offsetHSL(0, 0, (rng() - 0.5) * 0.14);
        a.fillStyle = `#${c.getHexString()}`;
        a.fillRect(col * 16 + 1.5, r * 16 + 1.5, 13, 13);
        if (rng() < 0.3) {
          b.fillStyle = rng() < 0.8 ? '#ffefb0' : '#cfe6ff';
          b.fillRect(col * 16 + 1.5, r * 16 + 1.5, 13, 13);
        }
      }
    }
  });
}

export function boxMats(f: Facade, allSides = false): THREE.Material[] {
  const side = new THREE.MeshToonMaterial({ color: '#f2ece0', gradientMap });
  const roof = new THREE.MeshToonMaterial({ color: '#c9c2b6', gradientMap });
  const front = new THREE.MeshToonMaterial({
    color: '#ffffff',
    map: f.map,
    gradientMap,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: f.glow,
    emissiveIntensity: 0,
  });
  return allSides ? [front, front, roof, roof, front, front] : [side, side, roof, roof, front, side];
}

/** Khối hộp đơn vị có gốc ở đáy. */
export const UNIT_BOX = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.translate(0, 0.5, 0);
  return g;
})();

/** Cây ven đường: thân và tán (tán nhuộm màu theo từng cây). */
export function treeGeos(): { trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry } {
  const trunk = G.cyl(0.2, 0.3, 3.4, 7).clone();
  trunk.translate(0, 1.7, 0);
  const ico = (r: number) => new THREE.IcosahedronGeometry(r, 1);
  const crown = bake([
    { g: ico(2.3), c: '#ffffff', p: [0, 5.1, 0] },
    { g: ico(1.5), c: '#f1f1f1', p: [1.4, 4.2, 0.4] },
    { g: ico(1.6), c: '#e6e6e6', p: [-1.1, 4.4, -0.7] },
  ]);
  return { trunk, crown };
}

interface Site {
  kind: 'home' | 'office' | 'cafe' | 'gym' | 'court' | 'beer';
  x: number;
  z: number;
  /** Mặt tiền quay về hướng nào. */
  ry: number;
}

const siteOf = (kind: Site['kind']): Site => {
  const b = placeBuilding(ME[kind], kind === 'office' ? 24 : 12);
  return { kind, x: b.x, z: b.z, ry: b.sz > 0 ? Math.PI : 0 };
};
const MAIN_SITES = (['home', 'office', 'cafe', 'gym'] as const).map(siteOf);
/** Thêm sau: nhà và cây trùng chỗ được lọc khi thành phố đã dựng xong, để dãy số ngẫu nhiên và hình dạng phố giữ nguyên. */
const LATER_SITES = (['court', 'beer'] as const).map(siteOf);
export const SITES: Site[] = [...MAIN_SITES, ...LATER_SITES];

function sidePoint(e: Edge, t: number, sg: number, off: number): [number, number] {
  return e.horiz ? [e.ax + t, e.az + sg * off] : [e.ax + sg * off, e.az + t];
}
/** Góc quay để mặt trước (+z) nhìn ra đường. */
const faceYaw = (e: Edge, sg: number) => (e.horiz ? (sg > 0 ? Math.PI : 0) : sg > 0 ? -Math.PI / 2 : Math.PI / 2);

function buildCity() {
  const rng = mulberry32(20261224);
  const R = (a: number, b: number) => a + rng() * (b - a);
  const pick = <T,>(items: T[]) => items[Math.floor(rng() * items.length)];

  const VARIANTS = 3;
  const houses: Inst[][] = Array.from({ length: 3 * VARIANTS }, () => []);
  const towers: Inst[][] = [[], [], []];
  const awnings: Inst[] = [];
  const tanks: Inst[] = [];
  const huts: Inst[] = [];
  const trees: Inst[] = [];
  const poles: Inst[] = [];
  const lamps: Inst[] = [];
  const bulbs: Inst[] = [];
  const glows: Inst[] = [];
  const patches: Inst[] = [];
  const crossings: Inst[] = [];
  const kenney: { file: string; p: V3; s: number; ry: number }[] = [];
  const wires: number[] = [];

  const nearSite = (x: number, z: number, r: number) => MAIN_SITES.some((s) => Math.hypot(s.x - x, s.z - z) < r);
  const tree = (x: number, z: number, s = R(0.8, 1.35)) =>
    trees.push({ p: [x, 0, z], ry: R(0, 6.28), s: [s, s * R(0.9, 1.2), s], c: pick(TREE_TINTS) });

  for (const e of EDGES) {
    for (const k of [0, 1] as const) {
      const sg = k === 0 ? -1 : 1;
      const cell = e.cells[k];
      const yaw = faceYaw(e, sg);

      // Nhà dọc hai bên đường.
      if (!e.bridge && (cell === 'block' || cell === 'cbd')) {
        const inset = e.horiz ? SIDE : SIDE + (cell === 'cbd' ? 26 : DEPTH) + 1;
        let t = inset;
        const end = e.len - inset;
        while (t < end) {
          if (cell === 'cbd') {
            const w = R(16, 23);
            if (t + w > end) break;
            const d = R(16, 22);
            const [x, z] = sidePoint(e, t + w / 2, sg, SIDE + 2 + d / 2);
            if (!nearSite(x, z, 30)) towers[Math.floor(rng() * 3)].push({ p: [x, 0, z], ry: yaw, s: [w, R(30, 74), d] });
            t += w + R(4, 9);
          } else {
            const w = R(4.4, 6.2);
            if (t + w > end) break;
            const d = R(11, DEPTH);
            const floors = 3 + Math.floor(rng() * 3);
            const h = floors * FLOOR_H * R(0.96, 1.05);
            const [x, z] = sidePoint(e, t + w / 2, sg, SIDE + d / 2);
            if (!nearSite(x, z, 14)) {
              const tint = pick(HOUSE_TINTS);
              houses[(floors - 3) * VARIANTS + Math.floor(rng() * VARIANTS)].push({ p: [x, 0, z], ry: yaw, s: [w, h, d], c: tint });
              const [fx, fz] = sidePoint(e, t + w / 2, sg, SIDE - 0.75);
              if (rng() < 0.6) awnings.push({ p: [fx, 3.0, fz], ry: yaw, rx: 0.32, s: [w * 0.94, 0.12, 1.7], c: pick(AWNING_COLORS) });
              const [bx, bz] = sidePoint(e, t + w / 2, sg, SIDE + d * 0.72);
              if (rng() < 0.5) huts.push({ p: [bx, h, bz], ry: yaw, s: [w * 0.7, 2.3, d * 0.36], c: tint });
              const [tx, tz] = sidePoint(e, t + w / 2 + R(-0.8, 0.8), sg, SIDE + d * 0.3);
              if (rng() < 0.55) tanks.push({ p: [tx, h + 0.95, tz], ry: yaw + Math.PI / 2, s: R(0.85, 1.1) });
            }
            t += w + (rng() < 0.07 ? R(2.5, 4) : 0);
          }
        }
      }

      // Hàng cây, cột điện, đèn đường.
      if (e.bridge || cell === 'river' || cell === 'none') continue;
      const lake = cell === 'ho_tay' || cell === 'ho_guom';
      for (let t = 11 + R(0, 6); t < e.len - 10; t += lake ? R(9, 13) : R(14, 22)) {
        const [x, z] = sidePoint(e, t, sg, ROAD_HALF + 1.3);
        if (!nearSite(x, z, 9)) tree(x, z);
      }
      if (k === 1) {
        let prev: [number, number] | null = null;
        for (let t = 14; t < e.len - 8; t += 33) {
          const [x, z] = sidePoint(e, t, sg, ROAD_HALF + 0.75);
          poles.push({ p: [x, 0, z], ry: e.horiz ? 0 : Math.PI / 2 });
          if (prev) {
            for (let s = 0; s < 5; s++) {
              const y0 = 6.1 + s * 0.3;
              const sag = R(0.35, 1.0);
              const side = (s - 2) * 0.22;
              for (let q = 0; q < 6; q++) {
                const u0 = q / 6;
                const u1 = (q + 1) / 6;
                const dy0 = -sag * 4 * u0 * (1 - u0);
                const dy1 = -sag * 4 * u1 * (1 - u1);
                const ox = e.horiz ? 0 : side;
                const oz = e.horiz ? side : 0;
                wires.push(
                  prev[0] + (x - prev[0]) * u0 + ox,
                  y0 + dy0,
                  prev[1] + (z - prev[1]) * u0 + oz,
                  prev[0] + (x - prev[0]) * u1 + ox,
                  y0 + dy1,
                  prev[1] + (z - prev[1]) * u1 + oz,
                );
              }
            }
          }
          prev = [x, z];
        }
      } else {
        for (let t = 22; t < e.len - 12; t += 40) {
          const [x, z] = sidePoint(e, t, sg, ROAD_HALF + 0.75);
          // Tay đèn vươn ra phía đường: hướng (-sg) theo trục vuông góc với đường.
          const ry = e.horiz ? (sg > 0 ? Math.PI / 2 : -Math.PI / 2) : sg > 0 ? Math.PI : 0;
          lamps.push({ p: [x, 0, z], ry });
          const [lx, lz] = sidePoint(e, t, sg, ROAD_HALF - 1.0);
          bulbs.push({ p: [lx, 6.15, lz] });
          glows.push({ p: [lx, 0.07, lz], rx: -Math.PI / 2, s: 7.5 });
        }
      }
    }
  }

  // Ngã tư.
  for (const n of ADJ.keys()) {
    const [x, z] = nodePos(n);
    crossings.push({ p: [x, 0.05, z], rx: -Math.PI / 2, s: ROAD_HALF * 2 + 0.3 });
  }

  // Sân trong, công viên.
  for (let i = 0; i < XS.length - 1; i++) {
    for (let j = 0; j < ZS.length - 1; j++) {
      const cell = cellAt(i, j);
      const cx = (XS[i] + XS[i + 1]) / 2;
      const cz = (ZS[j] + ZS[j + 1]) / 2;
      const w = XS[i + 1] - XS[i];
      const d = ZS[j + 1] - ZS[j];
      if (cell === 'block') {
        const iw = w - 2 * (SIDE + DEPTH + 1);
        const id = d - 2 * (SIDE + DEPTH + 1);
        patches.push({ p: [cx, 0.02, cz], rx: -Math.PI / 2, s: [iw, id, 1], c: '#a9cf8f' });
        for (let q = 0; q < 9; q++) tree(cx + R(-iw / 2 + 2, iw / 2 - 2), cz + R(-id / 2 + 2, id / 2 - 2), R(0.7, 1.1));
      } else if (cell === 'park' || cell === 'flag') {
        const iw = w - 2 * SIDE;
        const id = d - 2 * SIDE;
        patches.push({ p: [cx, 0.02, cz], rx: -Math.PI / 2, s: [iw, id, 1], c: '#8fd07c' });
        patches.push({ p: [cx, 0.03, cz], rx: -Math.PI / 2, s: [iw, 5, 1], c: '#e7dcc3' });
        patches.push({ p: [cx, 0.03, cz], rx: -Math.PI / 2, s: [5, id, 1], c: '#e7dcc3' });
        for (let q = 0; q < 34; q++) {
          const x = cx + R(-iw / 2 + 3, iw / 2 - 3);
          const z = cz + R(-id / 2 + 3, id / 2 - 3);
          if (Math.abs(x - cx) > 6 && Math.abs(z - cz) > 6 && (cell === 'park' || Math.hypot(x - cx, z - cz) > 26)) tree(x, z, R(0.9, 1.5));
        }
        if (cell === 'park') {
          kenney.push({ file: 'city/pavement-fountain', p: [cx, 0.03, cz], s: 13, ry: 0 });
          for (let q = 0; q < 4; q++) {
            kenney.push({
              file: q % 2 ? 'city/grass-trees' : 'city/grass-trees-tall',
              p: [cx + (q < 2 ? -1 : 1) * iw * 0.3, 0.03, cz + (q % 2 ? -1 : 1) * id * 0.3],
              s: 15,
              ry: q * 1.57,
            });
          }
        }
      } else if (cell === 'cbd') {
        patches.push({ p: [cx, 0.02, cz], rx: -Math.PI / 2, s: [w - 2 * (SIDE + 26), d - 2 * (SIDE + 26), 1], c: '#cfd6de' });
      }
    }
  }

  // Bên kia sông: nhà thấp lấy từ bộ model Kenney.
  const SMALL = ['city/building-small-a', 'city/building-small-b', 'city/building-small-c', 'city/building-small-d'];
  for (const e of EDGES) {
    for (const k of [0, 1] as const) {
      if (e.cells[k] !== 'suburb') continue;
      const sg = k === 0 ? -1 : 1;
      const inset = e.horiz ? SIDE + 2 : SIDE + 16;
      for (let t = inset + 6; t < e.len - inset - 4; t += 15.5) {
        const [x, z] = sidePoint(e, t, sg, SIDE + 7);
        kenney.push({ file: pick(SMALL), p: [x, 0, z], s: R(11.5, 13), ry: faceYaw(e, sg) });
      }
    }
  }

  const clear = (list: Inst[], r: number) => list.filter(({ p }) => !LATER_SITES.some((s) => Math.hypot(s.x - p[0], s.z - p[2]) < r));
  houses.forEach((list, i) => (houses[i] = clear(list, 14)));
  towers.forEach((list, i) => (towers[i] = clear(list, 24)));
  for (const list of [awnings, huts, tanks]) list.splice(0, list.length, ...clear(list, 15));
  trees.splice(0, trees.length, ...clear(trees, 9));

  return { houses, towers, awnings, tanks, huts, trees, poles, lamps, bulbs, glows, patches, crossings, kenney, wires, VARIANTS };
}

function roadGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (const e of EDGES) {
    const dx = (e.bx - e.ax) / e.len;
    const dz = (e.bz - e.az) / e.len;
    const nx = -dz * ROAD_HALF;
    const nz = dx * ROAD_HALF;
    const y = e.bridge ? 0.16 : 0.04;
    const base = pos.length / 3;
    pos.push(e.ax - nx, y, e.az - nz, e.ax + nx, y, e.az + nz, e.bx + nx, y, e.bz + nz, e.bx - nx, y, e.bz - nz);
    uv.push(0, 0, 1, 0, 1, e.len / 12, 0, e.len / 12);
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

function roundedRect(w: number, d: number, r: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ShapeGeometry(s, 10);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Khung chữ nhật của hai hồ: [tâm x, tâm z, rộng, dài]. */
export const LAKES = {
  ho_tay: [(XS[2] + XS[5]) / 2, (ZS[0] + ZS[2]) / 2, XS[5] - XS[2] - 2 * SIDE, ZS[2] - ZS[0] - 2 * SIDE] as const,
  ho_guom: [(XS[9] + XS[10]) / 2, (ZS[3] + ZS[5]) / 2, XS[10] - XS[9] - 2 * SIDE, ZS[5] - ZS[3] - 2 * SIDE] as const,
};

const toonCache = new WeakMap<THREE.Material, THREE.Material>();
function toonify(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const old = m.material as THREE.MeshStandardMaterial;
    let t = toonCache.get(old);
    if (!t) {
      t = new THREE.MeshToonMaterial({ color: old.color, map: old.map, gradientMap });
      toonCache.set(old, t);
    }
    m.material = t;
    m.castShadow = true;
    m.receiveShadow = true;
  });
}

const modelUrl = (file: string) => `${import.meta.env.BASE_URL}models/${file}.glb`;

/** Model CC0 của Kenney, đã đổi sang vật liệu toon. */
export function Kenney({ file, p, s = 1, ry = 0 }: { file: string; p: V3; s?: number; ry?: number }) {
  const { scene } = useGLTF(modelUrl(file));
  const obj = useMemo(() => {
    const c = scene.clone(true);
    toonify(c);
    return c;
  }, [scene]);
  return <primitive object={obj} position={p} scale={s} rotation={[0, ry, 0]} />;
}

const PIN = {
  home: { color: '#ff6b6b', label: '🏠 Phòng trọ' },
  office: { color: '#2ec4b6', label: '🏢 Văn phòng' },
  cafe: { color: '#b08968', label: '☕ Quán cà phê' },
  gym: { color: '#f94f8a', label: '🏋️ Phòng gym' },
  court: { color: '#2a9d8f', label: '🏸 Sân cầu lông' },
  beer: { color: '#ffb703', label: '🍺 Quán bia' },
};

function SiteBuilding({ site, mats }: { site: Site; mats: { home: THREE.Material[]; office: THREE.Material[] } }) {
  const pin = useRef<THREE.Group>(null);
  const overview = useApp((s) => s.overview);
  useFrame((state) => {
    pin.current!.position.y = top + 7 + Math.sin(state.clock.elapsedTime * 2) * 1.2;
    pin.current!.rotation.y = state.clock.elapsedTime;
  });
  const top = site.kind === 'office' ? 86 : site.kind === 'home' ? 17 : 9;
  const info = PIN[site.kind];
  return (
    <group position={[site.x, 0, site.z]}>
      <group rotation={[0, site.ry, 0]}>
        {site.kind === 'home' && (
          <>
            <mesh geometry={UNIT_BOX} material={mats.home} scale={[7, 17, 13]} castShadow receiveShadow />
            <Box a={[4.5, 2.4, 4]} p={[0, 18.2, -3]} c="#bfe3d0" />
            <Cyl a={[0.8, 0.8, 1.7]} p={[1.6, 18.3, 2]} r={[0, 0, Math.PI / 2]} c="#cfd5de" />
            <Box a={[6.6, 0.14, 1.8]} p={[0, 3.1, 7.2]} r={[0.3, 0, 0]} c="#2a9d8f" />
          </>
        )}
        {site.kind === 'office' && (
          <>
            <mesh geometry={UNIT_BOX} material={mats.office} scale={[24, 78, 24]} castShadow receiveShadow />
            <Box a={[26, 3, 26]} p={[0, 1.5, 0]} c="#e9eef5" />
            <Box a={[18, 6, 18]} p={[0, 81, 0]} c="#e9eef5" />
            <Box a={[14, 4, 0.4]} p={[0, 81, 9.3]} c="#2ec4b6" e="#2ec4b6" ei={1.2} />
            <Cyl a={[0.25, 0.25, 12]} p={[5, 90, -5]} c="#9aa1ab" />
            <Ball a={0.6} p={[5, 96, -5]} c="#ff4d4d" e="#ff2a2a" ei={2} />
          </>
        )}
        {site.kind === 'gym' && (
          <>
            <Box a={[12, 8, 11]} p={[0, 4, 0]} c="#3d3654" />
            <Box a={[12.6, 0.5, 11.6]} p={[0, 8.2, 0]} c="#f94f8a" />
            <Box a={[10, 3.6, 0.2]} p={[0, 2.3, 5.52]} c="#9bd4ff" e="#9bd4ff" ei={0.4} />
            {/* Biển hiệu hình quả tạ */}
            <Box a={[4, 0.4, 0.3]} p={[0, 6.2, 5.7]} c="#ffd166" e="#ffd166" ei={0.8} />
            {[-2.3, -1.7, 1.7, 2.3].map((x) => (
              <Box key={x} a={[0.45, Math.abs(x) > 2 ? 1.2 : 1.8, 0.4]} p={[x, 6.2, 5.7]} c="#ffd166" e="#ffd166" ei={0.8} />
            ))}
          </>
        )}
        {site.kind === 'court' && (
          <>
            <Box a={[14, 6.5, 12]} p={[0, 3.25, 0]} c="#e8f1ee" />
            <Cyl a={[7, 7, 12.2]} p={[0, 6.4, 0]} r={[Math.PI / 2, 0, 0]} s={[1, 1, 0.5]} c="#2a9d8f" seg={24} />
            <Box a={[4.2, 3.4, 0.2]} p={[0, 1.7, 6.05]} c="#12355b" />
            <Box a={[9, 1.3, 0.25]} p={[0, 5, 6.1]} c="#12355b" e="#48bfe3" ei={0.35} />
            {[-5, 5].map((x) => (
              <Box key={x} a={[2.4, 1.4, 0.15]} p={[x, 3.4, 6.05]} c="#9bd4ff" e="#9bd4ff" ei={0.4} />
            ))}
          </>
        )}
        {site.kind === 'beer' && (
          <>
            <Box a={[10, 7, 10]} p={[0, 3.5, -0.5]} c="#f7d0b9" />
            <Box a={[10.6, 0.4, 10.6]} p={[0, 7.2, -0.5]} c="#0b5d3b" />
            <Box a={[8.6, 3, 0.2]} p={[0, 1.7, 4.55]} c="#3b2f2f" e="#ffb347" ei={0.5} />
            <Box a={[10, 0.16, 3]} p={[0, 3.9, 5.9]} r={[0.3, 0, 0]} c="#2a9d8f" />
            <Box a={[7, 1.5, 0.3]} p={[0, 5.6, 4.7]} c="#0b5d3b" e="#ffd60a" ei={0.3} />
            {[-3, 0, 3].map((x) => (
              <group key={x} position={[x, 0, 7.2]}>
                <Cyl a={[0.75, 0.75, 0.1]} p={[0, 0.8, 0]} c="#e63946" />
                <Cyl a={[0.1, 0.1, 0.8]} p={[0, 0.4, 0]} c="#b5232f" />
              </group>
            ))}
          </>
        )}
        {site.kind === 'cafe' && (
          <>
            <Box a={[12, 8, 11]} p={[0, 4, 0]} c="#fff1d6" />
            <Box a={[12.6, 0.5, 11.6]} p={[0, 8.2, 0]} c="#8d6e63" />
            <Box a={[10, 3.4, 0.2]} p={[0, 2.2, 5.52]} c="#3b2f2f" />
            <Box a={[11, 0.16, 3.2]} p={[0, 4.3, 6.8]} r={[0.32, 0, 0]} c="#e76f51" />
            <Box a={[7, 1.6, 0.3]} p={[0, 6.6, 5.6]} c="#3b2f2f" e="#ffb347" ei={0.5} />
            {[-3.5, 0, 3.5].map((x) => (
              <group key={x} position={[x, 0, 9.5]}>
                <Cyl a={[0.08, 0.08, 2.6]} p={[0, 1.3, 0]} c="#8d6e63" />
                <Cone a={[1.6, 0.9]} p={[0, 2.9, 0]} c={x === 0 ? '#ffd166' : '#2a9d8f'} seg={8} />
                <Cyl a={[0.7, 0.7, 0.1]} p={[0, 0.9, 0]} c="#f3e9dc" />
              </group>
            ))}
          </>
        )}
      </group>
      <group ref={pin} position={[0, top + 7, 0]}>
        <Ball a={2.6} c={info.color} e={info.color} ei={0.5} cast={false} />
        <Cone a={[1.9, 4.2]} p={[0, -3.4, 0]} r={[Math.PI, 0, 0]} c={info.color} cast={false} />
        <Ball a={1.0} p={[0, 0, 0]} s={[1, 1, 2.7]} c="#ffffff" cast={false} />
      </group>
      {overview && (
        <Html portal={htmlPortal} position={[0, top + 22, 0]} center zIndexRange={[20, 0]}>
          <div className="map-label map-label-place" style={{ borderColor: info.color }}>
            {info.label}
          </div>
        </Html>
      )}
    </group>
  );
}

export function City({ visible }: { visible: boolean }) {
  const built = useMemo(() => {
    const data = buildCity();
    const emissive: THREE.MeshToonMaterial[] = [];
    const track = (mats: THREE.Material[]) => {
      for (const m of mats) {
        const t = m as THREE.MeshToonMaterial;
        if (t.emissiveMap && !emissive.includes(t)) emissive.push(t);
      }
      return mats;
    };

    const group = new THREE.Group();
    data.houses.forEach((items, v) => {
      const floors = 3 + Math.floor(v / data.VARIANTS);
      group.add(makeInstanced(UNIT_BOX, track(boxMats(makeFacade(floors, 100 + v))), items));
    });
    ['#7fb2d9', '#8fc9c4', '#9aa8e0'].forEach((base, v) => {
      group.add(makeInstanced(UNIT_BOX, track(boxMats(makeGlass(500 + v, base), true)), data.towers[v]));
    });
    group.add(makeInstanced(G.box(1, 1, 1), toonMat('#ffffff'), data.awnings, { recv: false }));
    group.add(makeInstanced(UNIT_BOX, toonMat('#f6f1e7'), data.huts));
    group.add(
      makeInstanced(
        bake([
          { g: G.cyl(0.62, 0.62, 1.7, 12), c: '#d7dde6', r: [0, 0, Math.PI / 2] },
          { g: G.box(1.5, 0.5, 0.9), c: '#8d949e', p: [0, -0.7, 0] },
        ]),
        vcMat,
        data.tanks,
      ),
    );

    // Cây: thân và tán dùng chung vị trí.
    const { trunk, crown } = treeGeos();
    group.add(makeInstanced(trunk, toonMat('#8a623f'), data.trees.map(({ c: _c, ...rest }) => rest)));
    const crowns = makeInstanced(crown, vcMat, data.trees);
    group.add(crowns);

    group.add(
      makeInstanced(
        bake([
          { g: G.cyl(0.14, 0.2, 8, 7), c: '#70757f', p: [0, 4, 0] },
          { g: G.box(2.2, 0.14, 0.14), c: '#5d6470', p: [0, 7.3, 0] },
          { g: G.box(2.0, 0.12, 0.12), c: '#5d6470', p: [0, 6.5, 0] },
          { g: G.box(0.7, 0.9, 0.6), c: '#8d949e', p: [0.5, 5.5, 0] },
        ]),
        vcMat,
        data.poles,
      ),
    );
    group.add(
      makeInstanced(
        bake([
          { g: G.cyl(0.1, 0.14, 6.4, 7), c: '#4f5663', p: [0, 3.2, 0] },
          { g: G.box(1.9, 0.1, 0.12), c: '#4f5663', p: [0.9, 6.35, 0] },
        ]),
        vcMat,
        data.lamps,
      ),
    );
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#cfd3da', toneMapped: false });
    group.add(makeInstanced(G.ball(0.3, 8, 6), bulbMat, data.bulbs, { cast: false, recv: false }));
    const glowTex = canvasTex(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,225,160,1)');
      g.addColorStop(1, 'rgba(255,225,160,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    group.add(makeInstanced(G.plane(2, 2), glowMat, data.glows, { cast: false, recv: false }));

    group.add(makeInstanced(G.plane(1, 1), toonMat('#ffffff'), data.patches, { cast: false }));
    group.add(makeInstanced(G.plane(1, 1), toonMat('#4b4e59'), data.crossings, { cast: false }));

    const roadTex = canvasTex(64, 128, (ctx, w, h) => {
      ctx.fillStyle = '#4b4e59';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e8e8e8';
      ctx.fillRect(3, 0, 2, h);
      ctx.fillRect(w - 5, 0, 2, h);
      ctx.fillStyle = '#ffd866';
      ctx.fillRect(w / 2 - 1, 0, 2, h * 0.55);
    });
    roadTex.wrapT = THREE.RepeatWrapping;
    const roads = new THREE.Mesh(roadGeometry(), toonMat('#ffffff', { map: roadTex }));
    roads.receiveShadow = true;
    group.add(roads);

    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(data.wires, 3));
    const wireMesh = new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: '#23242c' }));
    wireMesh.frustumCulled = false;
    group.add(wireMesh);

    const homeMats = track(boxMats(makeFacade(5, 77)));
    (homeMats[0] as THREE.MeshToonMaterial).color.set('#bfe3d0');
    (homeMats[5] as THREE.MeshToonMaterial).color.set('#bfe3d0');
    (homeMats[4] as THREE.MeshToonMaterial).color.set('#d8f3e6');
    const officeMats = track(boxMats(makeGlass(901, '#6fa8dc'), true));

    return { group, emissive, bulbMat, glowMat, kenney: data.kenney, trees: data.trees, crowns, homeMats, officeMats };
  }, []);

  const off = useMemo(() => new THREE.Color('#cfd3da'), []);
  const on = useMemo(() => new THREE.Color('#ffe9a8'), []);
  const bloomMonth = useRef(0);
  const tint = useMemo(() => new THREE.Color(), []);
  useFrame(() => {
    if (!visible) return;
    // Sang tháng mới thì nhuộm lại tán cây theo mùa hoa của tháng đó.
    const month = hanoi(simNow()).month;
    if (month !== bloomMonth.current) {
      bloomMonth.current = month;
      built.trees.forEach((tree, i) => built.crowns.setColorAt(i, tint.set(crownColor(i, month, tree.c ?? '#5fb85a'))));
      if (built.crowns.instanceColor) built.crowns.instanceColor.needsUpdate = true;
    }
    const n = env.night;
    for (const m of built.emissive) m.emissiveIntensity = n * 0.95;
    built.bulbMat.color.copy(off).lerp(on, n);
    built.glowMat.opacity = n * 0.4;
  });

  const [htx, htz, htw, htd] = LAKES.ho_tay;
  const [hgx, hgz, hgw, hgd] = LAKES.ho_guom;
  const lakeGeo = useMemo(
    () => ({
      tayShore: roundedRect(htw, htd, 50),
      tay: roundedRect(htw - 14, htd - 14, 46),
      guomShore: roundedRect(hgw, hgd, 34),
      guom: roundedRect(hgw - 14, hgd - 14, 30),
    }),
    [htw, htd, hgw, hgd],
  );

  return (
    <group visible={visible}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[100, 0, 0]} receiveShadow material={toonMat('#d9d1c2')}>
        <planeGeometry args={[2600, 1900]} />
      </mesh>
      <primitive object={built.group} />

      {/* Hồ Tây và Hồ Gươm */}
      <mesh geometry={lakeGeo.tayShore} position={[htx, 0.03, htz]} material={toonMat('#b9dc9a')} receiveShadow />
      <mesh geometry={lakeGeo.tay} position={[htx, 0.06, htz]} material={toonMat('#5db7de', { e: '#2a6f97', ei: 0.25 })} />
      <mesh geometry={lakeGeo.guomShore} position={[hgx, 0.03, hgz]} material={toonMat('#b9dc9a')} receiveShadow />
      <mesh geometry={lakeGeo.guom} position={[hgx, 0.06, hgz]} material={toonMat('#58b89a', { e: '#1f6f5c', ei: 0.25 })} />

      {/* Sông Hồng đỏ phù sa và bãi giữa */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[725, 0.03, 0]} material={toonMat('#e6d3a8')} receiveShadow>
        <planeGeometry args={[136, 1900]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[725, 0.05, 0]} material={toonMat('#c58f63', { e: '#7a4a2b', ei: 0.2 })}>
        <planeGeometry args={[112, 1900]} />
      </mesh>
      <mesh geometry={useMemo(() => roundedRect(34, 210, 16), [])} position={[722, 0.08, 120]} material={toonMat('#9ccc7a')} />

      <Landmarks />
      <SeasonalCity visible={visible} trees={built.trees} />
      {SITES.map((s) => (
        <SiteBuilding key={s.kind} site={s} mats={{ home: built.homeMats, office: built.officeMats }} />
      ))}
      <Suspense fallback={null}>
        {built.kenney.map((k, i) => (
          <Kenney key={i} {...k} />
        ))}
      </Suspense>
    </group>
  );
}
