import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { NPC_LOOKS, makeCtl } from '../character/Character';
import { Motorbike } from '../character/Motorbike';
import { useApp } from '../core/clock';
import { env } from '../core/env';
import { hash2, pick } from '../core/rng';
import { stage } from '../core/stage';
import { Ball, Box, Cone, Cyl, G, RBox, bake, canvasTex, makeInstanced, toonMat, vcMat, type Inst } from '../toon/toon';
import { HOUSE_TINTS, UNIT_BOX, boxMats, makeFacade, treeGeos } from '../world/City';
import { PULL_IN, RIDE_X, TRIP_KM, houseChance, karstChance, regionAt } from '../world/highway';
import { TINTS, busGeos, carGeos, scooterGeos } from '../world/vehicles';
import { CeilingLamp, Npc, O, Poster, Stool } from './common';
import { arecaGeo, buffaloGeo, egretsGeo, farmerGeo, fieldTex, hayGeo, karstGeo } from './country';
import { starGeo, useSeason } from './Seasonal';
import { makeStrip, type Strip } from './strip';

/** Nửa bề rộng mặt đường nhựa. */
const HALF = 4.8;
const ROAD_TILE = 12;
const FIELD_TILE = 26;
/** Chừa chỗ hai bên quán nước cho nhà và cây khỏi đè lên. */
const REST_CLEAR = 13;

interface Trip {
  length: number;
  rest: number;
  toQue: boolean;
}

const sideOf = (j: number): 1 | -1 => (j % 2 ? 1 : -1);
const nearRest = (z: number, t: Trip) => Math.abs(z - t.rest) < REST_CLEAR;

