import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { Character, type CharCtl, type Look } from '../character/Character';
import { env } from '../core/env';
import { SAY_S, realNow } from '../core/reactions';
import type { Term } from '../terminal/engine';
import { DashScreen, TermScreen } from '../terminal/Screen';
import { Ball, Box, Cone, Cyl, RBox, canvasTex, newToon, toonMat, type V3 } from '../toon/toon';

import { Tap, openTerm } from './Tap';

/** Chỗ nhân vật đứng/ngồi trong một cảnh. */
export interface SpotDef {
  p: V3;
  ry: number;
  /** Nằm ngửa (ngủ). */
  lie?: boolean;
  /** Độ cao hông khi ngồi. */
  seat?: number;
  /** Góc quay khi giật mình vì sự cố (xoay ghế về phía camera). */
  alt?: number;
  /** Vị trí bong bóng suy nghĩ so với gốc nhân vật. */
  bubble?: V3;
  /** Góc máy riêng cho chỗ này, thay góc máy chung của cảnh. */
  cam?: CamDef;
  /** Chỗ này di chuyển liên tục (đi dạo, chạy trên sân): vị trí tại thời điểm `t` giây của đồng hồ cảnh. */
  move?: (t: number) => { p: V3; ry: number; step?: number; swing?: number | null; pace?: number };
}

export interface CamDef {
  focus: V3;
  pos: V3;
  /** Máy nghiêng theo nhân vật nhiều hay ít (mặc định 0.4). */
  follow?: number;
}

export const O = 0.022;

/** Texture sàn gỗ / gạch đơn giản. */
export function floorTex(kind: 'wood' | 'tile' | 'checker' | 'pave', a: string, b: string, repeat: [number, number]) {
  const tex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = a;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = b;
    ctx.fillStyle = b;
    ctx.lineWidth = 2;
    if (kind === 'wood') {
      for (let y = 0; y < h; y += 32) {
        ctx.fillRect(0, y, w, 2);
        const off = (y / 32) % 2 === 0 ? 40 : 100;
        ctx.fillRect(off, y, 2, 32);
      }
    } else if (kind === 'tile') {
      ctx.strokeRect(1, 1, w - 2, h - 2);
    } else if (kind === 'checker') {
      ctx.fillRect(0, 0, w / 2, h / 2);
      ctx.fillRect(w / 2, h / 2, w / 2, h / 2);
    } else {
      for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 64) ctx.strokeRect(x + 1, y + 1, 62, 62);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(...repeat);
  return tex;
}

interface ShellProps {
  w: number;
  d: number;
  h?: number;
  floor: THREE.Texture;
  wall: string;
  /** Màu nửa dưới của tường. */
  dado?: string;
  children?: ReactNode;
}

/** Vỏ phòng kiểu nhà búp bê: sàn, tường sau và tường trái. */
export function Shell({ w, d, h = 3.3, floor, wall, dado, children }: ShellProps) {
  const floorMat = useMemo(() => toonMat('#ffffff', { map: floor }), [floor]);
  return (
    <group>
      <RBox a={[w + 0.7, 0.6, d + 0.7, 0.12]} p={[-0.1, -0.5, -0.1]} c="#3d3654" o={0.03} />
      <Box a={[w, 0.2, d]} p={[0, -0.1, 0]} mat={floorMat} cast={false} />
      {/* Tường không đổ bóng để nắng chiều không phủ tối nửa căn phòng. */}
      <Box a={[w + 0.25, h, 0.25]} p={[-0.125, h / 2, -d / 2 - 0.125]} c={wall} o={0.03} cast={false} />
      <Box a={[0.25, h, d]} p={[-w / 2 - 0.125, h / 2, 0]} c={wall} o={0.03} cast={false} />
      {dado && (
        <>
          <Box a={[w, 1.0, 0.03]} p={[0, 0.5, -d / 2 + 0.015]} c={dado} cast={false} />
          <Box a={[0.03, 1.0, d]} p={[-w / 2 + 0.015, 0.5, 0]} c={dado} cast={false} />
        </>
      )}
      <Box a={[w, 0.12, 0.05]} p={[0, 0.06, -d / 2 + 0.03]} c="#ffffff" cast={false} />
      <Box a={[0.05, 0.12, d]} p={[-w / 2 + 0.03, 0.06, 0]} c="#ffffff" cast={false} />
      {children}
    </group>
  );
}

