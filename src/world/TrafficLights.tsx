import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { G, bake, makeInstanced, toonMat, vcMat, type Inst } from '../toon/toon';
import { STOP_LINE } from './agents';
import { ADJ, EDGES, LANE, ROAD_HALF, nodePos } from './roadGraph';
import { isSignalised, signalColor, type SignalColor } from './signals';
import { SIDEWALK } from './walk';

const ON: Record<SignalColor, string> = { red: '#ff2d2d', yellow: '#ffc400', green: '#22e06b' };
const OFF: Record<SignalColor, string> = { red: '#4a1c1c', yellow: '#4a3a10', green: '#12402a' };
const CAR: SignalColor[] = ['red', 'yellow', 'green'];
const WALK: SignalColor[] = ['red', 'green'];

interface Head {
  node: number;
  horiz: boolean;
  /** Các màu có trên cụm đèn: xe có đủ ba màu, người đi bộ chỉ có đỏ và xanh. */
  colors: SignalColor[];
  /** Chỉ số bóng đèn đầu tiên trong InstancedMesh; các màu còn lại nằm ngay sau. */
  first: number;
}

/** Mỗi ngã tư có một cột đèn cho từng hướng xe đi tới, đặt bên phải vạch dừng và quay mặt về phía xe. */
function build() {
  const poles: Inst[] = [];
  const walkBoxes: Inst[] = [];
  /** Vạch dừng và vạch kẻ cho người đi bộ. */
  const marks: Inst[] = [];
  const lamps: Inst[] = [];
  const heads: Head[] = [];
  for (const [node, edges] of ADJ) {
    if (!isSignalised(node)) continue;
    const [x, z] = nodePos(node);
    for (const ei of edges) {
      const e = EDGES[ei];
      const [ox, oz] = nodePos(e.a === node ? e.b : e.a);
      // Hướng xe chạy vào ngã tư và phía bên phải của hướng đó.
      const dx = (x - ox) / e.len;
      const dz = (z - oz) / e.len;
      const rx = -dz;
      const rz = dx;
      const back = ROAD_HALF + 1;
      const px = x - dx * back + rx * (ROAD_HALF + 0.6);
      const pz = z - dz * back + rz * (ROAD_HALF + 0.6);
      const ry = Math.atan2(-dx, -dz);
      poles.push({ p: [px, 0, pz], ry });
      marks.push({ p: [x - dx * STOP_LINE + rx * LANE, 0.07, z - dz * STOP_LINE + rz * LANE], ry, s: [ROAD_HALF - 0.4, 0.02, 0.4] });
      for (let q = -3.5; q <= 3.5; q++) marks.push({ p: [x - dx * SIDEWALK + rx * q * 1.12, 0.07, z - dz * SIDEWALK + rz * q * 1.12], ry, s: [0.55, 0.02, 2] });
      heads.push({ node, horiz: e.horiz, colors: CAR, first: lamps.length });
      for (let i = 0; i < 3; i++) lamps.push({ p: [px - dx * 0.3, 5.3 - i * 0.55, pz - dz * 0.3], s: 0.22 });
      // Hai cụm đèn nhỏ cho người đang băng qua đường về phía góc phố này, mỗi cụm một hướng.
      for (const [fx, fz, horiz] of [
        [dx, dz, e.horiz],
        [-rx, -rz, !e.horiz],
      ] as [number, number, boolean][]) {
        walkBoxes.push({ p: [px + fx * 0.28, 2.75, pz + fz * 0.28], ry: Math.atan2(fx, fz) });
        heads.push({ node, horiz, colors: WALK, first: lamps.length });
        for (let i = 0; i < 2; i++) lamps.push({ p: [px + fx * 0.42, 2.95 - i * 0.4, pz + fz * 0.42], s: 0.16 });
      }
    }
  }
  return { poles, walkBoxes, marks, lamps, heads };
}

export function TrafficLights({ visible }: { visible: boolean }) {
  const built = useMemo(() => {
    const data = build();
    const group = new THREE.Group();
    group.add(
      makeInstanced(
        bake([
          { g: G.cyl(0.12, 0.16, 4.2, 8), c: '#5d6470', p: [0, 2.1, 0] },
          { g: G.box(0.7, 1.9, 0.45), c: '#262834', p: [0, 4.75, 0] },
        ]),
        vcMat,
        data.poles,
      ),
    );
    group.add(makeInstanced(G.box(0.46, 0.92, 0.26), toonMat('#262834'), data.walkBoxes));
    group.add(makeInstanced(G.box(1, 1, 1), toonMat('#f1f1f1'), data.marks, { cast: false }));
    const lamps = new THREE.InstancedMesh(G.ball(1, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), data.lamps.length);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    data.lamps.forEach((l, i) => {
      const s = l.s as number;
      lamps.setMatrixAt(i, m.makeScale(s, s, s).setPosition(...l.p));
    });
    for (const h of data.heads) h.colors.forEach((name, k) => lamps.setColorAt(h.first + k, c.set(OFF[name])));
    lamps.frustumCulled = false;
    group.add(lamps);
    return { group, lamps, heads: data.heads };
  }, []);

  const shown = useRef<(SignalColor | undefined)[]>([]);
  const color = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    if (!visible) return;
    const t = performance.now() / 1000;
    let changed = false;
    built.heads.forEach((h, i) => {
      let now = signalColor(h.node, h.horiz, t);
      // Đèn cho người đi bộ không có màu vàng: hết xanh là đỏ.
      if (now === 'yellow' && h.colors === WALK) now = 'red';
      if (shown.current[i] === now) return;
      shown.current[i] = now;
      changed = true;
      h.colors.forEach((name, k) => built.lamps.setColorAt(h.first + k, color.set(name === now ? ON[name] : OFF[name])));
    });
    if (changed) built.lamps.instanceColor!.needsUpdate = true;
  });

  return <primitive object={built.group} visible={visible} />;
}