function buildStrips() {
  const facades: THREE.MeshToonMaterial[] = [];
  const strips: Strip<Trip>[] = [];
  const add = (strip: Strip<Trip>) => {
    strips.push(strip);
    return strip;
  };

  // Nhà ống hai bên: dày đặc lúc mới ra khỏi Hà Nội, sau đó thưa dần còn lác đác.
  const HOUSE_GAP = 6.4;
  [2, 3, 3].forEach((floors, v) => {
    const mats = boxMats(makeFacade(floors, 300 + v)) as THREE.MeshToonMaterial[];
    facades.push(mats[4]);
    add(
      makeStrip<Trip>({
        geo: UNIT_BOX,
        mat: mats,
        gap: HOUSE_GAP,
        ahead: 330,
        place: (k, j, t) => {
          const sg = sideOf(j);
          const h = hash2(k * 2 + j, 401);
          if (Math.floor(hash2(k * 2 + j, 409) * 3) !== v) return null;
          const z = k * HOUSE_GAP;
          if (h > houseChance(regionAt(z / t.length, t.toQue)) || (sg < 0 && nearRest(z, t))) return null;
          const depth = 9 + h * 4;
          return { p: [sg * (12.5 + depth / 2), 0, 0], ry: (-sg * Math.PI) / 2, s: [5.6, floors * 3 * (0.95 + h * 0.12), depth], c: pick(HOUSE_TINTS, hash2(k * 2 + j, 419)) };
        },
      }),
    );
  });

  // Cây ven đường.
  const { trunk, crown } = treeGeos();
  const TREE_GAP = 15;
  const tree = (k: number, j: number, t: Trip): Inst | null => {
    const h = hash2(k * 2 + j, 431);
    const z = k * TREE_GAP;
    if (h > 0.62 || (j % 2 === 0 && nearRest(z, t))) return null;
    const s = 0.75 + hash2(k * 2 + j, 433) * 0.5;
    return { p: [sideOf(j) * (9.3 + h), 0, h * 5], ry: h * 40, s, c: pick(['#5fb85a', '#4ea651', '#74c365', '#3f9b54'], hash2(k * 2 + j, 439)) };
  };
  add(makeStrip<Trip>({ geo: trunk, mat: toonMat('#8a623f'), gap: TREE_GAP, place: (k, j, t) => { const it = tree(k, j, t); return it && { ...it, c: undefined }; } }));
  add(makeStrip<Trip>({ geo: crown, mat: vcMat, gap: TREE_GAP, place: tree }));

  // Cột điện một bên đường, dây nối thẳng tới cột sau.
  const POLE_GAP = 38;
  const wires = [-0.8, 0, 0.8].map((x) => ({ g: G.box(0.03, 0.03, POLE_GAP), c: '#23242c', p: [x, 7.35, POLE_GAP / 2] as [number, number, number] }));
  add(
    makeStrip<Trip>({
      geo: bake([{ g: G.cyl(0.13, 0.2, 7.8, 7), c: '#9a9ea6', p: [0, 3.9, 0] }, { g: G.box(2, 0.12, 0.12), c: '#6b717c', p: [0, 7.3, 0] }, ...wires]),
      mat: vcMat,
      gap: POLE_GAP,
      per: 1,
      cast: false,
      place: () => ({ p: [7.6, 0, 0] }),
    }),
  );

  // Đồ vật ngoài ruộng: trâu, người làm đồng, đống rơm, đàn cò, hàng cau trước nhà ai đó.
  const field = (geo: THREE.BufferGeometry, gap: number, salt: number, chance: number, near: number, far: number, size: [number, number]) =>
    add(
      makeStrip<Trip>({
        geo,
        mat: vcMat,
        gap,
        cast: false,
        place: (k, j, t) => {
          const id = k * 2 + j;
          if (hash2(id, salt) > chance || regionAt((k * gap) / t.length, t.toQue) < 0.2) return null;
          const s = size[0] + hash2(id, salt + 1) * (size[1] - size[0]);
          return { p: [sideOf(j) * (near + hash2(id, salt + 2) * (far - near)), 0, hash2(id, salt + 3) * gap], ry: hash2(id, salt + 4) * 6.28, s };
        },
      }),
    );
  field(buffaloGeo(), 60, 443, 0.4, 18, 48, [1, 1.25]);
  field(farmerGeo(), 34, 449, 0.45, 16, 44, [1, 1.15]);
  field(hayGeo(), 75, 457, 0.35, 20, 60, [0.9, 1.4]);
  field(egretsGeo(), 52, 461, 0.5, 15, 38, [1, 1.3]);
  field(arecaGeo(), 46, 463, 0.45, 26, 70, [1, 1.35]);

  // Núi đá vôi mọc dần lên khi vào đất Ninh Bình.
  const KARST_GAP = 52;
  [0, 1, 2].forEach((v) =>
    add(
      makeStrip<Trip>({
        geo: karstGeo(20 + v),
        mat: vcMat,
        gap: KARST_GAP,
        per: 4,
        ahead: 540,
        cast: false,
        place: (k, j, t) => {
          const id = k * 4 + j;
          if (Math.floor(hash2(id, 467) * 3) !== v) return null;
          if (hash2(id, 479) > karstChance(regionAt((k * KARST_GAP) / t.length, t.toQue))) return null;
          const back = j > 1 ? 80 : 0;
          const w = 15 + hash2(id, 487) * 15;
          return { p: [sideOf(j) * (74 + back + hash2(id, 491) * 60), -1, hash2(id, 499) * KARST_GAP], ry: hash2(id, 503) * 6.28, s: [w, w * (0.75 + hash2(id, 509) * 0.75), w] };
        },
      }),
    ),
  );

  // Cờ đỏ treo trước nhà dịp Tết.
  const flags = add(
    makeStrip<Trip>({
      geo: bake([
        { g: G.cyl(0.035, 0.035, 3.2, 5), c: '#d9d2c3', p: [0, 1.6, 0] },
        { g: G.box(0.03, 0.86, 1.3), c: '#da251d', p: [0, 2.7, -0.68] },
        { g: starGeo(), c: '#ffde00', p: [0, 2.7, -0.68], r: [0, Math.PI / 2, 0], s: [0.25, 0.25, 0.1] },
      ]),
      mat: vcMat,
      gap: 13,
      cast: false,
      place: (k, j, t) => {
        const h = hash2(k * 2 + j, 521);
        if (h > 0.25 + 0.7 * houseChance(regionAt((k * 13) / t.length, t.toQue))) return null;
        return { p: [sideOf(j) * 11.4, 0, h * 6], ry: h * 0.6 };
      },
    }),
  );

  const group = new THREE.Group();
  for (const s of strips) group.add(s.mesh);
  return { group, strips, facades, flags };
}