const _sky = new THREE.Color();

/** Cửa sổ nhìn ra trời: màu kính đổi theo giờ. Mặt kính hướng +z. */
export function WindowPane({ p, r, size, curtain = '#ffd6a5' }: { p: V3; r?: V3; size: [number, number]; curtain?: string }) {
  const glass = useMemo(() => new THREE.MeshBasicMaterial({ color: '#bfe6ff', toneMapped: false }), []);
  useFrame(() => {
    _sky.copy(env.skyHorizon).lerp(env.skyTop, 0.45);
    // Pháo hoa hắt sáng lên kính.
    glass.color.copy(_sky).lerp(env.flashColor, env.flash * 0.55);
  });
  const [w, h] = size;
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <RBox a={[w + 0.16, h + 0.16, 0.08, 0.03]} c="#ffffff" o={O} cast={false} />
      <mesh position={[0, 0, 0.045]} material={glass}>
        <planeGeometry args={[w, h]} />
      </mesh>
      <Box a={[0.05, h, 0.03]} p={[0, 0, 0.06]} c="#ffffff" cast={false} />
      <Box a={[w, 0.05, 0.03]} p={[0, 0, 0.06]} c="#ffffff" cast={false} />
      <RBox a={[w + 0.3, 0.07, 0.2, 0.02]} p={[0, -h / 2 - 0.1, 0.1]} c="#ffffff" o={O} />
      <Cyl a={[0.02, 0.02, w + 0.5]} p={[0, h / 2 + 0.16, 0.12]} r={[0, 0, Math.PI / 2]} c="#8d6e63" />
      <RBox a={[0.3, h + 0.3, 0.07, 0.03]} p={[-w / 2 - 0.02, 0, 0.12]} c={curtain} o={O} />
      <RBox a={[0.3, h + 0.3, 0.07, 0.03]} p={[w / 2 + 0.02, 0, 0.12]} c={curtain} o={O} />
    </group>
  );
}

/** Bàn làm việc. Người ngồi ở phía +z nhìn về -z; mặt bàn cao 0.74. */
export function Desk({ w = 2.3, d = 0.9, c = '#e8c9a1', leg = '#f5f5f5' }: { w?: number; d?: number; c?: string; leg?: string }) {
  return (
    <group>
      <RBox a={[w, 0.07, d, 0.025]} p={[0, 0.705, 0]} c={c} o={O} />
      <RBox a={[0.06, 0.68, d - 0.12, 0.02]} p={[-w / 2 + 0.08, 0.34, 0]} c={leg} o={O} />
      <RBox a={[0.5, 0.56, d - 0.14, 0.03]} p={[w / 2 - 0.3, 0.39, 0]} c={leg} o={O} />
      <Box a={[0.4, 0.02, 0.02]} p={[w / 2 - 0.3, 0.52, d / 2 - 0.06]} c="#b0b6c0" cast={false} />
      <Box a={[0.4, 0.02, 0.02]} p={[w / 2 - 0.3, 0.32, d / 2 - 0.06]} c="#b0b6c0" cast={false} />
    </group>
  );
}

