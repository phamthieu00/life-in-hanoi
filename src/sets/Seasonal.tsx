import { Outlines } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import * as THREE from 'three';
import { simNow } from '../core/clock';
import { env } from '../core/env';
import { mulberry32 } from '../core/rng';
import { activeSeason, fireworksAt, flagText, type Firework, type Season } from '../core/season';
import { Ball, Box, Cone, Cyl, G, INK, RBox, Torus, bake, newToon, vcMat, type BakePart, type V3 } from '../toon/toon';
import { O, Poster } from './common';

/**
 * Đồ trang trí theo mùa (Noel, Tết, Trung Thu, cờ hoa ngày lễ) cho các cảnh trong nhà và quán phở.
 * Mùa lấy từ ngày mô phỏng nên du hành thời gian tới đâu thì trang trí theo tới đó.
 */

/** Mùa lễ hội hiện tại theo giờ mô phỏng; chỉ vẽ lại khi mùa đổi. */
export function useSeason(): Season | null {
  const [season, setSeason] = useState<Season | null>(() => activeSeason(simNow()));
  const shown = useRef(season);
  useFrame(() => {
    const now = activeSeason(simNow());
    if (now !== shown.current) {
      shown.current = now;
      setSeason(now);
    }
  });
  return season;
}

/** Chữ trên băng rôn cờ hoa, đổi theo dịp. */
export function useFlagText(): string {
  const [text, setText] = useState(() => flagText(simNow()));
  useFrame(() => setText(flagText(simNow())));
  return text;
}

/** Dịp đang bắn pháo hoa theo giờ mô phỏng, null nếu không bắn. */
export function useFireworks(): Firework | null {
  const [on, setOn] = useState(() => fireworksAt(simNow()));
  const shown = useRef(on);
  useFrame(() => {
    const now = fireworksAt(simNow());
    // Mỗi lần hỏi có thể là một đối tượng mới: so theo dịp để khỏi vẽ lại liên tục.
    if (now?.key !== shown.current?.key) {
      shown.current = now;
      setOn(now);
    }
  });
  return on;
}

// ───────────────────────────── Vật liệu phát sáng dùng chung ─────────────────────────────

const BULB_COLORS = ['#ff5964', '#ffd23f', '#5ce08a', '#58b8ff'];
const bulbMats = BULB_COLORS.map((c) => newToon(c, { e: c, ei: 0.5 }));
const starMat = newToon('#ffd23f', { e: '#ffb703', ei: 0.5 });
const lanternMat = newToon('#e5262d', { e: '#ff2a1f', ei: 0.25 });
/** Giấy bóng kính của đèn ông sao. */
const PAPER = { red: ['#ff3b3b', '#ff2a1f'], yellow: ['#ffd23f', '#ffb703'], green: ['#4ddb7a', '#22c55e'], pink: ['#ff7ab8', '#ff4fa0'] } as const;
export type PaperColor = keyof typeof PAPER;
const paperMats = Object.fromEntries(Object.entries(PAPER).map(([k, [c, e]]) => [k, newToon(c, { e, ei: 0.3 })])) as Record<PaperColor, THREE.MeshToonMaterial>;

/** Đặt một lần trong cảnh để đèn nháy chạy; đêm xuống thì sáng hơn. */
export function SeasonGlow() {
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const n = env.night;
    bulbMats.forEach((m, i) => {
      // Bốn màu thay nhau sáng, lúc nào cũng có ba màu đang bật.
      const on = Math.sin(t * 2.6 + i * (Math.PI / 2)) > -0.55;
      m.emissiveIntensity = on ? 0.5 + n * 0.6 : 0.04;
    });
    starMat.emissiveIntensity = 0.45 + n * 0.5 + Math.sin(t * 3.3) * 0.08;
    lanternMat.emissiveIntensity = 0.22 + n * 0.6 + Math.sin(t * 1.7) * 0.04;
    // Nến trong đèn ông sao lập loè nhẹ.
    for (const m of Object.values(paperMats)) m.emissiveIntensity = 0.2 + n * 0.65 + Math.sin(t * 5.1) * Math.sin(t * 2.3) * 0.06;
  });
  return null;
}

// ───────────────────────────── Tiện ích dựng hình ─────────────────────────────

const geoCache = new Map<string, THREE.BufferGeometry>();
/** Hình đã gộp chỉ dựng một lần rồi dùng lại mỗi khi cảnh được dựng lại. */
function cachedGeo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

const UP = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

/** Một đoạn que tròn nối hai điểm (để gộp bằng `bake`). */
function stick(a: V3, b: V3, radius: number, c: string): BakePart {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _d.length() || 1e-4;
  _e.setFromQuaternion(_q.setFromUnitVectors(UP, _d.divideScalar(len)));
  return {
    g: G.cyl(1, 1, 1, 6),
    c,
    p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    r: [_e.x, _e.y, _e.z],
    s: [radius, len, radius],
  };
}

function Baked({ geo, mat = vcMat, cast = true }: { geo: THREE.BufferGeometry; mat?: THREE.Material; cast?: boolean }) {
  return <mesh geometry={geo} material={mat} castShadow={cast} receiveShadow dispose={null} />;
}

// ───────────────────────────── Noel ─────────────────────────────

const TIERS = [
  { r: 0.62, h: 0.72, y: 0.4, c: '#2f9e5b' },
  { r: 0.5, h: 0.66, y: 0.78, c: '#39ad68' },
  { r: 0.38, h: 0.58, y: 1.14, c: '#2f9e5b' },
  { r: 0.25, h: 0.46, y: 1.46, c: '#43bb74' },
];
type Tier = (typeof TIERS)[number];

/** Điểm trên mặt một tầng lá: `f` = 0 ở mép dưới, 1 ở ngọn. */
function tierPoint(tier: Tier, f: number, ang: number, out = 0): V3 {
  const rad = tier.r * (1 - f) + out;
  return [Math.cos(ang) * rad, tier.y + tier.h * f, Math.sin(ang) * rad];
}

const BAUBLES = ['#e63946', '#ffd166', '#4cc9f0', '#ffffff', '#ff8fab'];

const treeBaubles = () =>
  cachedGeo('tree-baubles', () => {
    const parts: BakePart[] = [];
    const counts = [7, 6, 5, 3];
    TIERS.forEach((tier, k) => {
      for (let i = 0; i < counts[k]; i++) {
        const ang = (i / counts[k]) * Math.PI * 2 + k * 0.7;
        const [x, y, z] = tierPoint(tier, 0.07, ang, 0.012);
        parts.push({ g: G.ball(k === 3 ? 0.045 : 0.055, 10, 8), c: BAUBLES[(i + k * 2) % BAUBLES.length], p: [x, y - 0.03, z] });
      }
    });
    return bake(parts);
  });