/** Một làn xe: mọi chiếc trong làn cùng tốc độ nên không bao giờ đâm vào nhau. */
interface Lane {
  meshes: THREE.InstancedMesh[];
  z: number[];
  x: number;
  dir: 1 | -1;
  v: number;
  scale: number;
}

const FAR_BACK = -140;
const SPAN = 540;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function buildLanes(): Lane[] {
  const lane = (geos: THREE.BufferGeometry[], n: number, x: number, dir: 1 | -1, v: number, scale: number, seed: number): Lane => {
    const meshes = geos.map((geo, g) => {
      const items: Inst[] = Array.from({ length: n }, (_, i) => ({ p: [0, 0, 0], c: g === 0 ? pick(TINTS, hash2(i, seed)) : undefined }));
      return makeInstanced(geo, vcMat, items);
    });
    const z = Array.from({ length: n }, (_, i) => FAR_BACK + ((i + 0.15 + hash2(i, seed + 1) * 0.7) / n) * SPAN);
    return { meshes, z, x, dir, v, scale };
  };
  const scooter = scooterGeos();
  const car = carGeos();
  return [
    lane(scooter, 9, -2.65, 1, 10.4, 1, 601),
    lane(car, 5, -1.25, 1, 13, 1.25, 607),
    lane(scooter, 13, 3.7, -1, 8.2, 1, 613),
    lane(car, 6, 1.55, -1, 12, 1.25, 617),
    lane(busGeos(), 2, 1.75, -1, 12, 1.05, 619),
  ];
}

function moveLanes(lanes: Lane[], heroV: number, dt: number): void {
  for (const l of lanes) {
    _q.setFromAxisAngle(UP, l.dir > 0 ? 0 : Math.PI);
    _s.setScalar(l.scale);
    l.z.forEach((z0, i) => {
      let z = z0 + (l.v * l.dir - heroV) * dt;
      z = FAR_BACK + ((((z - FAR_BACK) % SPAN) + SPAN) % SPAN);
      l.z[i] = z;
      _m.compose(_p.set(l.x, 0.02, z), _q, _s);
      for (const m of l.meshes) m.setMatrixAt(i, _m);
    });
    for (const m of l.meshes) m.instanceMatrix.needsUpdate = true;
  }
}

/** Cột cây số: chữ vẽ lại mỗi khi sang cây số mới. */
function useKmStone() {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    let shown = '';
    const draw = (place: string, km: number) => {
      const text = `${place}|${km}`;
      if (!ctx || text === shown) return;
      shown = text;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#d62828';
      ctx.fillRect(0, 0, 128, 40);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('QL 1A', 64, 28);
      ctx.fillStyle = '#1b1b1b';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(place, 64, 68);
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(`${km} km`, 64, 108);
      tex.needsUpdate = true;
    };
    return { mat: toonMat('#ffffff', { map: tex }), draw };
  }, []);
}