const codeTex = (() => {
  let tex: THREE.CanvasTexture | null = null;
  return () => {
    tex ??= canvasTex(256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#1b1f2e';
      ctx.fillRect(0, 0, w, h);
      const colors = ['#79c0ff', '#d2a8ff', '#7ee787', '#ffd866', '#d7dde8', '#ff9580'];
      for (let y = 12, k = 0; y < h - 8; y += 11, k++) {
        let x = 10 + ((k * 7) % 4) * 12;
        for (let s = 0; s < 4 && x < w - 30; s++) {
          const len = 14 + ((k * 13 + s * 29) % 46);
          ctx.fillStyle = colors[(k + s * 3) % colors.length];
          ctx.fillRect(x, y, len, 5);
          x += len + 7;
        }
      }
    });
    return tex;
  };
})();

const CODE_LINES = ['Đừng nhòm code người ta 👀', 'LGTM 👍', 'Chạy được trên máy tôi mà!'];

interface MonitorProps {
  p: V3;
  r?: V3;
  size?: [number, number];
  term?: Term;
  kind?: 'term' | 'dash' | 'code';
  off?: { current: boolean };
}

/** Màn hình máy tính, chân đặt tại `p`, mặt hướng +z. */
export function Monitor({ p, r, size = [0.98, 0.58], term, kind = 'code', off }: MonitorProps) {
  const [w, h] = size;
  const code = useMemo(() => new THREE.MeshBasicMaterial({ map: codeTex(), toneMapped: false }), []);
  const screen = (
    <>
      <Cyl a={[0.14, 0.16, 0.025]} p={[0, 0.012, 0]} c="#2c2f3a" />
      <Cyl a={[0.025, 0.025, 0.2]} p={[0, 0.11, -0.02]} c="#2c2f3a" />
      <RBox a={[w + 0.07, h + 0.07, 0.045, 0.02]} p={[0, 0.2 + h / 2, 0]} c="#22242e" o={O} />
      {kind === 'term' && term && <TermScreen term={term} size={size} p={[0, 0.2 + h / 2, 0.026]} off={off} />}
      {kind === 'dash' && term && <DashScreen term={term} size={size} p={[0, 0.2 + h / 2, 0.026]} off={off} />}
      {kind === 'code' && (
        <mesh position={[0, 0.2 + h / 2, 0.026]} material={code}>
          <planeGeometry args={size} />
        </mesh>
      )}
    </>
  );
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      {kind === 'code' ? (
        <Tap lines={CODE_LINES} lift={h + 0.5}>
          {screen}
        </Tap>
      ) : (
        <Tap onTap={openTerm}>{screen}</Tap>
      )}
    </group>
  );
}

export function Keyboard({ p, r }: { p: V3; r?: V3 }) {
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <RBox a={[0.52, 0.03, 0.19, 0.012]} c="#30333f" o={0.012} />
      <Box a={[0.47, 0.012, 0.14]} p={[0, 0.018, 0]} c="#e9ecf2" cast={false} />
      <Ball a={0.04} p={[0.4, 0.005, 0.02]} s={[0.8, 0.5, 1.2]} c="#f5f5f5" o={0.012} />
    </group>
  );
}

/** Ghế xoay. Mặt ghế cao 0.46, người ngồi nhìn về +z. */
export function Chair({ p, r, c = '#ff7b7b' }: { p: V3; r?: V3; c?: string }) {
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <Cyl a={[0.28, 0.3, 0.04]} p={[0, 0.03, 0]} c="#2c2f3a" seg={5} />
      <Cyl a={[0.035, 0.035, 0.36]} p={[0, 0.22, 0]} c="#9aa1ab" />
      <RBox a={[0.52, 0.09, 0.5, 0.04]} p={[0, 0.415, 0]} c={c} o={O} />
      <RBox a={[0.5, 0.56, 0.09, 0.04]} p={[0, 0.78, -0.25]} r={[-0.08, 0, 0]} c={c} o={O} />
      <Box a={[0.05, 0.2, 0.05]} p={[0, 0.52, -0.25]} c="#2c2f3a" />
    </group>
  );
}

export function Stool({ p, c = '#e63946', h = 0.3 }: { p: V3; c?: string; h?: number }) {
  return (
    <group position={p}>
      <Cyl a={[0.15, 0.19, h]} p={[0, h / 2, 0]} c={c} o={0.016} seg={8} />
      <Cyl a={[0.17, 0.17, 0.03]} p={[0, h, 0]} c={c} seg={8} />
    </group>
  );
}

