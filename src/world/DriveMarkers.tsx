import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import * as THREE from 'three';
import { useApp } from '../core/clock';
import { htmlPortal } from '../ui/portal';
import { CHECKPOINTS, CHECK_RADIUS } from './drive';
import { driveRun } from './driveRun';

const BEAM_H = 46;
const beamGeo = new THREE.CylinderGeometry(2.4, 2.4, BEAM_H, 24, 1, true);
const ringGeo = new THREE.RingGeometry(CHECK_RADIUS - 1.4, CHECK_RADIUS, 56).rotateX(-Math.PI / 2);
const beamMat = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const ringMat = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
/** Tên điểm chỉ hiện khi xe đã tới gần chừng này. */
const LABEL_NEAR = 170;

/** Cột sáng và vòng tròn trên mặt đường ở những điểm chưa ghé, để từ xa đã thấy chỗ cần tới. */
export function DriveMarkers() {
  const checkins = useApp((s) => s.checkins);
  const [near, setNear] = useState('');
  const since = useRef(0);

  useFrame(({ clock }, dt) => {
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.6);
    beamMat.opacity = 0.2 + pulse * 0.16;
    ringMat.opacity = 0.4 + pulse * 0.35;
    since.current += dt;
    if (since.current < 0.25) return;
    since.current = 0;
    const { x, z } = driveRun.s;
    let best = '';
    let min = LABEL_NEAR;
    for (const c of CHECKPOINTS) {
      if (checkins[c.id]) continue;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < min) {
        min = d;
        best = c.id;
      }
    }
    if (best !== near) setNear(best);
  });

  return (
    <group>
      {CHECKPOINTS.filter((c) => !checkins[c.id]).map((c) => (
        <group key={c.id} position={[c.x, 0, c.z]}>
          <mesh geometry={beamGeo} material={beamMat} position={[0, BEAM_H / 2, 0]} renderOrder={5} />
          <mesh geometry={ringGeo} material={ringMat} position={[0, 0.14, 0]} renderOrder={5} />
          {near === c.id && (
            <Html portal={htmlPortal} position={[0, 11, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
              <div className="map-label drive-pin">
                {c.emoji} {c.name}
              </div>
            </Html>
          )}
        </group>
      ))}
    </group>
  );
}
