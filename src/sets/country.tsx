import * as THREE from 'three';
import { hash2 } from '../core/rng';
import { G, bake, canvasTex, makeInstanced, vcMat, type BakePart, type Inst, type V3 } from '../toon/toon';

/** Hình khối của miền quê (núi đá vôi, ruộng lúa, cau, trâu…), dùng chung cho quốc lộ và nhà ở quê. */

const GRASS = new THREE.Color('#6fa35a');
const GRASS_DARK = new THREE.Color('#4f8550');
const ROCK = new THREE.Color('#a9ada6');
const ROCK_DARK = new THREE.Color('#878d88');

/** Một ngọn núi đá vôi: chân rộng 2, cao khoảng 2.4, gốc ở mặt đất. Chỗ dốc lộ đá xám, chỗ thoải phủ cây. */
export function karstGeo(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 4);
  g.deleteAttribute('uv');
  const pos = g.attributes.position as THREE.BufferAttribute;
  const a = hash2(seed, 1) * 6.28;
  const b = hash2(seed, 2) * 6.28;
  const c = hash2(seed, 3) * 6.28;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bump = 0.16 * Math.sin(x * 4.1 + a) + 0.13 * Math.sin(z * 5.3 + b) + 0.1 * Math.sin((x + z) * 7.7 + y * 5 + c);
    // Sườn dốc đứng: bóp ngang rất ít cho tới gần đỉnh.
    const wide = 1 + bump * 0.7;
    const up = y > 0 ? y ** 0.72 * (2.25 + bump * 1.5) : y * 0.2;
    pos.setXYZ(i, x * wide * (1.05 - 0.16 * Math.max(0, y)), up, z * wide);
  }
  g.computeVertexNormals();
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const tone = new THREE.Color();
  for (let f = 0; f < pos.count; f += 3) {
    const steep = nor.getY(f);
    const h = hash2(f, seed);
    if (steep > 0.42 || h < 0.3) tone.copy(GRASS).lerp(GRASS_DARK, h);
    else tone.copy(ROCK).lerp(ROCK_DARK, h);
    for (let k = 0; k < 3; k++) tone.toArray(col, (f + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Ruộng lúa chia ô bằng bờ ruộng. Một ô texture ứng với `tile` đơn vị. */
export function fieldTex(): THREE.CanvasTexture {
  const tex = canvasTex(256, 256, (ctx, w, h) => {
    const plots = ['#9ccf6a', '#a9d673', '#8fc562', '#b7dc7c'];
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = plots[i * 2 + j];
        ctx.fillRect((i * w) / 2, (j * h) / 2, w / 2, h / 2);
      }
    }
    // Khóm lúa cấy thẳng hàng.
    for (let y = 6; y < h; y += 11) {
      for (let x = 6; x < w; x += 9) {
        ctx.fillStyle = (x + y) % 2 ? '#79b352' : '#86bd5b';
        ctx.fillRect(x, y, 3, 5);
      }
    }
    ctx.fillStyle = '#c9b27c';
    ctx.fillRect(0, 0, w, 5);
    ctx.fillRect(0, h / 2, w, 4);
    ctx.fillRect(0, 0, 5, h);
    ctx.fillRect(w / 2, 0, 4, h);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Cây cau cao khoảng 7: thân mảnh có khoang, tán xoè trên ngọn. */
export function arecaGeo(): THREE.BufferGeometry {
  const parts: BakePart[] = [{ g: G.cyl(0.1, 0.15, 6.2, 7), c: '#b9b09a', p: [0, 3.1, 0] }];
  for (let i = 1; i < 8; i++) parts.push({ g: G.cyl(0.135, 0.135, 0.05, 7), c: '#8f8873', p: [0, i * 0.75, 0] });
  parts.push({ g: G.cyl(0.13, 0.12, 0.7, 7), c: '#7fb35a', p: [0, 6.4, 0] });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const drop = i % 2 ? 0.75 : 0.35;
    const mid: V3 = [Math.cos(a) * 0.75, 6.95 - drop * 0.25, Math.sin(a) * 0.75];
    parts.push({ g: G.ball(1, 7, 5), c: i % 2 ? '#4c9a52' : '#5fb060', p: mid, r: [0, -a, -drop], s: [0.95, 0.07, 0.2] });
  }
  parts.push({ g: G.ball(0.2, 7, 5), c: '#e08a3c', p: [0.16, 6.05, 0.1], s: [1, 1.3, 1] });
  return bake(parts);
}

/** Con trâu đứng gặm cỏ, đầu hướng +z. */
export const buffaloGeo = (): THREE.BufferGeometry =>
  bake([
    { g: G.cap(0.42, 0.9), c: '#5a5560', p: [0, 0.95, 0], r: [Math.PI / 2, 0, 0] },
    { g: G.ball(0.3, 10, 8), c: '#625c68', p: [0, 0.8, 1.0], s: [0.8, 0.9, 1.25] },
    { g: G.torus(0.34, 0.05, Math.PI, 6, 10), c: '#d9d2c3', p: [0, 0.98, 0.95], r: [-0.5, 0, 0] },
    ...([
      [0.24, 0.5],
      [-0.24, 0.5],
      [0.24, -0.5],
      [-0.24, -0.5],
    ] as const).map(([x, z]) => ({ g: G.cyl(0.09, 0.08, 0.62, 6), c: '#4a4650', p: [x, 0.31, z] as V3 })),
  ]);

/** Người đội nón lá khom lưng ngoài ruộng. */
export const farmerGeo = (): THREE.BufferGeometry =>
  bake([
    { g: G.cap(0.16, 0.34), c: '#6b5a8e', p: [0, 0.72, 0.14], r: [0.95, 0, 0] },
    { g: G.box(0.26, 0.5, 0.18), c: '#33384a', p: [0, 0.26, -0.08] },
    { g: G.ball(0.13, 8, 6), c: '#e9b78f', p: [0, 0.86, 0.46] },
    { g: G.cone(0.34, 0.2, 12), c: '#efe0b0', p: [0, 0.99, 0.48], r: [0.35, 0, 0] },
    { g: G.cyl(0.045, 0.045, 0.45, 6), c: '#6b5a8e', p: [0.16, 0.52, 0.42] },
    { g: G.cyl(0.045, 0.045, 0.45, 6), c: '#6b5a8e', p: [-0.16, 0.52, 0.42] },
  ]);

/** Đống rơm. */
export const hayGeo = (): THREE.BufferGeometry =>
  bake([
    { g: G.cyl(0.9, 1.15, 1.5, 10), c: '#e3c26f', p: [0, 0.75, 0] },
    { g: G.cone(1.05, 1.1, 10), c: '#d8b45c', p: [0, 2.0, 0] },
    { g: G.cyl(0.05, 0.05, 0.8, 5), c: '#8a623f', p: [0, 2.7, 0] },
  ]);

/** Đàn cò trắng đậu trên bờ ruộng. */
export const egretsGeo = (): THREE.BufferGeometry =>
  bake(
    [
      [0, 0],
      [0.9, 0.4],
      [-0.7, 0.7],
      [0.3, -0.8],
    ].flatMap(([x, z]) => [
      { g: G.ball(0.15, 7, 5), c: '#ffffff', p: [x, 0.42, z] as V3, s: [0.8, 0.8, 1.4] as V3 },
      { g: G.cyl(0.03, 0.04, 0.32, 5), c: '#ffffff', p: [x, 0.62, z + 0.18] as V3, r: [0.25, 0, 0] as V3 },
      { g: G.ball(0.055, 6, 5), c: '#ffffff', p: [x, 0.79, z + 0.23] as V3 },
      { g: G.cyl(0.012, 0.012, 0.32, 4), c: '#3a3a3a', p: [x, 0.16, z] as V3 },
    ]),
  );

/** Dãy núi đứng yên ở xa cho cảnh nhà quê. */
export function farKarsts(items: Inst[]): THREE.Group {
  const group = new THREE.Group();
  [0, 1, 2].forEach((v) => {
    const mine = items.filter((_, i) => i % 3 === v);
    if (mine.length) group.add(makeInstanced(karstGeo(40 + v), vcMat, mine, { cast: false, recv: false }));
  });
  return group;
}