const PLANT_LINES = ['🍃', '💧?'];

export function Plant({ p, s = 1, kind = 'bush', pot = '#d98c5f' }: { p: V3; s?: number; kind?: 'bush' | 'tall' | 'cactus' | 'monstera'; pot?: string }) {
  return (
    <group position={p} scale={s}>
      <Tap sound="rustle" motion="shake" lines={PLANT_LINES} lift={kind === 'tall' ? 1.9 : 1.3}>
        <Cyl a={[0.2, 0.15, 0.3]} p={[0, 0.15, 0]} c={pot} o={O} />
        <Cyl a={[0.18, 0.18, 0.02]} p={[0, 0.3, 0]} c="#5b4636" />
        {kind === 'bush' && (
          <>
            <Ball a={0.24} p={[0, 0.52, 0]} c="#57b56a" o={O} />
            <Ball a={0.17} p={[0.16, 0.66, 0.05]} c="#6fcf7f" o={O} />
            <Ball a={0.15} p={[-0.15, 0.64, -0.04]} c="#4aa35c" o={O} />
          </>
        )}
        {kind === 'tall' && (
          <>
            <Cyl a={[0.03, 0.04, 0.9]} p={[0, 0.75, 0]} c="#7a5a3c" />
            <Ball a={0.3} p={[0, 1.3, 0]} s={[1, 1.15, 1]} c="#4aa35c" o={O} />
            <Ball a={0.2} p={[0.2, 1.05, 0.1]} c="#6fcf7f" o={O} />
            <Ball a={0.18} p={[-0.2, 1.1, -0.05]} c="#57b56a" o={O} />
          </>
        )}
        {kind === 'cactus' && (
          <>
            <Cyl a={[0.09, 0.1, 0.5]} p={[0, 0.55, 0]} c="#5fb37a" o={O} />
            <Ball a={0.09} p={[0, 0.8, 0]} c="#5fb37a" />
            <Cyl a={[0.045, 0.05, 0.2]} p={[0.14, 0.6, 0]} r={[0, 0, -0.9]} c="#5fb37a" />
            <Ball a={0.03} p={[0, 0.9, 0]} c="#ff8fab" />
          </>
        )}
        {kind === 'monstera' &&
          [0, 1.3, 2.5, 3.8, 5.0].map((a, i) => (
            <group key={i} rotation={[0, a, 0]}>
              <Cyl a={[0.015, 0.02, 0.5 + i * 0.07]} p={[0.1, 0.5 + i * 0.03, 0]} r={[0, 0, -0.4]} c="#4a8f52" />
              <Ball a={0.2} p={[0.26, 0.78 + i * 0.07, 0]} s={[1, 0.18, 0.8]} r={[0, 0, 0.5]} c={i % 2 ? '#4aa35c' : '#3d9150'} o={O} />
            </group>
          ))}
      </Tap>
    </group>
  );
}

const MUG_LINES = ['Leng keng ☕'];

export function Mug({ p, c = '#ffffff', drink = '#5a3a22' }: { p: V3; c?: string; drink?: string }) {
  return (
    <group position={p}>
      <Tap hit={{ a: [0.2, 0.22, 0.2], p: [0, 0.07, 0] }} sound="clink" motion="hop" lines={MUG_LINES} lift={0.35}>
        <Cyl a={[0.055, 0.045, 0.1]} p={[0, 0.05, 0]} c={c} o={0.012} />
        <Cyl a={[0.047, 0.047, 0.01]} p={[0, 0.1, 0]} c={drink} />
      </Tap>
    </group>
  );
}

