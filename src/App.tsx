import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect } from 'react';
import { CameraRig } from './director/CameraRig';
import { Director } from './director/Director';
import { TerminalOverlay } from './terminal/TerminalOverlay';
import { Hud } from './ui/Hud';
import { MAX_DPR } from './ui/viewport';
import './ui/responsive.css';

export function App() {
  // Safari trên iOS vẫn phóng to cả trang khi chụm hai ngón dù đã có touch-action; chặn để cử chỉ đó chỉ điều khiển camera.
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', stop);
    document.addEventListener('gesturechange', stop);
    return () => {
      document.removeEventListener('gesturestart', stop);
      document.removeEventListener('gesturechange', stop);
    };
  }, []);

  return (
    <>
      <Canvas shadows="percentage" flat dpr={[1, MAX_DPR]} camera={{ fov: 38, near: 0.5, far: 14000, position: [7, 6, 8] }}>
        <Suspense fallback={null}>
          <Director />
        </Suspense>
        <CameraRig />
      </Canvas>
      <div id="fade" />
      <Hud />
      <TerminalOverlay />
    </>
  );
}
