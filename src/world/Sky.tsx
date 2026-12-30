import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { simNow, useApp } from '../core/clock';
import { env } from '../core/env';
import { fireClock } from '../core/fireworks';
import { lightningAt } from '../core/lightning';
import { moonLit, moonPhase } from '../core/moon';
import { hash2, lerp, mulberry32, smoothstep } from '../core/rng';
import type { Scene } from '../config/schedule';
import { isStudio, stage } from '../core/stage';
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
uniform vec3 sunDir;
uniform vec3 sunGlow;
uniform vec3 moonDir;
uniform vec3 moonGlow;
uniform float studio;
uniform vec2 res;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.55));
  if (h < 0.0) c = mix(horizon, horizon * 0.8, clamp(-h * 4.0, 0.0, 1.0));
  // Quầng sáng quanh mặt trời: rộng và ấm lúc bình minh, hoàng hôn.
  float s = max(dot(d, sunDir), 0.0);
  c += sunGlow * (pow(s, 5.0) * 0.3 + pow(s, 40.0) * 0.5) * smoothstep(-0.2, 0.02, h);
  // Cảnh trong nhà không thấy chân trời: phông trời chuyển màu theo chiều dọc màn hình, sáng nhẹ sau căn phòng.
  if (studio > 0.0) {
    vec2 uv = gl_FragCoord.xy / res;
    vec3 g = mix(horizon, top, smoothstep(0.0, 1.0, uv.y) * 0.9);
    g += (1.0 - smoothstep(0.0, 0.7, distance(uv, vec2(0.5, 0.56)))) * 0.06;
    c = mix(c, g, studio);
  }
  float m = max(dot(d, moonDir), 0.0);
  c += moonGlow * (pow(m, 30.0) * 0.3 + pow(m, 420.0) * 0.65);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Nhiễu rất nhẹ để dải màu chuyển không bị sọc.
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
}`;

const STAR_VERT = /* glsl */ `
attribute vec3 seed;
uniform float time;
uniform float px;
uniform float studio;
varying float vTwinkle;
varying float vTint;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vTwinkle = 0.7 + 0.3 * sin(time * (0.7 + seed.x * 1.9) + seed.x * 40.0);
  vTint = seed.z;
  gl_PointSize = px * (1.3 + seed.y * seed.y * 3.2) * (0.8 + 0.2 * vTwinkle);
  // Ngoài phố chỉ vẽ sao phía trên chân trời.
  if (studio < 0.5 && position.y < 320.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const STAR_FRAG = /* glsl */ `
uniform float alpha;
varying float vTwinkle;
varying float vTint;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.12, d);
  vec3 c = mix(vec3(1.0, 0.93, 0.8), vec3(0.8, 0.88, 1.0), vTint);
  gl_FragColor = vec4(c, a * alpha * vTwinkle);
}`;

const UV_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Mặt trăng theo tuần trăng: phần tối chỉ hiện mờ, có vài "biển" trên mặt. */
const MOON_FRAG = /* glsl */ `
uniform float phase;
uniform float alpha;
varying vec2 vUv;
float spot(vec2 p, vec2 at, float r) {
  return 1.0 - smoothstep(r * 0.85, r, distance(p, at));
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float limb = sqrt(max(0.0, 1.0 - p.y * p.y));
  float c = cos(phase * 6.2831853);
  float lit = phase < 0.5 ? smoothstep(-0.04, 0.04, p.x - c * limb) : smoothstep(-0.04, 0.04, -c * limb - p.x);
  float seas = max(max(spot(p, vec2(-0.32, 0.3), 0.26), spot(p, vec2(0.28, -0.12), 0.2)), max(spot(p, vec2(-0.1, -0.45), 0.15), spot(p, vec2(0.36, 0.42), 0.11)));
  vec3 col = mix(vec3(0.965, 0.949, 0.875), vec3(0.86, 0.85, 0.8), seas);
  gl_FragColor = vec4(col, smoothstep(1.0, 0.95, r) * alpha * mix(0.09, 1.0, lit));
  #include <colorspace_fragment>
}`;

/** Vệt sao băng: sáng ở đầu, mờ dần về đuôi. */
const METEOR_FRAG = /* glsl */ `
uniform float alpha;
varying vec2 vUv;
void main() {
  float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
  gl_FragColor = vec4(1.0, 0.97, 0.9, pow(vUv.x, 2.2) * across * alpha);
}`;

/** Cảnh ngoài trời nhưng không phải phố lớn: sương và ánh chớp phủ được cả cảnh. */
const YARDS = new Set<Scene>(['que', 'lake', 'beer', 'lunch']);

/** Bán kính trong và ngoài của dải cầu vồng (trước khi chia tỉ lệ). */
const RAINBOW_IN = 1500;
const RAINBOW_OUT = 1700;
/** Đặt cách ống kính bấy nhiêu, và nhìn từ ống kính thì vòng cung rộng bấy nhiêu radian (bán kính góc). */
const RAINBOW_FAR = 3300;
const RAINBOW_ANGLE = 0.3;
const RAINBOW_SCALE = (Math.tan(RAINBOW_ANGLE) * RAINBOW_FAR) / RAINBOW_OUT;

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

const calmMq = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

/** Cứ bấy nhiêu giây thì có thể có một vệt sao băng, mỗi vệt kéo dài chừng một giây. */
const METEOR_EVERY = 8;
const METEOR_LIFE = 0.9;
const METEOR_CHANCE = 0.45;
const MOON_GLOW = new THREE.Color('#8fa6ff');
/** Trong nhà: trăng nằm ở góc trái phía trên căn phòng, tính theo phần của nửa góc nhìn ngang và dọc. */
const STUDIO_MOON = { yaw: -0.76, pitch: 0.34 };

const WHITE = new THREE.Color('#ffffff');
const GROUND = new THREE.Color('#9a8f80');
const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _u = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Vòm trời, mặt trời, mặt trăng, sao, mây và ánh sáng chung. Đọc mọi thứ từ `env`. */
export function Sky() {
  const { scene, camera, gl } = useThree();
  const overview = useApp((s) => s.overview);
  const dome = useRef<THREE.Mesh>(null);
  const sun = useRef<THREE.Mesh>(null);
  const moon = useRef<THREE.Mesh>(null);
  const stars = useRef<THREE.Points>(null);
  const meteor = useRef<THREE.Mesh>(null);
  const bolt = useRef<THREE.Mesh>(null);
  const rainbow = useRef<THREE.Mesh>(null);
  const boltGeos = useMemo(() => [3, 14, 25].map(boltGeometry), []);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const dir = useRef<THREE.DirectionalLight>(null);
  const shadowR = useRef(0);

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          top: { value: new THREE.Color() },
          horizon: { value: new THREE.Color() },
          sunDir: { value: new THREE.Vector3(0, 1, 0) },
          sunGlow: { value: new THREE.Color(0, 0, 0) },
          moonDir: { value: new THREE.Vector3(0, 1, 0) },
          moonGlow: { value: new THREE.Color(0, 0, 0) },
          studio: { value: 0 },
          res: { value: new THREE.Vector2(1, 1) },
        },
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
    const seed: number[] = [];
    // 700 ngôi phía trên chân trời, thêm 520 ngôi phía dưới cho phông trời của các căn phòng.
    for (let i = 0; i < 1220; i++) {
      const a = rng() * Math.PI * 2;
      const y = i < 700 ? 0.08 + rng() * 0.92 : 0.08 - rng() * 0.9;
      const r = Math.sqrt(1 - y * y);
      pos.push(Math.cos(a) * r * 4000, y * 4000, Math.sin(a) * r * 4000);
      seed.push(rng(), rng(), rng());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 3));
    return g;
  }, []);

  const starMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 }, px: { value: 1 }, alpha: { value: 0 }, studio: { value: 0 } },
        vertexShader: STAR_VERT,
        fragmentShader: STAR_FRAG,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  const moonMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { phase: { value: 0.5 }, alpha: { value: 0 } },
        vertexShader: UV_VERT,
        fragmentShader: MOON_FRAG,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  const meteorMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { alpha: { value: 0 } },
        vertexShader: UV_VERT,
        fragmentShader: METEOR_FRAG,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [],
  );

  const rainbowMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { alpha: { value: 0 }, floor: { value: -1e6 } },
        vertexShader: /* glsl */ `
          varying vec2 vPos;
          void main() {
            vPos = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float alpha;
          uniform float floor;
          varying vec2 vPos;
          vec3 band(float t) {
            // Từ trong ra ngoài: tím, chàm, lam, lục, vàng, cam, đỏ.
            vec3 c = vec3(0.56, 0.36, 0.86);
            c = mix(c, vec3(0.30, 0.45, 0.95), smoothstep(0.10, 0.20, t));
            c = mix(c, vec3(0.25, 0.75, 0.95), smoothstep(0.24, 0.34, t));
            c = mix(c, vec3(0.35, 0.85, 0.45), smoothstep(0.38, 0.48, t));
            c = mix(c, vec3(1.00, 0.90, 0.30), smoothstep(0.52, 0.62, t));
            c = mix(c, vec3(1.00, 0.62, 0.22), smoothstep(0.66, 0.76, t));
            c = mix(c, vec3(0.96, 0.30, 0.28), smoothstep(0.80, 0.90, t));
            return c;
          }
          void main() {
            float r = length(vPos);
            float t = (r - ${RAINBOW_IN.toFixed(1)}) / ${(RAINBOW_OUT - RAINBOW_IN).toFixed(1)};
            float edge = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.92, 1.0, t));
            // Hai chân cầu vồng mờ dần khi xuống tới đường chân trời.
            float foot = smoothstep(0.02, 0.3, vPos.y / ${RAINBOW_OUT.toFixed(1)}) * smoothstep(floor, floor + 260.0, vPos.y);
            gl_FragColor = vec4(band(t), alpha * edge * foot);
          }
        `,
        transparent: true,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    [],
  );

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

  useFrame((state, delta) => {
    const studio = isStudio(stage.scene) && !overview;
    // Trời quang tới đâu: mưa, sương, giông đều che bớt nắng, trăng và sao.
    const clear = (1 - env.fog) * (1 - env.storm) * (1 - env.rain * 0.85);
    const sky = skyMat.uniforms;
    sky.studio.value = studio ? 1 : 0;
    gl.getDrawingBufferSize(sky.res.value);
    sky.sunDir.value.copy(env.sunDir);
    const lowSun = 1 - smoothstep(0.08, 0.6, env.alt);
    sky.sunGlow.value.copy(env.lightColor).multiplyScalar((0.28 + 0.62 * lowSun) * clear * smoothstep(-0.12, 0.03, env.alt));
    skyMat.uniforms.top.value.copy(env.skyTop);
    skyMat.uniforms.horizon.value.copy(env.skyHorizon);
    if (env.bolt > 0.01) {
      skyMat.uniforms.top.value.lerp(env.flashColor, env.bolt * 0.4);
      skyMat.uniforms.horizon.value.lerp(env.flashColor, env.bolt * 0.3);
    }
    dome.current!.position.copy(camera.position);
    stars.current!.position.copy(camera.position);
    const starAlpha = env.night * (1 - env.rain * 0.9) * (1 - env.fog);
    stars.current!.visible = starAlpha > 0.01;
    starMat.uniforms.alpha.value = starAlpha;
    starMat.uniforms.time.value = state.clock.elapsedTime;
    starMat.uniforms.px.value = gl.getPixelRatio();
    starMat.uniforms.studio.value = studio ? 1 : 0;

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
    // Bụi mịn: ngoài phố nhìn xa thấy đục dần, không dày như sương.
    if (env.haze > 0.01 && (open || YARDS.has(stage.scene))) {
      fog.near = lerp(fog.near, overview ? 1500 : open ? 40 : 30, env.haze);
      fog.far = lerp(fog.far, overview ? 5200 : open ? 300 : 210, env.haze);
    }

    // Cầu vồng: ngoài đời nó mọc đối diện mặt trời; ở đây đặt chếch trước ống kính, lệch về phía xa mặt trời, để góc máy nào cũng thấy.
    // Đỉnh vòng cung nằm ngay dưới mép trên khung hình, phần dưới đường chân trời thì mờ đi (trừ các căn phòng lơ lửng giữa trời).
    const arc = env.rainbow * (1 - env.night) * (overview ? 0 : 1);
    rainbow.current!.visible = arc > 0.02;
    if (arc > 0.02) {
      camera.getWorldDirection(_p);
      const pitch = Math.asin(Math.max(-1, Math.min(1, _p.y)));
      const side = _p.x * -env.sunDir.z - _p.z * -env.sunDir.x >= 0 ? -1 : 1;
      // Ngoài phố chỉ thấy trời ở cuối đường nên đặt ngay chính giữa; các căn phòng giữa trời thì lệch sang một bên cho đỡ che cảnh.
      const yaw = Math.atan2(_p.x, _p.z) + (studio ? side * 0.22 : 0);
      const half = (((camera as THREE.PerspectiveCamera).fov ?? 45) * Math.PI) / 360;
      const apex = Math.min(0.24, pitch + half - (studio ? 0.035 : 0.015));
      const lift = Math.tan(Math.max(studio ? -0.6 : 0.05, apex) - RAINBOW_ANGLE) * RAINBOW_FAR;
      const mesh = rainbow.current!;
      mesh.position.set(camera.position.x + Math.sin(yaw) * RAINBOW_FAR, camera.position.y + lift, camera.position.z + Math.cos(yaw) * RAINBOW_FAR);
      mesh.rotation.y = yaw + Math.PI;
      rainbowMat.uniforms.alpha.value = arc * 0.78;
      // Đường chân trời tính theo toạ độ của vòng cung (đã chia tỉ lệ).
      rainbowMat.uniforms.floor.value = studio ? -1e6 : -lift / RAINBOW_SCALE;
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
    // Mặt trăng: ngoài phố đi theo vòng cung trên trời, trong nhà treo ở góc trái phía sau căn phòng.
    const cam = camera as THREE.PerspectiveCamera;
    const moonDir = sky.moonDir.value;
    if (studio) {
      _f.copy(stage.focus).sub(stage.camPos).normalize();
      _r.crossVectors(_f, UP).normalize();
      _u.crossVectors(_r, _f);
      const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
      moonDir.copy(_f).addScaledVector(_r, STUDIO_MOON.yaw * tanV * cam.aspect).addScaledVector(_u, STUDIO_MOON.pitch * tanV).normalize();
    } else moonDir.copy(env.moonDir);
    const phase = moonPhase(simNow());
    const moonAlpha = smoothstep(0.35, 0.8, env.night) * clear;
    moon.current!.visible = moonAlpha > 0.01;
    moon.current!.position.copy(camera.position).addScaledVector(moonDir, 3600);
    moon.current!.lookAt(camera.position);
    // Trăng lưỡi liềm ở vĩ độ Hà Nội nằm nghiêng như con thuyền.
    moon.current!.rotateZ(-0.5);
    moonMat.uniforms.phase.value = phase;
    moonMat.uniforms.alpha.value = moonAlpha;
    sky.moonGlow.value.copy(MOON_GLOW).multiplyScalar(moonAlpha * (0.25 + 0.75 * moonLit(phase)) * 0.6);

    // Sao băng: thỉnh thoảng một vệt ngang qua phần trên màn hình trong đêm quang.
    const now = state.clock.elapsedTime;
    const slot = Math.floor(now / METEOR_EVERY);
    const life = (now - slot * METEOR_EVERY) / METEOR_LIFE;
    const shooting = life < 1 && starAlpha > 0.6 && !overview && !calmMq?.matches && hash2(slot, 91) < METEOR_CHANCE;
    meteor.current!.visible = shooting;
    if (shooting) {
      const side = hash2(slot, 3) < 0.5 ? -1 : 1;
      const angle = -(0.3 + hash2(slot, 4) * 0.5);
      const nx = lerp(-0.75, 0.75, hash2(slot, 1)) + side * Math.cos(angle) * life * 0.3;
      const ny = lerp(studio ? 0.2 : 0.5, 0.92, hash2(slot, 2)) + Math.sin(angle) * life * 0.3;
      _p.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
      const mesh = meteor.current!;
      mesh.position.copy(camera.position).addScaledVector(_p, 3500);
      mesh.quaternion.copy(camera.quaternion);
      mesh.rotateZ(side > 0 ? angle : Math.PI - angle);
      mesh.scale.set(260 + hash2(slot, 5) * 160, 7, 1);
      meteorMat.uniforms.alpha.value = Math.sin(Math.PI * life);
    }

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
      <points ref={stars} geometry={starGeo} material={starMat} renderOrder={-9} frustumCulled={false} />
      <mesh ref={sun} renderOrder={-9}>
        <circleGeometry args={[190, 32]} />
        <meshBasicMaterial color="#fff3c4" fog={false} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh ref={moon} material={moonMat} renderOrder={-9} frustumCulled={false}>
        <planeGeometry args={[340, 340]} />
      </mesh>
      <mesh ref={meteor} material={meteorMat} renderOrder={-8} visible={false} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={bolt} geometry={boltGeos[0]} scale={[1000, 1000, 1]} renderOrder={-8} visible={false} frustumCulled={false}>
        <meshBasicMaterial color="#f4f7ff" transparent opacity={0} depthWrite={false} fog={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={rainbow} material={rainbowMat} scale={RAINBOW_SCALE} renderOrder={-8} visible={false} frustumCulled={false}>
        <ringGeometry args={[RAINBOW_IN, RAINBOW_OUT, 72, 1, 0, Math.PI]} />
      </mesh>
      <primitive object={clouds.mesh} />
      <hemisphereLight ref={hemi} intensity={1.5} />
      <directionalLight ref={dir} castShadow shadow-mapSize={[SHADOW_MAP, SHADOW_MAP]} />
    </>
  );
}
