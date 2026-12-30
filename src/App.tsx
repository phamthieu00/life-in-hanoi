import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect } from 'react';
import { CameraRig } from './director/CameraRig';
import { Director } from './director/Director';
import { TerminalOverlay } from './terminal/TerminalOverlay';
import { Cinema } from './ui/Cinema';
import { Help } from './ui/Help';
import { Hud } from './ui/Hud';
import { Intro } from './ui/Intro';
import { Plan } from './ui/Plan';
import { Postcard, ShotBridge } from './ui/Postcard';
import { useShortcuts } from './ui/shortcuts';
import { Stamps } from './ui/Stamps';
import { Year } from './ui/Year';
import { MAX_DPR } from './ui/viewport';
import './ui/responsive.css';
import './ui/polish.css';
import './ui/extras.css';
import './ui/drive.css';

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

  useShortcuts();

  return (
    <>
      <Canvas shadows="percentage" flat dpr={[1, MAX_DPR]} camera={{ fov: 38, near: 0.5, far: 14000, position: [7, 6, 8] }}>
        <Suspense fallback={null}>
          <Director />
        </Suspense>
        <CameraRig />
        <ShotBridge />
      </Canvas>
      <div id="vignette" />
      <div id="fade" />
      <Hud />
      <Plan />
      <Cinema />
      <TerminalOverlay />
      <Help />
      <Postcard />
      <Stamps />
      <Year />
      <Intro />
    </>
  );
}
