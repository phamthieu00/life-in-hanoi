import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { MeshBasicMaterial, Shape, ShapeGeometry, type Group } from 'three';
import { realNow } from '../core/reactions';
import { hash2 } from '../core/rng';
import { Tap } from '../sets/Tap';
import { Ball, Cap, Cone, Cyl, type V3 } from '../toon/toon';

const COAT = { cat: { fur: '#f4a259', belly: '#fff3e0' }, dog: { fur: '#d9a35c', belly: '#fbe6c6' } };
const LINES = { cat: ['Meo~', 'Meo? 🐟', 'Grừ… grừ…'], dog: ['Gâu gâu!', 'Vẫy đuôi 🐾', 'Gâu! 🦴'] };
/** Bấm vào thì thức chừng này giây. */
const AWAKE_S = 7;
const PERIOD = 48;
const WALK = 7;

const heartMat = new MeshBasicMaterial({ color: '#ff5d8f', toneMapped: false });
const heartGeo = (() => {
  const s = new Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.95, 0.15, -0.5, 0.75, 0, 0.3);
  s.bezierCurveTo(0.5, 0.75, 0.95, 0.15, 0, -0.5);
  return new ShapeGeometry(s, 8);
})();
const HEART_S = 1.6;

/** Vài trái tim bay lên từ lúc `since.current`. */
function Hearts({ since }: { since: { current: number } }) {
  const g = useRef<Group>(null);
  useFrame((state) => {
    const age = realNow() - since.current;
    const grp = g.current!;
    grp.visible = age < HEART_S + 0.4;
    if (!grp.visible) return;
    grp.children.forEach((h, i) => {
      const u = (age - i * 0.1) / HEART_S;
      h.visible = u > 0 && u < 1;
      h.position.set(Math.sin(i * 2.4 + u * 5) * 0.14 + (i - 2) * 0.05, 0.4 + u * 0.7, 0.1 + Math.cos(i * 2.4) * 0.1);
      h.scale.setScalar(0.13 * Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.05)));
      h.quaternion.copy(grp.parent!.getWorldQuaternion(h.quaternion).invert()).multiply(state.camera.quaternion);
    });
  });
  return (
    <group ref={g} visible={false}>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} geometry={heartGeo} material={heartMat} dispose={null} />
      ))}
    </group>
  );
}