const treeLights = () =>
  BULB_COLORS.map((_, group) =>
    cachedGeo(`tree-lights-${group}`, () => {
      const parts: BakePart[] = [];
      const counts = [9, 8, 6, 4];
      let index = 0;
      TIERS.forEach((tier, k) => {
        for (let i = 0; i < counts[k]; i++, index++) {
          if (index % BULB_COLORS.length !== group) continue;
          const ang = ((i + 0.5) / counts[k]) * Math.PI * 2 + k * 0.7;
          parts.push({ g: G.ball(0.032, 8, 6), c: '#ffffff', p: tierPoint(tier, 0.42 + (i % 2) * 0.14, ang, 0.014) });
        }
      });
      return bake(parts);
    }),
  );

/** Ngôi sao năm cánh bán kính 1, dày 0.3, mặt hướng ±z. */
export const starGeo = () =>
  cachedGeo('star', () => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? 1 : 0.46;
      const ang = Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) shape.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      else shape.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 });
    g.translate(0, 0, -0.15);
    return g;
  });

/** Cây thông Noel có quả châu, đèn nháy và ngôi sao trên ngọn. Cao khoảng 2.2 khi `s` = 1. */
export function XmasTree({ p, s = 1, light = true }: { p: V3; s?: number; light?: boolean }) {
  const star = useRef<THREE.Mesh>(null);
  const glow = useRef<THREE.PointLight>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    star.current!.rotation.y = t * 0.9;
    if (glow.current) glow.current.intensity = env.night * (1.8 + Math.sin(t * 3.1) * 0.25);
  });
  const lights = treeLights();
  return (
    <group position={p} scale={s}>
      <Cyl a={[0.21, 0.17, 0.26]} p={[0, 0.13, 0]} c="#c1553f" o={O} />
      <Cyl a={[0.225, 0.225, 0.045]} p={[0, 0.27, 0]} c="#f1faee" />
      <Cyl a={[0.06, 0.07, 0.2]} p={[0, 0.37, 0]} c="#7a5a3c" />
      {TIERS.map((t, i) => (
        <Cone key={i} a={[t.r, t.h]} p={[0, t.y + t.h / 2, 0]} c={t.c} o={O} seg={16} />
      ))}
      <Baked geo={treeBaubles()} />
      {lights.map((g, i) => (
        <Baked key={i} geo={g} mat={bulbMats[i]} cast={false} />
      ))}
      <mesh ref={star} geometry={starGeo()} material={starMat} position={[0, 2.04, 0]} scale={0.14} dispose={null}>
        <Outlines thickness={0.12} color={INK} />
      </mesh>
      {light && <pointLight ref={glow} position={[0.35, 1.2, 0.55]} color="#ffcf8a" intensity={0} distance={4.5} decay={1.6} />}
    </group>
  );
}

/** Hộp quà thắt nơ. `a` = [rộng, cao, sâu]. */
export function Gift({ p, a, c, ribbon = '#ffd166', ry = 0 }: { p: V3; a: [number, number, number]; c: string; ribbon?: string; ry?: number }) {
  const [w, h, d] = a;
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <RBox a={[w, h, d, 0.025]} p={[0, h / 2, 0]} c={c} o={O} />
      <Box a={[w * 0.2, h + 0.012, d + 0.012]} p={[0, h / 2, 0]} c={ribbon} cast={false} />
      <Box a={[w + 0.012, h + 0.012, d * 0.2]} p={[0, h / 2, 0]} c={ribbon} cast={false} />
      <Ball a={0.05} p={[0.045, h + 0.03, 0]} s={[1.2, 0.7, 0.8]} c={ribbon} />
      <Ball a={0.05} p={[-0.045, h + 0.03, 0]} s={[1.2, 0.7, 0.8]} c={ribbon} />
    </group>
  );
}

/** Vòng nguyệt quế có nơ đỏ. Mặt hướng +z, `a` là bán kính vòng. */
export function Wreath({ p, r, a = 0.25 }: { p: V3; r?: V3; a?: number }) {
  const tube = Math.min(0.08, a * 0.3);
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <Torus a={[a, tube]} c="#2f9e5b" o={O} cast={false} />
      {Array.from({ length: 8 }, (_, i) => {
        const ang = (i / 8) * Math.PI * 2 + 0.39;
        const lit = i % 2 === 1;
        return (
          <Ball
            key={i}
            a={lit ? 0.028 : 0.033}
            p={[Math.cos(ang) * a, Math.sin(ang) * a, tube * 0.9]}
            mat={lit ? bulbMats[(i >> 1) % bulbMats.length] : undefined}
            c="#e63946"
            cast={false}
          />
        );
      })}
      <Ball a={0.06} p={[0.055, -a, tube + 0.01]} s={[1.25, 0.8, 0.5]} c="#e63946" o={0.012} cast={false} />
      <Ball a={0.06} p={[-0.055, -a, tube + 0.01]} s={[1.25, 0.8, 0.5]} c="#e63946" o={0.012} cast={false} />
      <Ball a={0.03} p={[0, -a, tube + 0.03]} c="#c1121f" cast={false} />
      <Box a={[0.04, 0.13, 0.015]} p={[0.04, -a - 0.09, tube]} r={[0, 0, 0.35]} c="#e63946" cast={false} />
      <Box a={[0.04, 0.13, 0.015]} p={[-0.04, -a - 0.09, tube]} r={[0, 0, -0.35]} c="#e63946" cast={false} />
    </group>
  );
}

interface LightStringProps {
  a: V3;
  b: V3;
  /** Số nhịp võng giữa hai đầu. */
  swags?: number;
  sag?: number;
  /** Số bóng trên mỗi nhịp. */
  n?: number;
  bulb?: number;
  cord?: string;
  cordR?: number;
}