/** Hơi nước bốc lên. Ẩn khi `on.current` là false. */
export function Steam({ p, s = 1, on }: { p: V3; s?: number; on?: { current: boolean } }) {
  const g = useRef<THREE.Group>(null);
  const mat = useMemo(() => [0, 1, 2].map(() => newToon('#ffffff', { opacity: 0.6, e: '#ffffff', ei: 0.3 })), []);
  useFrame((state) => {
    const grp = g.current!;
    grp.visible = on?.current ?? true;
    if (!grp.visible) return;
    grp.children.forEach((child, i) => {
      const u = (state.clock.elapsedTime * 0.45 + i / 3) % 1;
      child.position.set(Math.sin(u * 6 + i) * 0.05, u * 0.45, Math.cos(u * 5 + i) * 0.04);
      child.scale.setScalar(0.5 + u * 0.9);
      mat[i].opacity = 0.55 * (1 - u);
    });
  });
  return (
    <group ref={g} position={p} scale={s}>
      {mat.map((m, i) => (
        <mesh key={i} material={m}>
          <sphereGeometry args={[0.05, 8, 6]} />
        </mesh>
      ))}
    </group>
  );
}

/** Đèn trần. `power()` trả về 0 – 1 mỗi khung hình. */
export function CeilingLamp({
  p,
  power,
  color = '#ffe2b0',
  strength = 8,
  shade = '#ffd166',
  off = [0, -0.3, 0],
  hidden = false,
}: {
  p: V3;
  power: () => number;
  color?: string;
  strength?: number;
  shade?: string;
  /** Vị trí nguồn sáng so với chao đèn (dời ra xa tường để không bị chói một mảng). */
  off?: V3;
  /** Chỉ lấy ánh sáng, không vẽ chao đèn. */
  hidden?: boolean;
}) {
  const light = useRef<THREE.PointLight>(null);
  /** Người xem bấm vào thì ngược với trạng thái đang có; đổi cảnh là trở lại bình thường. */
  const forced = useRef<boolean | null>(null);
  const bulb = useMemo(() => newToon('#fff4d6', { e: color, ei: 0 }), [color]);
  useFrame(() => {
    const k = forced.current === null ? power() : forced.current ? Math.max(1, power()) : 0;
    light.current!.intensity += (k * strength - light.current!.intensity) * 0.08;
    bulb.emissiveIntensity = (light.current!.intensity / strength) * 2.2;
  });
  return (
    <group position={p}>
      {!hidden && (
      <Tap
        hit={{ a: [0.75, 0.55, 0.75], p: [0, -0.02, 0] }}
        sound="enter"
        motion="shake"
        onTap={() => (forced.current = !(forced.current ?? power() > 0.5))}
      >
        <Cyl a={[0.012, 0.012, 0.5]} p={[0, 0.25, 0]} c="#2c2f3a" cast={false} />
        <Cone a={[0.3, 0.24]} p={[0, -0.02, 0]} c={shade} o={O} cast={false} />
        <Ball a={0.09} p={[0, -0.14, 0]} mat={bulb} cast={false} />
      </Tap>
      )}
      <pointLight ref={light} position={off} color={color} intensity={0} distance={14} decay={1.6} />
    </group>
  );
}

export function Rug({ p, r = 1.3, c = '#ffb4a2', c2 = '#ffe5d9' }: { p: V3; r?: number; c?: string; c2?: string }) {
  return (
    <group position={p}>
      <Cyl a={[r, r, 0.03]} p={[0, 0.015, 0]} c={c} seg={32} cast={false} />
      <Cyl a={[r * 0.72, r * 0.72, 0.032]} p={[0, 0.017, 0]} c={c2} seg={32} cast={false} />
      <Cyl a={[r * 0.4, r * 0.4, 0.034]} p={[0, 0.019, 0]} c={c} seg={32} cast={false} />
    </group>
  );
}

const BOOK_COLORS = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5', '#f8961e', '#f1faee'];

