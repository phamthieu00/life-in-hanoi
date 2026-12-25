import * as THREE from 'three';
import type { Inst } from '../toon/toon';

/**
 * Dải cảnh vật chạy lùi hai bên quốc lộ. Xe đứng yên ở gốc toạ độ, dải trôi về phía sau theo quãng đường `s`.
 * Mỗi món gắn với một ô cố định trên đường (chỉ số `k`, cách nhau `gap`), nên đi qua cùng một chỗ thì luôn thấy cùng một thứ.
 */
export interface StripSpec<T> {
  geo: THREE.BufferGeometry;
  mat: THREE.Material | THREE.Material[];
  gap: number;
  /** Số món mỗi ô (ví dụ 2 cho hai bên đường). */
  per?: number;
  ahead?: number;
  behind?: number;
  cast?: boolean;
  /** Món thứ `j` ở ô `k`: vị trí so với tâm ô, hoặc null nếu ô này trống. */
  place: (k: number, j: number, trip: T) => Inst | null;
}

export interface Strip<T> {
  mesh: THREE.InstancedMesh;
  update: (s: number, key: string, trip: T) => void;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

export function makeStrip<T>({ geo, mat, gap, per = 2, ahead = 420, behind = 60, cast = true, place }: StripSpec<T>): Strip<T> {
  const slots = Math.ceil((ahead + behind) / gap) + 1;
  const mesh = new THREE.InstancedMesh(geo, mat, slots * per);
  mesh.frustumCulled = false;
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  let base = NaN;
  let last = '';
  return {
    mesh,
    update(s, key, trip) {
      const first = Math.floor((s - behind) / gap);
      mesh.position.z = first * gap - s;
      if (first === base && key === last) return;
      base = first;
      last = key;
      for (let i = 0; i < slots; i++) {
        for (let j = 0; j < per; j++) {
          const n = i * per + j;
          const it = place(first + i, j, trip);
          if (!it) {
            mesh.setMatrixAt(n, HIDDEN);
            continue;
          }
          const sc = it.s ?? 1;
          if (typeof sc === 'number') _s.setScalar(sc);
          else _s.set(...sc);
          _q.setFromEuler(_e.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0, 'YXZ'));
          mesh.setMatrixAt(n, _m.compose(_p.set(it.p[0], it.p[1], it.p[2] + i * gap), _q, _s));
          mesh.setColorAt(n, _c.set(it.c ?? '#ffffff'));
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