/** Dây đèn nháy (hoặc dây lá kim nếu `cord` màu xanh và to) võng giữa hai điểm. */
export function LightString({ a, b, swags = 1, sag = 0.15, n = 8, bulb = 0.045, cord = '#2c2f3a', cordR = 0.01 }: LightStringProps) {
  const key = `ls|${a}|${b}|${swags}|${sag}|${n}|${bulb}|${cord}|${cordR}`;
  const pt = (u: number, drop = 0): V3 => {
    const sw = u * swags;
    const f = u >= 1 ? 1 : sw - Math.floor(sw);
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * f * (1 - f) - drop, a[2] + (b[2] - a[2]) * u];
  };
  const cordGeo = cachedGeo(`${key}|cord`, () => {
    const parts: BakePart[] = [];
    const K = swags * 8;
    for (let k = 0; k < K; k++) parts.push(stick(pt(k / K), pt((k + 1) / K), cordR, cord));
    return bake(parts);
  });
  const total = n * swags;
  return (
    <group>
      <Baked geo={cordGeo} cast={false} />
      {bulbMats.map((mat, group) => {
        if (group >= total) return null;
        const geo = cachedGeo(`${key}|bulb${group}`, () => {
          const parts: BakePart[] = [];
          for (let i = group; i < total; i += bulbMats.length) {
            parts.push({ g: G.ball(bulb, 8, 6), c: '#ffffff', p: pt((i + 0.5) / total, cordR + bulb * 0.8) });
          }
          return bake(parts);
        });
        return <Baked key={group} geo={geo} mat={mat} cast={false} />;
      })}
    </group>
  );
}

/** Dây đèn quấn quanh thân cây ngoài phố. */
function TrunkLights({ p, r, y0, y1, turns = 4, n = 22 }: { p: V3; r: number; y0: number; y1: number; turns?: number; n?: number }) {
  const key = `trunk|${r}|${y0}|${y1}|${turns}|${n}`;
  const at = (u: number, out = 0): V3 => {
    const ang = u * turns * Math.PI * 2;
    return [Math.cos(ang) * (r + out), y0 + (y1 - y0) * u, Math.sin(ang) * (r + out)];
  };
  const cordGeo = cachedGeo(`${key}|cord`, () => {
    const parts: BakePart[] = [];
    const K = turns * 10;
    for (let k = 0; k < K; k++) parts.push(stick(at(k / K), at((k + 1) / K), 0.012, '#2c2f3a'));
    return bake(parts);
  });
  return (
    <group position={p}>
      <Baked geo={cordGeo} cast={false} />
      {bulbMats.map((mat, group) => {
        const geo = cachedGeo(`${key}|bulb${group}`, () => {
          const parts: BakePart[] = [];
          for (let i = group; i < n; i += bulbMats.length) parts.push({ g: G.ball(0.06, 8, 6), c: '#ffffff', p: at((i + 0.5) / n, 0.04) });
          return bake(parts);
        });
        return <Baked key={group} geo={geo} mat={mat} cast={false} />;
      })}
    </group>
  );
}

// ───────────────────────────── Tết ─────────────────────────────

const PINKS = ['#ff8fb1', '#ffa9c4', '#ff7aa2', '#ffc4d6'];
const BARK = '#5b3a29';
const ENVELOPE = '#d62828';

interface PeachGeo {
  wood: THREE.BufferGeometry;
  bloom: THREE.BufferGeometry;
}
const peachCache = new Map<string, PeachGeo>();

/** Cành đào: vài cành chính toả ra từ miệng bình, cành con mọc ngang, hoa bám dọc cành. */
function peachGeo(seed: number, spread: number): PeachGeo {
  const key = `${seed}|${spread}`;
  const hit = peachCache.get(key);
  if (hit) return hit;
  const rng = mulberry32(seed);
  const R = (lo: number, hi: number) => lo + rng() * (hi - lo);
  const wood: BakePart[] = [];
  const bloom: BakePart[] = [];
  const flower = (x: number, y: number, z: number, big = 1) =>
    bloom.push({
      g: G.ball(1, 7, 5),
      c: PINKS[Math.floor(rng() * PINKS.length)],
      p: [x + R(-0.03, 0.03), y + R(-0.02, 0.04), z + R(-0.03, 0.03)],
      s: R(0.04, 0.058) * big,
    });

  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, radius: number, depth: number) => {
    const segs = depth === 0 ? 4 : 2;
    let p = from.clone();
    const d = dir.clone();
    for (let s = 0; s < segs; s++) {
      d.x += R(-0.22, 0.22);
      d.z += R(-0.22, 0.22);
      d.y += R(0, 0.18);
      d.normalize();
      const q = p.clone().addScaledVector(d, len / segs);
      wood.push(stick([p.x, p.y, p.z], [q.x, q.y, q.z], radius * (1 - (s / segs) * 0.45), BARK));
      const flowers = depth === 0 && s === 0 ? 0 : depth === 0 ? 2 : 3;
      for (let k = 0; k < flowers; k++) {
        const u = rng();
        flower(p.x + (q.x - p.x) * u, p.y + (q.y - p.y) * u, p.z + (q.z - p.z) * u);
      }
      if (depth < 2 && s > 0 && rng() < 0.85) {
        // Cành con vươn ngang ra ngoài để tán xoè rộng chứ không vống lên cao.
        const ang = R(0, Math.PI * 2);
        const side = d.clone().multiplyScalar(0.5);
        side.x += Math.cos(ang) * 0.75 * spread;
        side.z += Math.sin(ang) * 0.75 * spread;
        side.y += R(-0.1, 0.25);
        grow(q, side.normalize(), len * R(0.36, 0.5), radius * 0.6, depth + 1);
      }
      p = q;
    }
    flower(p.x, p.y, p.z, 1.15);
    flower(p.x, p.y + 0.04, p.z, 1);
    // Thỉnh thoảng treo một bao lì xì ở đầu cành.
    if (depth === 1 && rng() < 0.4) {
      bloom.push({ g: G.box(0.055, 0.085, 0.01), c: ENVELOPE, p: [p.x, p.y - 0.13, p.z], r: [0, R(0, 3), R(-0.2, 0.2)] });
      wood.push(stick([p.x, p.y, p.z], [p.x, p.y - 0.09, p.z], 0.003, '#f2c14e'));
    }
  };

  const mains = 4;
  for (let i = 0; i < mains; i++) {
    const ang = (i / mains) * Math.PI * 2 + R(-0.4, 0.4);
    const lean = R(0.25, 0.5) * spread;
    grow(new THREE.Vector3(0, 0.6, 0), new THREE.Vector3(Math.cos(ang) * lean, 1, Math.sin(ang) * lean).normalize(), R(0.8, 1.1), 0.03, 0);
  }
  const out = { wood: bake(wood), bloom: bake(bloom) };
  peachCache.set(key, out);
  return out;
}

