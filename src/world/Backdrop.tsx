import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { useApp } from '../core/clock';
import { env } from '../core/env';
import { mulberry32 } from '../core/rng';
import { isStudio, stage } from '../core/stage';
import { G, bake, gradientMap } from '../toon/toon';

const COUNT = 60;
const DAY = new THREE.Color('#ffffff');
/** Ban đêm mây sẫm lại để sao và trăng nổi lên. */
const NIGHT = new THREE.Color('#59628f');
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/**
 * Biển mây quanh các căn phòng kiểu nhà búp bê. Camera trong nhà luôn nhìn chúc xuống nên không thấy chân trời;
 * mây xếp thành vành phía dưới và phía sau căn phòng, trôi chậm quanh tâm cảnh để phông trời có chiều sâu.
 */
export function Backdrop() {
  const overview = useApp((s) => s.overview);
  const clouds = useMemo(() => {
    const rng = mulberry32(31);
    const geo = bake([
      { g: G.ball(1, 10, 7), c: '#ffffff', p: [0, 0, 0], s: [1.7, 0.85, 1.1] },
      { g: G.ball(1, 10, 7), c: '#ffffff', p: [1.5, -0.12, 0.25], s: [1.15, 0.62, 0.85] },
      { g: G.ball(1, 10, 7), c: '#ffffff', p: [-1.4, -0.18, -0.1], s: [1.25, 0.62, 0.9] },
      { g: G.ball(1, 10, 7), c: '#ffffff', p: [0.35, 0.5, 0], s: [0.95, 0.62, 0.8] },
      { g: G.ball(1, 10, 7), c: '#eaf2fb', p: [0.1, -0.38, 0.1], s: [2.3, 0.4, 1.05] },
    ]);
    const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
    const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const items = Array.from({ length: COUNT }, () => {
      const dist = 40 + rng() * 170;
      return {
        angle: rng() * Math.PI * 2,
        dist,
        // Góc chúc xuống tính từ tâm cảnh: mây càng xa càng nằm thấp, vừa khít vùng camera nhìn thấy.
        drop: Math.tan(0.17 + rng() * rng() * 0.55),
        size: dist * (0.045 + rng() * 0.06),
        spin: (0.004 + rng() * 0.006) * (38 / dist),
        yaw: rng() * Math.PI,
        bob: rng() * 6.28,
      };
    });
    return { mesh, mat, items };
  }, []);

  useFrame((state, delta) => {
    const on = isStudio(stage.scene) && !overview;
    clouds.mesh.visible = on;
    if (!on) return;
    const dt = Math.min(delta, 0.1);
    clouds.mat.color.copy(DAY).lerp(NIGHT, env.night);
    const t = state.clock.elapsedTime;
    clouds.items.forEach((c, i) => {
      c.angle += c.spin * dt;
      _p.set(Math.cos(c.angle) * c.dist, 1 - c.dist * c.drop + Math.sin(t * 0.25 + c.bob) * 0.5, Math.sin(c.angle) * c.dist);
      _q.setFromEuler(_e.set(0, c.yaw - c.angle, 0));
      clouds.mesh.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(c.size)));
    });
    clouds.mesh.instanceMatrix.needsUpdate = true;
  });

  return <primitive object={clouds.mesh} />;
}