/** Quán nước mía mái lá bên lề, chỗ dừng nghỉ giữa đường. Gốc toạ độ ở mép đường, quán nằm về phía -x. */
function RestStop() {
  const seller = useMemo(() => makeCtl({ pose: 'cook', prop: 'ladle', phase: 2.4 }), []);
  const guest = useMemo(() => makeCtl({ pose: 'talk', seat: 0.42, phase: 5.1, mood: 'happy' }), []);
  return (
    <group>
      <Box a={[9, 0.06, 17]} p={[-5.6, 0.0, 0]} c="#cdb58a" cast={false} />
      {[
        [-8.6, -2.6],
        [-8.6, 2.6],
        [-4.9, -2.6],
        [-4.9, 2.6],
      ].map(([x, z], i) => (
        <Cyl key={i} a={[0.08, 0.1, 2.7]} p={[x, 1.35, z]} c="#8a623f" />
      ))}
      <Cone a={[4.3, 1.5]} p={[-6.75, 3.35, 0]} r={[0, Math.PI / 4, 0]} s={[1, 1, 1.15]} c="#c9a45c" o={0.03} seg={4} />
      <RBox a={[0.8, 0.95, 2.2, 0.05]} p={[-7.6, 0.48, -0.9]} c="#3d9bff" o={O} />
      <Cyl a={[0.16, 0.16, 0.5]} p={[-7.6, 1.2, -1.4]} c="#f1faee" o={O} />
      {[-0.2, 0, 0.2].map((z) => (
        <Cyl key={z} a={[0.045, 0.045, 1.5]} p={[-7.6, 1.5, -0.4 + z]} r={[0.12, 0, 0]} c="#9ccf6a" />
      ))}
      <Poster
        p={[-4.7, 2.35, 0]}
        r={[0, Math.PI / 2, 0]}
        size={[3.4, 0.8]}
        frame="#7a0c14"
        px={384}
        draw={(ctx, w, h) => {
          ctx.fillStyle = '#c1121f';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#ffd60a';
          ctx.textAlign = 'center';
          ctx.font = 'bold 36px sans-serif';
          ctx.fillText('NƯỚC MÍA · TRÀ ĐÁ', w / 2, 58);
        }}
      />
      <Npc look={NPC_LOOKS[5]} ctl={seller} p={[-8.35, 0, -0.9]} ry={Math.PI / 2} lines={['Nước mía đây! 🥤', 'Đi đường xa nghỉ tí đã cháu']} />
      <RBox a={[0.9, 0.05, 0.6, 0.02]} p={[-5.9, 0.44, 1.3]} c="#e63946" o={O} />
      <Cyl a={[0.05, 0.05, 0.42]} p={[-5.9, 0.21, 1.3]} c="#b02a35" />
      <Stool p={[-6.7, 0, 1.3]} c="#3d9bff" />
      <Stool p={[-5.9, 0, 2.1]} c="#3d9bff" />
      <Npc look={NPC_LOOKS[3]} ctl={guest} p={[-6.7, 0, 1.3]} ry={Math.PI / 2} lines={['Còn xa không bác tài?', 'Hôm nay đường đông thật']} />
      <Cyl a={[0.05, 0.04, 0.13]} p={[-6.0, 0.53, 1.25]} c="#c7dd6b" opacity={0.85} />
      {[4.2, 5.6].map((z, i) => (
        <group key={z} position={[-4.6 - i * 0.2, 0, z]} rotation={[0, -1.1, -0.1]}>
          <Motorbike color={i ? '#118ab2' : '#f8f9fa'} plate={i ? '35-B2 246.80' : '18-H1 135.79'} />
        </group>
      ))}
      <CeilingLamp p={[-6.4, 2.5, 0.4]} power={() => (env.lampsOn ? 1 : 0)} strength={9} />
      <Ball a={0.25} p={[-7.4, 1.18, 0.05]} s={[1.4, 0.5, 1]} c="#7bc67b" />
    </group>
  );
}