/** Cành đào cắm bình gốm. Cao khoảng 1.9 khi `s` = 1; `spread` nhỏ thì cành gọn hơn (đặt sát tường). */
export function PeachBlossom({ p, s = 1, seed = 7, spread = 1 }: { p: V3; s?: number; seed?: number; spread?: number }) {
  const geo = peachGeo(seed, spread);
  return (
    <group position={p} scale={s}>
      <Ball a={0.21} p={[0, 0.27, 0]} s={[1, 1.22, 1]} c="#3f6fb5" o={O} />
      <Cyl a={[0.105, 0.14, 0.16]} p={[0, 0.55, 0]} c="#3f6fb5" o={O} />
      <Cyl a={[0.125, 0.125, 0.035]} p={[0, 0.64, 0]} c="#f5f1e6" o={0.012} />
      <Torus a={[0.208, 0.014]} p={[0, 0.3, 0]} r={[Math.PI / 2, 0, 0]} c="#f5f1e6" cast={false} />
      <Cyl a={[0.15, 0.17, 0.04]} p={[0, 0.02, 0]} c="#f5f1e6" />
      <Baked geo={geo.wood} />
      <Baked geo={geo.bloom} />
    </group>
  );
}

const KUMQUAT_TIERS = [
  { r: 0.46, y: 0.84, c: '#2f8f4e' },
  { r: 0.38, y: 1.1, c: '#37a05a' },
  { r: 0.29, y: 1.33, c: '#2f8f4e' },
  { r: 0.19, y: 1.52, c: '#41b068' },
];

const kumquatFruit = () =>
  cachedGeo('kumquat-fruit', () => {
    const rng = mulberry32(31);
    const parts: BakePart[] = [];
    const ORANGE = ['#ff9f1c', '#ffb22e', '#ff8c0a'];
    const counts = [17, 14, 10, 6];
    KUMQUAT_TIERS.forEach((tier, k) => {
      for (let i = 0; i < counts[k]; i++) {
        const ang = (i / counts[k]) * Math.PI * 2 + rng() * 0.5 + k;
        const lat = -0.25 + rng() * 1.05;
        const rad = tier.r * Math.cos(lat) * 1.0;
        const pos: V3 = [Math.cos(ang) * rad, tier.y + Math.sin(lat) * tier.r * 0.64, Math.sin(ang) * rad];
        if (i % 6 === 5) parts.push({ g: G.box(0.055, 0.085, 0.012), c: ENVELOPE, p: [pos[0] * 1.06, pos[1] - 0.04, pos[2] * 1.06], r: [0, -ang + Math.PI / 2, 0] });
        else parts.push({ g: G.ball(0.043, 8, 6), c: ORANGE[Math.floor(rng() * ORANGE.length)], p: pos });
      }
    });
    return bake(parts);
  });

/** Cây quất trĩu quả trong chậu sành thắt nơ đỏ. Cao khoảng 1.65 khi `s` = 1. */
export function KumquatTree({ p, s = 1 }: { p: V3; s?: number }) {
  return (
    <group position={p} scale={s}>
      <Cyl a={[0.27, 0.2, 0.34]} p={[0, 0.17, 0]} c="#c96a3d" o={O} />
      <Cyl a={[0.29, 0.29, 0.05]} p={[0, 0.345, 0]} c="#a8522c" o={O} />
      <Cyl a={[0.25, 0.25, 0.02]} p={[0, 0.375, 0]} c="#5b4636" />
      <Cyl a={[0.257, 0.243, 0.07]} p={[0, 0.2, 0]} c="#d62828" />
      <Ball a={0.045} p={[0.17, 0.2, 0.17]} s={[1, 1, 0.5]} r={[0, Math.PI / 4, 0]} c="#f2c14e" cast={false} />
      <Cyl a={[0.035, 0.045, 0.4]} p={[0, 0.56, 0]} c="#6b4a32" />
      {KUMQUAT_TIERS.map((t, i) => (
        <Ball key={i} a={t.r} p={[0, t.y, 0]} s={[1, 0.64, 1]} c={t.c} o={O} />
      ))}
      <Baked geo={kumquatFruit()} />
    </group>
  );
}

/** Đèn lồng đỏ. `p` là điểm treo, đèn rủ xuống bên dưới và đung đưa nhẹ. */
export function Lantern({ p, s = 1, cord = 0.15, phase = 0 }: { p: V3; s?: number; cord?: number; phase?: number }) {
  const g = useRef<THREE.Group>(null);
  useFrame((state) => {
    g.current!.rotation.z = Math.sin(state.clock.elapsedTime * 1.2 + phase) * 0.05;
  });
  return (
    <group ref={g} position={p} scale={s}>
      <Cyl a={[0.006, 0.006, cord]} p={[0, -cord / 2, 0]} c="#2c2f3a" cast={false} />
      <group position={[0, -cord - 0.19, 0]}>
        <Ball a={0.17} s={[1, 0.9, 1]} mat={lanternMat} o={O} />
        <Torus a={[0.172, 0.008]} s={[1, 0.9, 1]} c="#f2c14e" cast={false} />
        <Torus a={[0.172, 0.008]} s={[1, 0.9, 1]} r={[0, Math.PI / 2, 0]} c="#f2c14e" cast={false} />
        <Cyl a={[0.07, 0.09, 0.05]} p={[0, 0.16, 0]} c="#f2c14e" />
        <Cyl a={[0.09, 0.07, 0.05]} p={[0, -0.16, 0]} c="#f2c14e" />
        <Ball a={0.024} p={[0, -0.2, 0]} c="#f2c14e" cast={false} />
        <Cyl a={[0.012, 0.022, 0.2]} p={[0, -0.31, 0]} c="#d62828" cast={false} />
      </group>
    </group>
  );
}

const RED = '#c1121f';
const GOLD = '#ffd60a';

/** Chọn cỡ chữ lớn nhất mà mọi dòng vẫn vừa bề ngang `maxW`. */
function fitFont(ctx: CanvasRenderingContext2D, lines: string[], maxW: number, start: number): number {
  let size = start;
  for (; size > 8; size -= 2) {
    ctx.font = `bold ${size}px sans-serif`;
    if (lines.every((t) => ctx.measureText(t).width <= maxW)) break;
  }
  return size;
}

