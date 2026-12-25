import type { BufferGeometry } from 'three';
import { G, bake } from '../toon/toon';

/** Hình các loại xe, mỗi loại gồm phần nhuộm màu theo từng chiếc và phần giữ nguyên màu. Đầu xe hướng +z. */
type Pair = [tinted: BufferGeometry, fixed: BufferGeometry];

export const TINTS = ['#e63946', '#118ab2', '#ffd166', '#f8f9fa', '#2b2d42', '#06d6a0', '#ff8fab', '#f77f00', '#9b5de5', '#adb5bd'];

const wheel = (x: number, z: number, r: number, w: number) => ({ g: G.cyl(r, r, w, 10), c: '#23242c', p: [x, r, z] as [number, number, number], r: [0, 0, Math.PI / 2] as [number, number, number] });

/** Xe máy có người ngồi. */
export const scooterGeos = (): Pair => [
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
];

/** Ô tô con. */
export const carGeos = (): Pair => [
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
];

/** Xe buýt, xe khách. */
export const busGeos = (): Pair => [
  bake([
    { g: G.rbox(2.4, 2.5, 9, 0.25), c: '#ffffff', p: [0, 1.75, 0] },
  ]),
  bake([
    wheel(1.15, 3.0, 0.5, 0.3),
    wheel(-1.15, 3.0, 0.5, 0.3),
    wheel(1.15, -2.8, 0.5, 0.3),
    wheel(-1.15, -2.8, 0.5, 0.3),
    { g: G.box(2.44, 0.9, 7.6), c: '#2b3a4a', p: [0, 2.2, -0.3] },
    { g: G.box(2.1, 1.1, 0.06), c: '#2b3a4a', p: [0, 2.1, 4.5] },
    { g: G.box(2.44, 0.3, 9.02), c: '#e63946', p: [0, 0.95, 0] },
  ]),
];