/** Kệ treo tường có sách. Mặt kệ hướng +z. */
export function Shelf({ p, r, w = 1.4, items = 7 }: { p: V3; r?: V3; w?: number; items?: number }) {
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <RBox a={[w, 0.05, 0.26, 0.015]} p={[0, 0, 0.13]} c="#c89f72" o={O} />
      {Array.from({ length: items }, (_, i) => {
        const h = 0.22 + ((i * 37) % 10) / 80;
        return (
          <Box
            key={i}
            a={[0.06 + ((i * 13) % 4) / 100, h, 0.18]}
            p={[-w / 2 + 0.12 + i * 0.1, 0.025 + h / 2, 0.13]}
            r={[0, 0, i === items - 1 ? -0.25 : 0]}
            c={BOOK_COLORS[i % BOOK_COLORS.length]}
          />
        );
      })}
    </group>
  );
}

/** Đồng hồ treo tường chạy theo giờ mô phỏng. Mặt hướng +z. */
export function WallClock({ p, r }: { p: V3; r?: V3 }) {
  const hour = useRef<THREE.Group>(null);
  const minute = useRef<THREE.Group>(null);
  useFrame(() => {
    const h = env.secOfDay / 3600;
    hour.current!.rotation.z = -((h % 12) / 12) * Math.PI * 2;
    minute.current!.rotation.z = -(h % 1) * Math.PI * 2;
  });
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <Cyl a={[0.3, 0.3, 0.05]} r={[Math.PI / 2, 0, 0]} c="#2c2f3a" o={O} seg={28} />
      <Cyl a={[0.26, 0.26, 0.052]} r={[Math.PI / 2, 0, 0]} c="#ffffff" seg={28} cast={false} />
      <group ref={hour} position={[0, 0, 0.03]}>
        <Box a={[0.03, 0.15, 0.01]} p={[0, 0.07, 0]} c="#2c2f3a" cast={false} />
      </group>
      <group ref={minute} position={[0, 0, 0.035]}>
        <Box a={[0.02, 0.22, 0.01]} p={[0, 0.1, 0]} c="#e63946" cast={false} />
      </group>
    </group>
  );
}

/** Tranh / bảng vẽ bằng canvas. Mặt hướng +z. `glow`: tự phát sáng (biển neon). */
export function Poster({ p, r, size, draw, frame = '#2c2f3a', glow = false, px = 256 }: { p: V3; r?: V3; size: [number, number]; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; frame?: string; glow?: boolean; px?: number }) {
  const mat = useMemo(() => {
    const tex = canvasTex(px, Math.round((px * size[1]) / size[0]), draw);
    return glow ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }) : toonMat('#ffffff', { map: tex });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <RBox a={[size[0] + 0.08, size[1] + 0.08, 0.04, 0.015]} c={frame} o={O} cast={false} />
      <mesh position={[0, 0, 0.022]} material={mat}>
        <planeGeometry args={size} />
      </mesh>
    </group>
  );
}

/** Laptop mở. Người dùng ngồi phía +z; mặt sau nắp máy (có logo sáng) hướng -z. */
export function Laptop({ p, r, term, c = '#cfd5de' }: { p: V3; r?: V3; term?: Term; c?: string }) {
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <Tap onTap={openTerm}>
        <RBox a={[0.44, 0.022, 0.3, 0.01]} p={[0, 0.011, 0]} c={c} o={0.012} />
        <Box a={[0.36, 0.004, 0.14]} p={[0, 0.024, -0.03]} c="#3a3d48" cast={false} />
        <group position={[0, 0.02, -0.15]} rotation={[-0.3, 0, 0]}>
          <RBox a={[0.44, 0.3, 0.014, 0.008]} p={[0, 0.15, 0]} c={c} o={0.012} />
          {term ? (
            <TermScreen term={term} size={[0.4, 0.26]} p={[0, 0.15, 0.009]} />
          ) : (
            <Box a={[0.4, 0.26, 0.002]} p={[0, 0.15, 0.009]} c="#9bd4ff" e="#9bd4ff" ei={0.8} cast={false} />
          )}
          <Ball a={0.03} p={[0, 0.15, -0.008]} s={[1, 1, 0.2]} c="#ffffff" e="#ffffff" ei={1.6} cast={false} />
        </group>
      </Tap>
    </group>
  );
}

