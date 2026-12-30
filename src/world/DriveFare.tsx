import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Character, makeCtl } from '../character/Character';
import { BIKE_RIDER_Z, BIKE_SEAT } from '../character/Motorbike';
import { realNow } from '../core/reactions';
import { htmlPortal } from '../ui/portal';
import { driveRun } from './driveRun';
import { STOP_RADIUS, type Fare } from './fares';

const BEAM_H = 40;
const beamGeo = new THREE.CylinderGeometry(1.7, 1.7, BEAM_H, 20, 1, true);
const ringGeo = new THREE.RingGeometry(STOP_RADIUS - 1.1, STOP_RADIUS, 48).rotateX(-Math.PI / 2);
const beamMat = new THREE.MeshBasicMaterial({ color: '#4cc9f0', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const ringMat = new THREE.MeshBasicMaterial({ color: '#4cc9f0', transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
/** Khách ngồi sau người lái chừng này. */
const PILLION = BIKE_RIDER_Z - 0.56;

/** Khách của cuốc xe ôm: đứng vẫy bên vỉa hè lúc chờ đón, ngồi sau xe lúc được chở; kèm cột sáng xanh ở chỗ cần tới. */
export function DriveFare() {
  const [fare, setFare] = useState<Fare | null>(null);
  const [riding, setRiding] = useState(false);
  const rider = useRef<THREE.Group>(null);
  const marker = useRef<THREE.Group>(null);
  const ctl = useMemo(() => makeCtl({ pose: 'stand', mood: 'happy' }), []);

  useFrame(({ clock }) => {
    const run = driveRun;
    if (run.fare !== fare) setFare(run.fare);
    if ((run.phase === 'ride') !== riding) setRiding(run.phase === 'ride');
    const f = run.fare;
    if (!f || !rider.current || !marker.current) return;
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 3.2);
    beamMat.opacity = 0.2 + pulse * 0.18;
    ringMat.opacity = 0.45 + pulse * 0.35;
    if (run.phase === 'ride') {
      const s = run.s;
      rider.current.position.set(s.x + Math.sin(s.yaw) * PILLION, 0.06, s.z + Math.cos(s.yaw) * PILLION);
      rider.current.rotation.y = s.yaw;
      ctl.pose = Math.abs(s.speed) < 0.25 ? 'rideStop' : 'ride';
      ctl.seat = BIKE_SEAT;
      ctl.helmet = true;
      ctl.waveUntil = 0;
      marker.current.position.set(f.to.x, 0, f.to.z);
    } else {
      rider.current.position.set(f.from.px, 0.06, f.from.pz);
      rider.current.rotation.y = f.from.face;
      ctl.pose = 'stand';
      ctl.helmet = false;
      // Thấy xe tới gần thì vẫy rối rít.
      if (Math.hypot(run.s.x - f.from.x, run.s.z - f.from.z) < 70) ctl.waveUntil = realNow() + 0.5;
      marker.current.position.set(f.from.x, 0, f.from.z);
    }
  });

  if (!fare) return null;
  return (
    <>
      <group ref={rider}>
        <Character key={fare.id} look={fare.rider.look} ctl={ctl} helmetColor="#ffd23f" />
      </group>
      <group ref={marker}>
        <mesh geometry={beamGeo} material={beamMat} position={[0, BEAM_H / 2, 0]} renderOrder={5} />
        <mesh geometry={ringGeo} material={ringMat} position={[0, 0.16, 0]} renderOrder={5} />
        <Html portal={htmlPortal} position={[0, 8.5, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="map-label drive-pin drive-pin-fare">{riding ? `🏁 Trả ${fare.rider.name} ở đây` : `🙋 ${fare.rider.name} đang chờ`}</div>
        </Html>
      </group>
    </>
  );
}
