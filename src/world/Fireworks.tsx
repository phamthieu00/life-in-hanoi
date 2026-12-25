import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { FIRE_COLORS, RISE, SHELLS, fireClock, shellAt, shellColor } from '../core/fireworks';
import { hash2, mulberry32 } from '../core/rng';
import { canvasTex, type V3 } from '../toon/toon';

/** Đốm sáng tròn mờ dần ra mép, dùng cho pháo hoa và các quầng sáng. */
export const glowTex = (() => {
  let tex: THREE.CanvasTexture | null = null;
  return () => {
    tex ??= canvasTex(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    return tex;
  };
})();

const SPARKS = 120;

/**
 * Vài chùm pháo hoa nổ so le quanh điểm `p`. Mỗi quả: vệt bay lên rồi bung thành cầu tia sáng, rơi dần và tắt.
 * Khi `s` = 1, chùm pháo cao 72 – 122 và rộng cỡ Hồ Gươm; `s` thu nhỏ lại, `point` là cỡ hạt tính bằng px.
 * Mỗi tia vẽ bằng hai hạt (đầu và đuôi) cho có vệt; thêm một quầng sáng ở tâm lúc vừa nổ.
 */
export function Fireworks({ p, s = 1, point = 8 }: { p: V3; s?: V3 | number; point?: number }) {
  const dpr = useThree((s) => s.viewport.dpr);
  const sim = useMemo(() => {
    const rng = mulberry32(2027);
    const dirs = new Float32Array(SPARKS * 3);
    for (let i = 0; i < SPARKS; i++) {
      const y = rng() * 2 - 1;
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(1 - y * y);
      // Phần lớn tia nằm trên mặt cầu, một ít nằm bên trong cho chùm pháo đỡ rỗng.
      const k = i % 4 === 0 ? 0.45 + rng() * 0.3 : 0.9 + rng() * 0.1;
      dirs[i * 3] = Math.cos(a) * r * k;
      dirs[i * 3 + 1] = y * k;
      dirs[i * 3 + 2] = Math.sin(a) * r * k;
    }
    const n = SHELLS * SPARKS * 2;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const colors = Object.fromEntries(FIRE_COLORS.map((c) => [c, new THREE.Color(c)]));
    const mat = new THREE.PointsMaterial({
      size: 8,
      sizeAttenuation: false,
      map: glowTex(),
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    const flashes = new THREE.Group();
    for (let s = 0; s < SHELLS; s++) {
      const flash = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowTex(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }),
      );
      flashes.add(flash);
    }
    return { dirs, pos, col, geo, colors, mat, flashes };
  }, []);
  useEffect(
    () => () => {
      sim.geo.dispose();
      sim.mat.dispose();
      for (const f of sim.flashes.children) (f as THREE.Sprite).material.dispose();
    },
    [sim],
  );
  useFrame(() => {
    sim.mat.size = point * dpr;
    const t = fireClock();
    const { dirs, pos, col, colors } = sim;
    for (let s = 0; s < SHELLS; s++) {
      const { cycle, u, age: a, life } = shellAt(s, t);
      const cx = (hash2(cycle, s * 7 + 1) - 0.5) * 200;
      const cz = (hash2(cycle, s * 7 + 2) - 0.5) * 280;
      const top = 72 + hash2(cycle, s * 7 + 3) * 50;
      const size = 44 + hash2(cycle, s * 7 + 4) * 22;
      const color = colors[shellColor(s, cycle)];
      const second = colors[FIRE_COLORS[Math.floor(hash2(cycle, s * 7 + 6) * FIRE_COLORS.length)]];
      const flash = sim.flashes.children[s] as THREE.Sprite;
      const fade = a < 0 ? 0 : Math.max(0, 1 - a / life);
      flash.position.set(cx, top, cz);
      flash.scale.setScalar(size * (1.4 + Math.min(1, Math.max(0, a) * 3) * 1.4));
      flash.material.color.copy(color);
      flash.material.opacity = a < 0 ? 0 : fade * fade * fade * 0.3;
      for (let i = 0; i < SPARKS; i++) {
        const o = (s * SPARKS + i) * 6;
        if (a < 0) {
          // Vệt bay lên: vài hạt đầu xếp thành đuôi, số còn lại tắt.
          const f = u / RISE;
          const y = top * (1 - (1 - f) * (1 - f));
          const tail = i < 5 ? 1 - i / 5 : 0;
          for (let h = 0; h < 2; h++) {
            const q = o + h * 3;
            pos[q] = cx;
            pos[q + 1] = Math.max(0, y - (i * 2 + h) * 2.4);
            pos[q + 2] = cz;
            col[q] = tail;
            col[q + 1] = tail * 0.85;
            col[q + 2] = tail * 0.55;
          }
          continue;
        }
        const c = i % 4 === 0 ? second : color;
        const twinkle = 0.75 + 0.25 * Math.sin(t * 24 + i * 1.7);
        for (let h = 0; h < 2; h++) {
          // Hạt thứ hai là vị trí của tia cách đây một chút, mờ hơn, tạo thành vệt.
          const ah = Math.max(0, a - h * 0.09);
          const reach = size * (1 - Math.exp(-ah * 2.6));
          const b = fade * fade * twinkle * (h ? 0.5 : 1);
          const q = o + h * 3;
          pos[q] = cx + dirs[i * 3] * reach;
          pos[q + 1] = top + dirs[i * 3 + 1] * reach - 8 * ah * ah;
          pos[q + 2] = cz + dirs[i * 3 + 2] * reach;
          col[q] = c.r * b;
          col[q + 1] = c.g * b;
          col[q + 2] = c.b * b;
        }
      }
    }
    sim.geo.attributes.position.needsUpdate = true;
    sim.geo.attributes.color.needsUpdate = true;
  });
  return (
    <group position={p} scale={s}>
      <points geometry={sim.geo} material={sim.mat} frustumCulled={false} renderOrder={5} dispose={null} />
      <primitive object={sim.flashes} />
    </group>
  );
}