const ledGreen = newToon('#7ee787', { e: '#7ee787', ei: 2 });
const ledAmber = newToon('#ffd866', { e: '#ffd866', ei: 2 });
const ledBlue = newToon('#79c0ff', { e: '#79c0ff', ei: 2 });

/** Đặt một lần trong cảnh để đèn LED nhấp nháy. */
export function Blinker() {
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    ledGreen.emissiveIntensity = Math.sin(t * 9) > -0.3 ? 2.4 : 0.2;
    ledAmber.emissiveIntensity = Math.sin(t * 5.3 + 1) > 0.2 ? 2.4 : 0.2;
    ledBlue.emissiveIntensity = 1.6 + Math.sin(t * 2) * 0.6;
  });
  return null;
}

/** Tủ rack máy chủ với đèn nhấp nháy. Mặt hướng +z. */
export function ServerRack({ p, r, units = 7, w = 0.8 }: { p: V3; r?: V3; units?: number; w?: number }) {
  const h = units * 0.2 + 0.2;
  return (
    <group position={p} rotation={r ?? [0, 0, 0]}>
      <RBox a={[w, h, 0.7, 0.04]} p={[0, h / 2, 0]} c="#2c2f3a" o={O} />
      {Array.from({ length: units }, (_, i) => (
        <group key={i} position={[0, 0.2 + i * 0.2, 0.355]}>
          <Box a={[w - 0.12, 0.15, 0.02]} c="#454a5a" cast={false} />
          <Ball a={0.018} p={[-w / 2 + 0.14, 0.03, 0.012]} mat={i % 3 === 1 ? ledAmber : ledGreen} cast={false} />
          <Ball a={0.018} p={[-w / 2 + 0.2, 0.03, 0.012]} mat={i % 2 ? ledGreen : ledBlue} cast={false} />
          <Box a={[w * 0.4, 0.05, 0.01]} p={[w * 0.15, 0, 0.012]} c="#1d1f28" cast={false} />
        </group>
      ))}
    </group>
  );
}

const HELLO = ['Chào bạn! 👋', 'Hôm nay đẹp trời nhỉ'];

/** Người bấm vào thì vẫy tay và nói một câu theo vai. */
export function Talker({ look, ctl, lines = HELLO }: { look: Look; ctl: CharCtl; lines?: readonly string[] }) {
  return (
    <Tap lines={lines} lift={2.05} onTap={() => (ctl.waveUntil = realNow() + SAY_S * 0.8)}>
      <Character look={look} ctl={ctl} />
    </Tap>
  );
}

/** Nhân vật phụ đứng/ngồi yên một chỗ. */
export function Npc({ look, ctl, p, ry = 0, lines }: { look: Look; ctl: CharCtl; p: V3; ry?: number; lines?: readonly string[] }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Talker look={look} ctl={ctl} lines={lines} />
    </group>
  );
}

/** Bát phở / mì. */
export function Bowl({ p, soup = '#e9b872' }: { p: V3; soup?: string }) {
  return (
    <group position={p}>
      <Cyl a={[0.14, 0.08, 0.09]} p={[0, 0.045, 0]} c="#ffffff" o={0.012} />
      <Cyl a={[0.125, 0.125, 0.01]} p={[0, 0.085, 0]} c={soup} />
      <Ball a={0.035} p={[0.04, 0.09, 0.02]} s={[1, 0.4, 1]} c="#6ab04c" cast={false} />
      <Ball a={0.03} p={[-0.04, 0.09, -0.03]} s={[1.3, 0.4, 0.9]} c="#c0392b" cast={false} />
    </group>
  );
}

export const LED = { green: ledGreen, amber: ledAmber, blue: ledBlue };