/** Mèo cam (hoặc chó vàng) đi loanh quanh giữa các điểm, thỉnh thoảng ngủ. Khi `petting.current` thì chạy tới `petSpot`. */
export function Cat({ spots, petSpot, petting, kind = 'cat' }: { spots: V3[]; petSpot: V3; petting: { current: boolean }; kind?: 'cat' | 'dog' }) {
  const { fur: FUR, belly: BELLY } = COAT[kind];
  const dog = kind === 'dog';
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const headG = useRef<Group>(null);
  const tail = useRef<Group>(null);
  const eyes = useRef<Group>(null);
  const legs = useRef<Group>(null);
  const tappedAt = useRef(-1e9);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const idx = Math.floor(t / PERIOD);
    const u = t - idx * PERIOD;
    const from = spots[Math.floor(hash2(idx - 1, 91) * spots.length)];
    const to = spots[Math.floor(hash2(idx, 91) * spots.length)];
    const g = root.current!;
    let walking = false;
    let sleeping = false;

    if (petting.current) {
      const dx = petSpot[0] - g.position.x;
      const dz = petSpot[2] - g.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.08) {
        walking = true;
        g.position.x += (dx / d) * Math.min(d, 0.025);
        g.position.z += (dz / d) * Math.min(d, 0.025);
        g.rotation.y = Math.atan2(dx, dz);
      } else {
        g.rotation.y += (Math.PI / 2 - g.rotation.y) * 0.1;
      }
    } else if (u < WALK && from !== to) {
      walking = true;
      const e = u / WALK;
      const s = e * e * (3 - 2 * e);
      g.position.set(from[0] + (to[0] - from[0]) * s, 0, from[2] + (to[2] - from[2]) * s);
      g.rotation.y = Math.atan2(to[0] - from[0], to[2] - from[2]);
    } else {
      g.position.set(to[0], to[1], to[2]);
      sleeping = hash2(idx, 17) < 0.45 && u > WALK + 3;
    }

    const cuddled = realNow() - tappedAt.current < AWAKE_S;
    if (cuddled) sleeping = false;

    const squash = sleeping ? 0.72 : 1;
    body.current!.scale.y += (squash - body.current!.scale.y) * 0.1;
    headG.current!.position.y += ((sleeping ? 0.17 : 0.29) - headG.current!.position.y) * 0.1;
    headG.current!.rotation.z = sleeping ? 0.25 : Math.sin(t * 0.8) * 0.12;
    eyes.current!.scale.y = sleeping || (t * 0.31) % 1 < 0.04 ? 0.12 : 1;
    tail.current!.rotation.z = Math.sin(t * (petting.current || cuddled ? 9 : walking ? 5 : 1.6)) * (sleeping ? 0.08 : 0.45);
    legs.current!.rotation.x = walking ? Math.sin(t * 16) * 0.35 : 0;
    legs.current!.visible = !sleeping;
  });

  return (
    <group ref={root} position={spots[0]} scale={dog ? 1.55 : 1}>
      <Tap hit={{ a: [0.42, 0.55, 0.75], p: [0, 0.25, 0] }} lines={LINES[kind]} lift={0.95} sound={dog ? 'bark' : 'meow'} motion="hop" onTap={() => (tappedAt.current = realNow())}>
        <group ref={body}>
          <Cap a={[0.115, 0.22]} p={[0, 0.18, 0]} r={[Math.PI / 2, 0, 0]} c={FUR} o={0.014} />
          <Ball a={0.09} p={[0, 0.13, 0.03]} s={[1, 0.6, 1.6]} c={BELLY} cast={false} />
        </group>
        <group ref={legs}>
          {[
            [0.07, 0.13],
            [-0.07, 0.13],
            [0.07, -0.13],
            [-0.07, -0.13],
          ].map(([x, z], i) => (
            <Cyl key={i} a={[0.032, 0.036, 0.13]} p={[x, 0.065, z]} c={i < 2 ? BELLY : FUR} />
          ))}
        </group>
        <group ref={headG} position={[0, 0.29, 0.2]}>
          <Ball a={0.125} s={[1.08, 0.95, 0.95]} c={FUR} o={0.014} />
          {dog ? (
            <>
              <Ball a={0.05} p={[0.115, 0.035, -0.01]} s={[0.5, 1.3, 0.9]} r={[0, 0, 0.35]} c="#a8743a" />
              <Ball a={0.05} p={[-0.115, 0.035, -0.01]} s={[0.5, 1.3, 0.9]} r={[0, 0, -0.35]} c="#a8743a" />
              <Ball a={0.058} p={[0, -0.03, 0.115]} s={[1, 0.8, 1.25]} c={BELLY} o={0.01} cast={false} />
              <Ball a={0.022} p={[0, 0, 0.18]} c="#2b2431" cast={false} />
            </>
          ) : (
            <>
              <Cone a={[0.045, 0.085]} p={[0.07, 0.115, 0]} r={[0, 0, -0.25]} c={FUR} seg={4} />
              <Cone a={[0.045, 0.085]} p={[-0.07, 0.115, 0]} r={[0, 0, 0.25]} c={FUR} seg={4} />
              <Ball a={0.05} p={[0, -0.03, 0.09]} s={[1.3, 0.8, 0.7]} c={BELLY} cast={false} />
              <Ball a={0.014} p={[0, -0.012, 0.125]} c="#ff8fa3" cast={false} />
            </>
          )}
          <group ref={eyes}>
            <Ball a={0.02} p={[0.05, 0.02, 0.108]} s={[1, 1.3, 0.5]} c="#1d1a26" cast={false} />
            <Ball a={0.02} p={[-0.05, 0.02, 0.108]} s={[1, 1.3, 0.5]} c="#1d1a26" cast={false} />
          </group>
        </group>
        <group ref={tail} position={[0, 0.2, -0.2]}>
          <Cap a={[0.028, 0.2]} p={[0, 0.1, -0.05]} r={[-0.5, 0, 0]} c={FUR} />
          <Ball a={0.034} p={[0, 0.22, -0.11]} c={BELLY} cast={false} />
        </group>
      </Tap>
      <Hearts since={tappedAt} />
    </group>
  );
}
