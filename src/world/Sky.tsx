import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useApp } from '../core/clock';
import { env } from '../core/env';
import { fireClock } from '../core/fireworks';
import { lightningAt } from '../core/lightning';
import { lerp, mulberry32 } from '../core/rng';
import type { Scene } from '../config/schedule';
import { stage } from '../core/stage';
import { G, bake } from '../toon/toon';
import { SHADOW_MAP } from '../ui/viewport';

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 top;
uniform vec3 horizon;
varying vec3 vDir;
void main() {
  float h = normalize(vDir).y;
  vec3 c = mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.55));
  if (h < 0.0) c = mix(horizon, horizon * 0.8, clamp(-h * 4.0, 0.0, 1.0));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Cảnh ngoài trời nhưng không phải phố lớn: sương và ánh chớp phủ được cả cảnh. */
const YARDS = new Set<Scene>(['que', 'lake', 'beer', 'lunch']);

/** Tia sét gấp khúc cao 1, chân ở gốc toạ độ, vẽ trên mặt phẳng xy. */
function boltGeometry(seed: number): THREE.BufferGeometry {
  const rng = mulberry32(seed);
  const pos: number[] = [];
  const quad = (ax: number, ay: number, bx: number, by: number, wa: number, wb: number) =>
    pos.push(ax - wa, ay, 0, ax + wa, ay, 0, bx - wb, by, 0, bx - wb, by, 0, ax + wa, ay, 0, bx + wb, by, 0);
  const run = (x: number, y: number, to: number, w: number, lean: number, forks: boolean) => {
    const n = Math.max(3, Math.round((y - to) * 11));
    const step = (y - to) / n;
    for (let i = 0; i < n; i++) {
      const nx = x + (rng() - 0.5) * 0.14 + lean * step;
      const wa = w * (1 - i / n) + 0.0012;
      quad(x, y, nx, y - step, wa, w * (1 - (i + 1) / n) + 0.0012);
      if (forks && i > 1 && rng() < 0.32) run(nx, y - step, Math.max(0.05, y - step - 0.25 - rng() * 0.2), w * 0.45, (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.6), false);
      x = nx;
      y -= step;
    }
  };
  run(0, 1, 0, 0.008, 0, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

const WHITE = new THREE.Color('#ffffff');
const GROUND = new THREE.Color('#9a8f80');
const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Vòm trời, mặt trời, mặt trăng, sao, mây và ánh sáng chung. Đọc mọi thứ từ `env`. */
export function Sky() {
  const { scene, camera } = useThree();
  const overview = useApp((s) => s.overview);
  const dome = useRef<THREE.Mesh>(null);
  const sun = useRef<THREE.Mesh>(null);
  const moon = useRef<THREE.Mesh>(null);
  const stars = useRef<THREE.Points>(null);
  const bolt = useRef<THREE.Mesh>(null);
  const boltGeos = useMemo(() => [3, 14, 25].map(boltGeometry), []);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const dir = useRef<THREE.DirectionalLight>(null);
  const shadowR = useRef(0);

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } },
        vertexShader: VERT,
        fragmentShader: FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  const starGeo = useMemo(() => {
    const rng = mulberry32(99);
    const pos: number[] = [];
    for (let i = 0; i < 700; i++) {
      const a = rng() * Math.PI * 2;
      const y = 0.08 + rng() * 0.92;
      const r = Math.sqrt(1 - y * y);
      pos.push(Math.cos(a) * r * 4000, y * 4000, Math.sin(a) * r * 4000);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }, []);

  const clouds = useMemo(() => {
    const rng = mulberry32(7);
    const geo = bake([
      { g: G.ball(1, 10, 8), c: '#ffffff', p: [0, 0, 0], s: [1.6, 0.8, 1] },
      { g: G.ball(1, 10, 8), c: '#ffffff', p: [1.4, -0.1, 0.2], s: [1.1, 0.6, 0.8] },
      { g: G.ball(1, 10, 8), c: '#ffffff', p: [-1.3, -0.15, -0.1], s: [1.2, 0.6, 0.9] },
      { g: G.ball(1, 10, 8), c: '#ffffff', p: [0.3, 0.45, 0], s: [0.9, 0.6, 0.8] },
    ]);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, toneMapped: false });
    const mesh = new THREE.InstancedMesh(geo, mat, 22);
    mesh.frustumCulled = false;
    const items = Array.from({ length: 22 }, () => ({
      x: -1800 + rng() * 3600,
      y: 190 + rng() * 170,
      z: -1400 + rng() * 2800,
      s: 22 + rng() * 34,
      v: 2 + rng() * 3,
    }));
    return { mesh, mat, items };
  }, []);

  useEffect(() => {
    const fog = new THREE.Fog('#bfe6ff', 100, 600);
    scene.fog = fog;
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useFrame((_, delta) => {
    skyMat.uniforms.top.value.copy(env.skyTop);
    skyMat.uniforms.horizon.value.copy(env.skyHorizon);
    if (env.bolt > 0.01) {
      skyMat.uniforms.top.value.lerp(env.flashColor, env.bolt * 0.4);
      skyMat.uniforms.horizon.value.lerp(env.flashColor, env.bolt * 0.3);
    }
    dome.current!.position.copy(camera.position);
    stars.current!.position.copy(camera.position);
    (stars.current!.material as THREE.PointsMaterial).opacity = env.night * (1 - env.rain * 0.9) * (1 - env.fog);

    const open = stage.scene === 'city' || stage.scene === 'road' || overview;
    const fog = scene.fog as THREE.Fog;
    fog.color.copy(env.skyHorizon);
    fog.near = overview ? 2600 : open ? 130 : 60;
    fog.far = overview ? 7000 : open ? 560 - env.rain * 220 : 400;
    // Sương mù chỉ phủ ngoài trời, trong nhà thì nhìn qua màu cửa sổ.
    if (env.fog > 0.01 && (open || YARDS.has(stage.scene))) {
      fog.near = lerp(fog.near, overview ? 1300 : open ? 10 : 11, env.fog);
      fog.far = lerp(fog.far, overview ? 4600 : open ? 120 : 75, env.fog);
    }

    // Ánh chớp hắt xuống cảnh, trong nhà chỉ thấy nhẹ.
    const flash = env.flash * (open || YARDS.has(stage.scene) ? 0.9 : 0.35);
    hemi.current!.intensity = env.ambient + flash;
    hemi.current!.color.copy(WHITE).lerp(env.skyHorizon, 0.35).lerp(env.flashColor, flash * 0.6);
    hemi.current!.groundColor.copy(GROUND).lerp(env.skyHorizon, 0.3);

    // Vùng đổ bóng bám theo điểm camera đang nhìn.
    const R = overview ? 950 : open ? 80 : 12;
    const light = dir.current!;
    if (R !== shadowR.current) {
      shadowR.current = R;
      const cam = light.shadow.camera;
      cam.left = cam.bottom = -R;
      cam.right = cam.top = R;
      cam.near = 1;
      cam.far = R * 6;
      cam.updateProjectionMatrix();
      light.shadow.normalBias = R * 0.0035;
      light.shadow.bias = -0.0005;
    }
    light.color.copy(env.lightColor);
    light.intensity = env.lightIntensity;
    light.position.copy(stage.focus).addScaledVector(env.lightDir, R * 3);
    light.target.position.copy(stage.focus);
    light.target.updateMatrixWorld();

    sun.current!.visible = env.sunDir.y > -0.06 && env.fog < 0.6 && env.storm < 0.5;
    sun.current!.position.copy(camera.position).addScaledVector(env.sunDir, 3600);
    sun.current!.lookAt(camera.position);
    moon.current!.visible = env.night > 0.4 && env.fog < 0.6 && env.storm < 0.5;
    moon.current!.position.copy(camera.position).addScaledVector(env.lightDir, 3600);
    moon.current!.lookAt(camera.position);

    _c.copy(WHITE).lerp(env.skyHorizon, 0.3 + env.rain * 0.3 + (0.7 - env.rain * 0.3) * env.fog).multiplyScalar((1 - env.night * 0.72 * (1 - env.fog)) * (1 - env.storm * 0.25));
    clouds.mat.color.copy(_c);

    // Tia sét ở xa, lệch sang một bên hướng nhìn để không che mất nhân vật.
    const hit = env.bolt > 0.02 && !overview ? lightningAt(fireClock()) : null;
    bolt.current!.visible = hit !== null;
    if (hit) {
      camera.getWorldDirection(_p);
      const yaw = Math.atan2(_p.x, _p.z) + (hit.strike.side < 0 ? -1 : 1) * (0.12 + Math.abs(hit.strike.side) * 0.42);
      const mesh = bolt.current!;
      mesh.geometry = boltGeos[Math.abs(hit.strike.id) % boltGeos.length];
      mesh.position.set(camera.position.x + Math.sin(yaw) * 3400, camera.position.y - 60, camera.position.z + Math.cos(yaw) * 3400);
      mesh.rotation.y = yaw + Math.PI;
      (mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, env.bolt * 1.6);
    }

    clouds.items.forEach((c, i) => {
      c.x += c.v * Math.min(delta, 0.1);
      if (c.x > 1800) c.x = -1800;
      _m.compose(_p.set(c.x, c.y, c.z), _q, _s.setScalar(c.s));
      clouds.mesh.setMatrixAt(i, _m);
    });
    clouds.mesh.instanceMatrix.needsUpdate = true;
  }, -5);

  return (
    <>
      <mesh ref={dome} material={skyMat} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[4500, 24, 16]} />
      </mesh>
      <points ref={stars} geometry={starGeo} renderOrder={-9} frustumCulled={false}>
        <pointsMaterial color="#ffffff" size={2.4} sizeAttenuation={false} transparent opacity={0} depthWrite={false} fog={false} />
      </points>
      <mesh ref={sun} renderOrder={-9}>
        <circleGeometry args={[190, 32]} />
        <meshBasicMaterial color="#fff3c4" fog={false} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh ref={moon} renderOrder={-9}>
        <circleGeometry args={[120, 32]} />
        <meshBasicMaterial color="#f6f2df" fog={false} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh ref={bolt} geometry={boltGeos[0]} scale={[1000, 1000, 1]} renderOrder={-8} visible={false} frustumCulled={false}>
        <meshBasicMaterial color="#f4f7ff" transparent opacity={0} depthWrite={false} fog={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <primitive object={clouds.mesh} />
      <hemisphereLight ref={hemi} intensity={1.5} />
      <directionalLight ref={dir} castShadow shadow-mapSize={[SHADOW_MAP, SHADOW_MAP]} />
    </>
  );
}