/** Một vế câu đối đỏ chữ vàng, mỗi chữ một dòng. Mặt hướng +z. */
export function Couplet({ p, r, words, size = [0.32, 1.2] }: { p: V3; r?: V3; words: string[]; size?: [number, number] }) {
  return (
    <Poster
      p={p}
      r={r}
      size={size}
      frame="#e2a93b"
      px={128}
      draw={(ctx, w, h) => {
        ctx.fillStyle = RED;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 3;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.fillStyle = GOLD;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const row = (h - 36) / words.length;
        fitFont(ctx, words, w - 22, Math.floor(row * 0.62));
        words.forEach((t, i) => ctx.fillText(t, w / 2, 18 + row * (i + 0.5) + 2));
      }}
    />
  );
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, rad: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? rad : rad * 0.42;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

/** Băng rôn chữ vàng nền đỏ. Mặt hướng +z. */
export function Banner({ p, r, text, size = [2.6, 0.46] }: { p: V3; r?: V3; text: string; size?: [number, number] }) {
  return (
    <Poster
      p={p}
      r={r}
      size={size}
      frame="#e2a93b"
      px={512}
      draw={(ctx, w, h) => {
        ctx.fillStyle = RED;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = GOLD;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        fitFont(ctx, [text], w - h * 1.7, Math.floor(h * 0.62));
        ctx.fillText(text, w / 2, h / 2 + 3);
        drawStar(ctx, h * 0.5, h / 2, h * 0.26);
        drawStar(ctx, w - h * 0.5, h / 2, h * 0.26);
      }}
    />
  );
}

/** Chữ "Phúc" dán hình thoi. Mặt hướng +z. */
export function PhucSign({ p, r, size = 0.46 }: { p: V3; r?: V3; size?: number }) {
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <Poster
        p={[0, 0, 0]}
        r={[0, 0, Math.PI / 4]}
        size={[size, size]}
        frame="#e2a93b"
        px={128}
        draw={(ctx, w, h) => {
          ctx.fillStyle = RED;
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = GOLD;
          ctx.lineWidth = 3;
          ctx.strokeRect(7, 7, w - 14, h - 14);
          ctx.translate(w / 2, h / 2);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = GOLD;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = 'bold 34px sans-serif';
          ctx.fillText('PHÚC', 0, 3);
        }}
      />
    </group>
  );
}

/** Bánh chưng buộc lạt. */
export function BanhChung({ p, ry = 0 }: { p: V3; ry?: number }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <RBox a={[0.19, 0.085, 0.19, 0.02]} p={[0, 0.0425, 0]} c="#4a9a4f" o={0.012} />
      {[-0.045, 0.045].map((v) => (
        <group key={v}>
          <Box a={[0.196, 0.09, 0.012]} p={[0, 0.0425, v]} c="#efe3a9" cast={false} />
          <Box a={[0.012, 0.09, 0.196]} p={[v, 0.0425, 0]} c="#efe3a9" cast={false} />
        </group>
      ))}
    </group>
  );
}

const mutPiles = () =>
  cachedGeo('mut', () => {
    const colors = ['#ff9f1c', '#ffffff', '#7bc67b', '#e63946', '#b5651d', '#ff8fab'];
    const parts: BakePart[] = [{ g: G.ball(0.04, 10, 8), c: '#ffd166', p: [0, 0.05, 0], s: [1, 0.6, 1] }];
    colors.forEach((c, i) => {
      const ang = (i / colors.length) * Math.PI * 2;
      parts.push({ g: G.ball(0.037, 10, 8), c, p: [Math.cos(ang) * 0.09, 0.05, Math.sin(ang) * 0.09], s: [1, 0.6, 1] });
    });
    return bake(parts);
  });

/** Khay mứt Tết tám cạnh. */
export function MutTray({ p, s = 1 }: { p: V3; s?: number }) {
  return (
    <group position={p} scale={s}>
      <Cyl a={[0.16, 0.14, 0.045]} p={[0, 0.0225, 0]} c={RED} o={0.012} seg={8} />
      <Cyl a={[0.138, 0.138, 0.01]} p={[0, 0.046, 0]} c="#8e0d17" seg={8} cast={false} />
      <Baked geo={mutPiles()} cast={false} />
    </group>
  );
}

const COUPLET_LEFT = ['AN', 'KHANG', 'THỊNH', 'VƯỢNG'];
const COUPLET_RIGHT = ['VẠN', 'SỰ', 'NHƯ', 'Ý'];
const NEW_YEAR = 'CHÚC MỪNG NĂM MỚI';

// ───────────────────────────── Trung Thu ─────────────────────────────

const ringPoint = (i: number, rad: number): V3 => {
  const ang = Math.PI / 2 + (i * Math.PI) / 5;
  return [Math.cos(ang) * rad, Math.sin(ang) * rad, 0];
};

/** Khung tre và vòng tua giấy của đèn ông sao bán kính 1. */
const starFrame = () =>
  cachedGeo('star-frame', () => {
    const parts: BakePart[] = [{ g: new THREE.TorusGeometry(1.08, 0.035, 6, 36), c: '#e8c07a' }];
    for (let i = 0; i < 10; i += 2) parts.push(stick(ringPoint(i, 0.1), ringPoint(i, 1.08), 0.025, '#e8c07a'));
    // Tua giấy nhiều màu quanh vành.
    const FRINGE = ['#ff5964', '#ffd23f', '#5ce08a', '#58b8ff'];
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2;
      parts.push({ g: G.box(0.07, 0.16, 0.02), c: FRINGE[i % FRINGE.length], p: [Math.cos(ang) * 1.17, Math.sin(ang) * 1.17, 0], r: [0, 0, ang - Math.PI / 2] });
    }
    return bake(parts);
  });

/** Đèn ông sao. Có `cord` thì `p` là điểm treo, không thì `p` là tâm đèn. Mặt hướng +z, `s` là bán kính. */
export function StarLantern({ p, r, s = 0.3, color = 'red', cord, phase = 0 }: { p: V3; r?: V3; s?: number; color?: PaperColor; cord?: number; phase?: number }) {
  const g = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (cord === undefined) return;
    g.current!.rotation.z = Math.sin(state.clock.elapsedTime * 1.1 + phase) * 0.06;
    g.current!.rotation.y = Math.sin(state.clock.elapsedTime * 0.6 + phase) * 0.35;
  });
  const drop = cord === undefined ? 0 : cord + s * 1.24;
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <group ref={g}>
        {cord !== undefined && <Cyl a={[0.006, 0.006, cord]} p={[0, -cord / 2, 0]} c="#2c2f3a" cast={false} />}
        <group position={[0, -drop, 0]} scale={s}>
          <mesh geometry={starGeo()} material={paperMats[color]} castShadow dispose={null}>
            <Outlines thickness={0.05} color={INK} />
          </mesh>
          <Baked geo={starFrame()} cast={false} />
          <Ball a={0.2} p={[0, 0, 0.2]} s={[1, 1, 0.5]} mat={paperMats[color === 'yellow' ? 'red' : 'yellow']} cast={false} />
        </group>
      </group>
    </group>
  );
}

const moonCake = (x: number, y: number, z: number, round: boolean, c = '#c9803f'): BakePart[] => [
  round ? { g: G.cyl(0.062, 0.066, 0.05, 12), c, p: [x, y + 0.025, z] } : { g: G.box(0.115, 0.05, 0.115), c, p: [x, y + 0.025, z] },
  round ? { g: G.cyl(0.04, 0.04, 0.008, 8), c: '#8f5424', p: [x, y + 0.053, z] } : { g: G.box(0.07, 0.008, 0.07), c: '#8f5424', p: [x, y + 0.053, z], r: [0, Math.PI / 4, 0] },
];