/** Quốc lộ từ Hà Nội về Ninh Bình. Đọc quãng đường từ `stage.road` do Director cập nhật. */
export function RoadSet() {
  const season = useSeason();
  const built = useMemo(buildStrips, []);
  const lanes = useMemo(buildLanes, []);
  const stone = useKmStone();
  const stoneRef = useRef<THREE.Group>(null);
  const rest = useRef<THREE.Group>(null);
  const ditch = useRef<THREE.Group>(null);
  const ground = useMemo(() => {
    const road = canvasTex(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#50535e';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f1f1f1';
      ctx.fillRect(4, 0, 3, h);
      ctx.fillRect(w - 7, 0, 3, h);
      ctx.fillStyle = '#ffd866';
      ctx.fillRect(w / 2 - 1.5, 0, 3, h * 0.5);
    });
    road.wrapS = road.wrapT = THREE.RepeatWrapping;
    road.repeat.set(1, 720 / ROAD_TILE);
    const rice = fieldTex();
    rice.repeat.set(520 / FIELD_TILE, 720 / FIELD_TILE);
    return { road, rice, roadMat: toonMat('#ffffff', { map: road }), riceMat: toonMat('#ffffff', { map: rice }) };
  }, []);

  useEffect(
    () => () => {
      for (const s of built.strips) s.mesh.dispose();
      for (const l of lanes) for (const m of l.meshes) m.dispose();
    },
    [built, lanes],
  );

  useFrame((_, delta) => {
    const r = stage.road;
    if (!r) return;
    const key = `${r.toQue}|${r.length}|${r.rest}`;
    for (const s of built.strips) s.update(r.s, key, r);
    built.flags.mesh.visible = season === 'tet' || season === 'cohoa';
    for (const m of built.facades) m.emissiveIntensity = env.night * 0.95;
    ground.road.offset.y = -((r.s / ROAD_TILE) % 1);
    ground.rice.offset.y = -((r.s / FIELD_TILE) % 1);
    // Mương nước dọc đường chỉ có khi đã ra khỏi khu nhà ở.
    ditch.current!.visible = regionAt(r.s / r.length, r.toQue) > 0.2;
    rest.current!.visible = Math.abs(r.rest - r.s) < 420;
    rest.current!.position.z = r.rest - r.s;
    moveLanes(lanes, stage.ride?.speed ?? 0, Math.min(delta, 0.1) * Math.min(3, useApp.getState().speed));

    // Cột cây số gần nhất phía trước (hoặc vừa đi qua).
    const step = r.length / TRIP_KM;
    const k = Math.ceil((r.s - 12) / step);
    stone.draw(r.toQue ? 'NINH BÌNH' : 'HÀ NỘI', Math.max(0, TRIP_KM - k));
    stoneRef.current!.position.z = k * step - r.s;
  });

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.12, 220]} material={ground.riceMat} receiveShadow>
        <planeGeometry args={[520, 720]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 220]} material={toonMat('#cdbb95')} receiveShadow>
        <planeGeometry args={[25, 720]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 220]} material={ground.roadMat} receiveShadow>
        <planeGeometry args={[HALF * 2, 720]} />
      </mesh>
      <group ref={ditch}>
        {[-14, 14].map((x) => (
          <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, -0.05, 220]} material={toonMat('#7cc4d8', { e: '#2a6f97', ei: 0.15 })}>
            <planeGeometry args={[3, 720]} />
          </mesh>
        ))}
      </group>
      <primitive object={built.group} />
      {lanes.flatMap((l, i) => l.meshes.map((m, j) => <primitive key={`${i}-${j}`} object={m} />))}
      <group ref={stoneRef} position={[-6.6, 0, 0]}>
        <RBox a={[1.0, 1.15, 0.24, 0.1]} p={[0, 0.55, 0]} c="#ffffff" o={O} />
        <mesh position={[0, 0.6, -0.125]} rotation={[0, Math.PI, 0]} material={stone.mat}>
          <planeGeometry args={[0.86, 0.9]} />
        </mesh>
      </group>
      <group ref={rest} position={[-(RIDE_X + PULL_IN) + 2, 0, 0]} visible={false}>
        <RestStop />
      </group>
    </group>
  );
}
