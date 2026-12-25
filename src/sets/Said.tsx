import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import type { Group } from 'three';
import { reactions, realNow } from '../core/reactions';
import { htmlPortal } from '../ui/portal';

function Text() {
  const [text, setText] = useState('');
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = reactions.said;
      setText(s && realNow() < s.until ? s.text : '');
    }, 60);
    return () => window.clearInterval(id);
  }, []);
  return text ? <div className="bubble">{text}</div> : null;
}

/** Bong bóng lời nói của nhân vật phụ và đồ vật vừa được bấm. */
export function SaidBubble() {
  const g = useRef<Group>(null);
  useFrame(() => {
    const s = reactions.said;
    if (!s) return;
    s.anchor.getWorldPosition(g.current!.position);
    g.current!.position.y += s.lift;
  });
  return (
    <group ref={g}>
      <Html portal={htmlPortal} center zIndexRange={[35, 31]} style={{ pointerEvents: 'none' }}>
        <Text />
      </Html>
    </group>
  );
}