/** Đĩa bánh nướng, bánh dẻo. */
export function MoonCakes({ p, s = 1 }: { p: V3; s?: number }) {
  const geo = cachedGeo('mooncakes', () =>
    bake([
      { g: G.cyl(0.21, 0.16, 0.022, 20), c: '#ffffff', p: [0, 0.011, 0] },
      ...moonCake(-0.075, 0.022, -0.055, false),
      ...moonCake(0.075, 0.022, -0.05, true),
      ...moonCake(0.0, 0.022, 0.085, false, '#fdf3df'),
      ...moonCake(0.0, 0.074, 0.0, true, '#d9924e'),
    ]),
  );
  return (
    <group position={p} scale={s}>
      <Baked geo={geo} />
    </group>
  );
}

/** Mâm ngũ quả đêm rằm: bưởi, hồng, chuối, nho. */
export function FruitTray({ p, s = 1 }: { p: V3; s?: number }) {
  const geo = cachedGeo('fruit-tray', () => {
    const parts: BakePart[] = [
      { g: G.cyl(0.26, 0.2, 0.05, 20), c: '#c1121f', p: [0, 0.025, 0] },
      { g: G.ball(0.13, 12, 10), c: '#b5d15a', p: [-0.06, 0.17, -0.06], s: [1, 1.08, 1] },
      { g: G.cyl(0.006, 0.01, 0.04, 5), c: '#5b7a2a', p: [-0.06, 0.325, -0.06] },
      { g: G.ball(0.065, 10, 8), c: '#ff7f2a', p: [0.12, 0.105, -0.06], s: [1, 0.85, 1] },
      { g: G.ball(0.065, 10, 8), c: '#ff6b1a', p: [0.15, 0.105, 0.07], s: [1, 0.85, 1] },
      { g: G.ball(0.06, 10, 8), c: '#e63946', p: [-0.17, 0.1, 0.06] },
    ];
    for (let i = 0; i < 4; i++) parts.push({ g: G.ball(0.03, 8, 6), c: '#ffd93b', p: [-0.06 + i * 0.045, 0.08 + (i % 2) * 0.012, 0.15 - i * 0.008], s: [0.9, 0.9, 3], r: [0.35, -0.3 + i * 0.2, 0] });
    for (let i = 0; i < 9; i++) parts.push({ g: G.ball(0.026, 7, 6), c: '#7b3fa0', p: [0.05 + (i % 3) * 0.032, 0.09 + Math.floor(i / 3) * 0.03, 0.02 + ((i * 7) % 5) * 0.011] });
    return bake(parts);
  });
  return (
    <group position={p} scale={s}>
      <Baked geo={geo} />
    </group>
  );
}

// ───────────────────────────── Cờ hoa ─────────────────────────────

/** Lá cờ đỏ sao vàng khổ 1.5 × 1, mép trái ở gốc toạ độ. */
const flagGeo = () =>
  cachedGeo('flag', () => {
    const parts: BakePart[] = [{ g: G.box(1.5, 1, 0.02), c: '#da251d', p: [0.75, 0, 0] }];
    parts.push({ g: starGeo().clone(), c: '#ffde00', p: [0.75, 0, 0], s: [0.27, 0.27, 0.1] });
    return bake(parts);
  });

/** Cờ có cán. `p` là chân cán, `h` là chiều cao cán, `s` là bề cao lá cờ; `lean` nghiêng cán ra phía +z. */
export function Flag({ p, r, h = 2.4, s = 0.6, lean = 0, phase = 0 }: { p: V3; r?: V3; h?: number; s?: number; lean?: number; phase?: number }) {
  const cloth = useRef<THREE.Group>(null);
  useFrame((state) => {
    cloth.current!.rotation.y = Math.sin(state.clock.elapsedTime * 1.4 + phase) * 0.16;
  });
  const pole = Math.max(0.008, h * 0.009);
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <group rotation={[lean, 0, 0]}>
        <Cyl a={[pole, pole, h]} p={[0, h / 2, 0]} c="#d9d2c3" />
        <Ball a={pole * 2} p={[0, h, 0]} c="#ffd166" cast={false} />
        <group ref={cloth} position={[0, h - s * 0.55, 0]} scale={s}>
          <Baked geo={flagGeo()} />
        </group>
      </group>
    </group>
  );
}

/** Dây cờ đuôi nheo đỏ vàng xen kẽ, võng giữa hai điểm. */
export function Bunting({ a, b, n = 14, sag = 0.18, size = 0.16 }: { a: V3; b: V3; n?: number; sag?: number; size?: number }) {
  const geo = cachedGeo(`bunting|${a}|${b}|${n}|${sag}|${size}`, () => {
    const at = (u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
    const yaw = -Math.atan2(b[2] - a[2], b[0] - a[0]);
    const tri = new THREE.CylinderGeometry(1, 1, 0.12, 3).rotateX(Math.PI / 2).rotateZ(Math.PI);
    const parts: BakePart[] = [];
    for (let i = 0; i < n; i++) {
      parts.push(stick(at(i / n), at((i + 1) / n), 0.006, '#2c2f3a'));
      const [x, y, z] = at((i + 0.5) / n);
      parts.push({ g: tri, c: i % 2 ? '#ffd23f' : '#da251d', p: [x, y - size * 0.5, z], r: [0, yaw, 0], s: size * 0.62 });
    }
    return bake(parts);
  });
  return <Baked geo={geo} cast={false} />;
}

/** Băng rôn cờ hoa, chữ theo dịp. */
function FlagBanner({ p, size }: { p: V3; size: [number, number] }) {
  const text = useFlagText();
  return <Banner key={text} p={p} text={text} size={size} />;
}

// ───────────────────────────── Trang trí từng cảnh ─────────────────────────────

/** Phòng trọ: cây thông / cành đào đứng ở chỗ chậu cây cạnh tủ quần áo (cảnh tự ẩn chậu cây đó). */
export function RoomSeason({ season }: { season: Season | null }) {
  if (!season) return null;
  return (
    <group>
      <SeasonGlow />
      {season === 'noel' && (
        <>
          <XmasTree p={[-1.6, 0, -2.06]} s={1.05} />
          <Gift p={[-2.2, 0, -1.7]} a={[0.34, 0.26, 0.3]} c="#e63946" ry={0.3} />
          <Gift p={[-1.5, 0, -1.4]} a={[0.26, 0.2, 0.26]} c="#3d9bff" ribbon="#ffffff" ry={-0.4} />
          <Gift p={[-1.0, 0, -1.68]} a={[0.22, 0.3, 0.22]} c="#52b788" ribbon="#e63946" ry={0.2} />
          <Wreath p={[-3.62, 2.25, -0.37]} r={[0, Math.PI / 2, 0]} a={0.26} />
        </>
      )}
      {season === 'tet' && (
        <>
          <PeachBlossom p={[-1.6, 0, -2.2]} s={1.1} seed={11} spread={0.8} />
          <MutTray p={[0.08, 0.36, 1.07]} s={0.9} />
          <BanhChung p={[0.44, 0.36, 1.14]} ry={0.2} />
          <BanhChung p={[0.45, 0.445, 1.13]} ry={-0.25} />
          <PhucSign p={[-3.68, 2.25, -0.37]} r={[0, Math.PI / 2, 0]} />
        </>
      )}
      {season === 'trungthu' && (
        <>
          <StarLantern p={[-3.6, 2.22, -0.37]} r={[0, Math.PI / 2, 0]} s={0.26} />
          <StarLantern p={[2.35, 2.75, -2.3]} s={0.22} color="yellow" cord={0.12} />
          <MoonCakes p={[0.46, 0.36, 1.1]} />
          <FruitTray p={[0.02, 0.36, 1.07]} s={0.72} />
        </>
      )}
      {season === 'cohoa' && <Flag p={[-3.62, 1.85, -0.08]} r={[0, Math.PI / 2, 0]} h={0.85} s={0.42} lean={0.25} />}
    </group>
  );
}

/** Văn phòng: cây đứng trước cửa sổ bên trái (cảnh tự ẩn chậu cây ở đó). */
export function OfficeSeason({ season }: { season: Season | null }) {
  if (!season) return null;
  return (
    <group>
      <SeasonGlow />
      {season === 'noel' && (
        <>
          <XmasTree p={[-2.2, 0, -2.82]} s={1.15} />
          <Gift p={[-2.9, 0, -2.2]} a={[0.36, 0.28, 0.32]} c="#e63946" ry={0.25} />
          <Gift p={[-1.5, 0, -2.15]} a={[0.3, 0.22, 0.3]} c="#3d9bff" ribbon="#ffffff" ry={-0.3} />
          <Gift p={[-2.2, 0, -1.9]} a={[0.24, 0.34, 0.24]} c="#ffd166" ribbon="#e63946" ry={0.5} />
          <Gift p={[-1.15, 0, -2.6]} a={[0.22, 0.18, 0.22]} c="#9b5de5" ry={0.1} />
          <Wreath p={[-0.55, 2.85, -3.5]} a={0.4} />
          <LightString a={[-4.9, 3.26, -3.54]} b={[-1.15, 3.26, -3.54]} swags={2} sag={0.14} n={7} />
          <LightString a={[0.05, 3.26, -3.54]} b={[4.9, 3.26, -3.54]} swags={3} sag={0.14} n={6} />
        </>
      )}
      {season === 'tet' && (
        <>
          <KumquatTree p={[-2.2, 0, -2.9]} s={1.25} />
          <Banner p={[-2.3, 3.1, -3.57]} text={NEW_YEAR} size={[2.5, 0.42]} />
          <Cyl a={[0.008, 0.008, 2.4]} p={[-4.72, 3.3, 0.7]} r={[Math.PI / 2, 0, 0]} c="#2c2f3a" cast={false} />
          {[-0.1, 0.7, 1.5].map((z, i) => (
            <Lantern key={z} p={[-4.72, 3.3, z]} cord={i === 1 ? 0.22 : 0.1} phase={i * 1.9} />
          ))}
          <MutTray p={[4.33, 0.96, 1.5]} />
          <BanhChung p={[4.25, 0.96, 1.12]} ry={0.3} />
        </>
      )}
      {season === 'trungthu' && (
        <>
          <Cyl a={[0.008, 0.008, 2.4]} p={[-4.72, 3.3, 0.7]} r={[Math.PI / 2, 0, 0]} c="#2c2f3a" cast={false} />
          {(['yellow', 'red', 'green'] as const).map((color, i) => (
            <StarLantern key={color} p={[-4.72, 3.3, -0.1 + i * 0.8]} r={[0, Math.PI / 2, 0]} s={0.24} color={color} cord={i === 1 ? 0.2 : 0.08} phase={i * 1.9} />
          ))}
          <MoonCakes p={[-1.5, 0.465, 2.42]} s={1.05} />
        </>
      )}
      {season === 'cohoa' && (
        <>
          <FlagBanner p={[-2.3, 3.1, -3.57]} size={[2.7, 0.42]} />
          <Bunting a={[0.05, 3.26, -3.52]} b={[4.9, 3.26, -3.52]} n={20} />
          <Flag p={[-0.4, 0.74, 0.62]} h={0.42} s={0.15} />
          <Flag p={[-4.62, 0.74, -0.28]} r={[0, 0.6, 0]} h={0.42} s={0.15} phase={2} />
        </>
      )}
    </group>
  );
}

/** Quán cà phê: cây ở góc sau bên trái, cạnh ghế băng. */
export function CafeSeason({ season }: { season: Season | null }) {
  if (!season) return null;
  return (
    <group>
      <SeasonGlow />
      {season === 'noel' && (
        <>
          <XmasTree p={[-3.45, 0, -2.3]} s={1.1} />
          <Gift p={[-2.7, 0, -1.95]} a={[0.3, 0.24, 0.3]} c="#e63946" ry={0.4} />
          <Gift p={[-3.15, 0, -1.5]} a={[0.26, 0.2, 0.26]} c="#ffd166" ribbon="#e63946" ry={-0.2} />
          <Gift p={[-2.55, 0, -2.55]} a={[0.22, 0.3, 0.22]} c="#3d9bff" ribbon="#ffffff" ry={0.15} />
          <LightString a={[0.7, 0.97, -1.42]} b={[3.9, 0.97, -1.42]} swags={3} sag={0.16} n={5} bulb={0.04} cord="#2f9e5b" cordR={0.028} />
          <Wreath p={[0.72, 2.55, -3.03]} a={0.28} />
        </>
      )}
      {season === 'tet' && (
        <>
          <PeachBlossom p={[-3.5, 0, -2.35]} s={1.12} seed={5} spread={0.75} />
          {[-0.45, 0.5, 1.45].map((z, i) => (
            <Lantern key={z} p={[-4.12, 2.78, z]} s={0.9} cord={i === 1 ? 0.2 : 0.08} phase={i * 2.1} />
          ))}
          <Couplet p={[-2.8, 2.25, -3.07]} words={COUPLET_LEFT} size={[0.38, 1.2]} />
          <Couplet p={[0.0, 2.25, -3.07]} words={COUPLET_RIGHT} size={[0.38, 1.2]} />
          <MutTray p={[1.84, 1.065, -1.76]} s={0.85} />
        </>
      )}
      {season === 'trungthu' && (
        <>
          {(['red', 'yellow', 'pink'] as const).map((color, i) => (
            <StarLantern key={color} p={[-3.95, 2.95, -0.5 + i * 1.0]} r={[0, Math.PI / 2, 0]} s={0.24} color={color} cord={i === 1 ? 0.18 : 0.06} phase={i * 2.1} />
          ))}
          <MoonCakes p={[1.84, 1.065, -1.68]} s={0.95} />
          <StarLantern p={[0.72, 2.5, -3.0]} s={0.3} />
        </>
      )}
      {season === 'cohoa' && (
        <>
          <Bunting a={[0.7, 0.97, -1.41]} b={[3.9, 0.97, -1.41]} n={16} sag={0.14} size={0.14} />
          <Flag p={[0.0, 1.8, -3.05]} h={1.2} s={0.6} lean={0.2} />
        </>
      )}
    </group>
  );
}

/** Quán phở vỉa hè. */
export function LunchSeason({ season }: { season: Season | null }) {
  if (!season) return null;
  return (
    <group>
      <SeasonGlow />
      {season === 'noel' && (
        <>
          <LightString a={[-5.8, 2.34, -2.2]} b={[0.6, 2.34, -2.2]} swags={3} sag={0.16} n={7} bulb={0.06} cordR={0.012} />
          <TrunkLights p={[-5.2, 0, -0.2]} r={0.2} y0={0.35} y1={2.45} />
          <XmasTree p={[2.2, 0, -3.7]} s={0.95} light={false} />
          <Gift p={[2.85, 0, -3.5]} a={[0.3, 0.24, 0.3]} c="#e63946" ry={0.3} />
          <Gift p={[1.6, 0, -3.35]} a={[0.24, 0.2, 0.24]} c="#3d9bff" ribbon="#ffffff" ry={-0.3} />
        </>
      )}
      {season === 'tet' && (
        <>
          {[-5.1, -3.7, -2.3, -0.9].map((x, i) => (
            <Lantern key={x} p={[x, 2.36, -2.2]} s={1.1} cord={0.08} phase={i * 1.7} />
          ))}
          <Couplet p={[-5.02, 3.72, -4.56]} words={COUPLET_LEFT} size={[0.42, 1.5]} />
          <Couplet p={[-0.18, 3.72, -4.56]} words={COUPLET_RIGHT} size={[0.42, 1.5]} />
          <Banner p={[3.75, 3.75, -4.56]} text={NEW_YEAR} size={[3.0, 0.54]} />
          <PeachBlossom p={[2.2, 0, -3.7]} s={1.15} seed={23} spread={0.9} />
        </>
      )}
      {season === 'trungthu' && (
        <>
          {(['red', 'yellow', 'green', 'pink'] as const).map((color, i) => (
            <StarLantern key={color} p={[-5.1 + i * 1.4, 2.36, -2.2]} s={0.27} color={color} cord={0.06} phase={i * 1.7} />
          ))}
          <LowBox p={[2.2, 0, -3.7]} />
        </>
      )}
      {season === 'cohoa' && (
        <>
          <FlagBanner p={[3.75, 3.75, -4.56]} size={[3.4, 0.5]} />
          <Bunting a={[-5.8, 2.34, -2.2]} b={[0.6, 2.34, -2.2]} n={24} />
          <Flag p={[-5.05, 3.0, -4.55]} h={1.7} s={0.75} lean={0.6} />
          <Flag p={[-0.2, 3.0, -4.55]} h={1.7} s={0.75} lean={0.6} phase={1.6} />
        </>
      )}
    </group>
  );
}

/** Quầy bánh Trung Thu nhỏ trên vỉa hè. */
function LowBox({ p }: { p: V3 }) {
  return (
    <group position={p}>
      <RBox a={[1.1, 0.62, 0.6, 0.04]} p={[0, 0.31, 0]} c="#d62828" o={O} />
      <Box a={[1.12, 0.1, 0.62]} p={[0, 0.5, 0]} c="#ffd166" cast={false} />
      <MoonCakes p={[-0.27, 0.62, 0]} />
      <MoonCakes p={[0.24, 0.62, 0.04]} />
      <StarLantern p={[0, 1.02, -0.22]} s={0.3} />
    </group>
  );
}

/** Phố đi bộ Hồ Gươm: chỉ thêm đồ cho Trung Thu và cờ hoa. */
export function LakeSeason({ season }: { season: Season | null }) {
  if (season !== 'trungthu' && season !== 'cohoa') return null;
  return (
    <group>
      <SeasonGlow />
      {season === 'trungthu' && (
        <>
          {(['red', 'yellow', 'green', 'pink'] as const).map((color, i) => (
            <StarLantern key={color} p={[-1.7 + i * 1.6, 2.72 - (i === 1 || i === 2 ? 0.16 : 0), -2.05]} s={0.25} color={color} cord={0.05} phase={i * 1.7} />
          ))}
          <StarLantern p={[6.95, 1.9, 0.5]} r={[0, 0.4, 0]} s={0.28} />
          <Cyl a={[0.012, 0.012, 1.3]} p={[6.95, 1.0, 0.48]} c="#e8c07a" />
        </>
      )}
      {season === 'cohoa' && [-3.3, 4.7, -9, 10.6].map((x, i) => <Flag key={x} p={[x + 0.09, 1.9, -1.98]} h={1.1} s={0.55} lean={0.3} phase={i * 1.3} />)}
    </group>
  );
}

/** Quán bia: đèn ông sao dưới mái bạt, hoặc dây cờ. */
export function BeerSeason({ season }: { season: Season | null }) {
  if (season !== 'trungthu' && season !== 'cohoa') return null;
  return (
    <group>
      <SeasonGlow />
      {season === 'trungthu' &&
        (['yellow', 'red', 'green'] as const).map((color, i) => <StarLantern key={color} p={[-2.6 + i * 1.7, 2.4, -2.15]} s={0.25} color={color} cord={0.05} phase={i * 1.9} />)}
      {season === 'cohoa' && (
        <>
          <Bunting a={[-5.5, 2.34, -2.15]} b={[2.5, 2.34, -2.15]} n={28} />
          <Flag p={[2.6, 3.0, -4.55]} h={1.7} s={0.75} lean={0.6} />
        </>
      )}
    </group>
  );
}
