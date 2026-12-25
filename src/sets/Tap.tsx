import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Group, Object3D } from 'three';
import { audio, type Sound } from '../audio/engine';
import { useApp } from '../core/clock';
import { isTap, pick, reactions, realNow, say } from '../core/reactions';
import { stage } from '../core/stage';
import { G, type V3 } from '../toon/toon';

type Motion = 'bounce' | 'shake' | 'hop';
const MOTION_S = 0.7;

interface TapProps {
  children?: ReactNode;
  /** Hộp chạm vô hình cho vật nhỏ: kích thước và tâm. */
  hit?: { a: V3; p?: V3 };
  /** Mỗi lần bấm nói một câu, lần lượt. */
  lines?: readonly string[];
  /** Độ cao bong bóng so với gốc nhóm. */
  lift?: number;
  sound?: Sound;
  motion?: Motion;
  onTap?: (group: Group, n: number) => void;
}

/** Raycaster không quan tâm vật đang ẩn, nên phải tự kiểm tra cả các nhóm cha. */
function shown(o: Object3D | null): boolean {
  for (let x = o; x; x = x.parent) if (!x.visible) return false;
  return true;
}

let hovered = 0;

/** Nhóm bấm được. Kéo camera ngang qua không tính là bấm; vật đang ẩn thì bỏ qua để vật phía sau nhận. */
export function Tap({ children, hit, lines, lift = 0.5, sound, motion, onTap }: TapProps) {
  const root = useRef<Group>(null);
  const inner = useRef<Group>(null);
  const over = useRef(false);
  const count = useRef(0);
  const movedAt = useRef(-1e9);
  const canvas = useThree((s) => s.gl.domElement);

  const setOver = (on: boolean) => {
    if (over.current === on) return;
    over.current = on;
    hovered += on ? 1 : -1;
    canvas.style.cursor = hovered > 0 ? 'pointer' : '';
  };
  // Đổi cảnh khi con trỏ còn nằm trên vật: trả con trỏ về như cũ.
  useEffect(
    () => () => {
      if (!over.current) return;
      over.current = false;
      hovered -= 1;
      canvas.style.cursor = hovered > 0 ? 'pointer' : '';
    },
    [canvas],
  );

  useFrame(() => {
    if (!motion) return;
    const u = (realNow() - movedAt.current) / MOTION_S;
    const g = inner.current!;
    if (u >= 1) {
      if (g.userData.moving) {
        g.userData.moving = false;
        g.position.y = g.rotation.z = 0;
        g.scale.set(1, 1, 1);
      }
      return;
    }
    g.userData.moving = true;
    const fall = (1 - u) ** 2;
    if (motion === 'hop') g.position.y = Math.abs(Math.sin(u * Math.PI * 3)) * 0.12 * fall;
    else if (motion === 'shake') g.rotation.z = Math.sin(u * 26) * 0.14 * fall;
    else {
      const k = Math.sin(u * 20) * 0.1 * fall;
      g.scale.set(1 - k / 2, 1 + k, 1 - k / 2);
    }
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const g = root.current!;
    if (!isTap(e.delta) || useApp.getState().overview || !shown(g)) return;
    e.stopPropagation();
    reactions.tapped = true;
    const n = count.current++;
    movedAt.current = realNow();
    if (sound) audio.play(sound);
    if (lines?.length) say(g, pick(lines, n), lift);
    onTap?.(g, n);
  };

  return (
    <group
      ref={root}
      onClick={onClick}
      onPointerOver={() => !useApp.getState().overview && shown(root.current) && setOver(true)}
      onPointerOut={() => setOver(false)}
    >
      <group ref={inner}>{children}</group>
      {hit && <mesh geometry={G.box(...hit.a)} position={hit.p ?? [0, 0, 0]} visible={false} dispose={null} />}
    </group>
  );
}

/** Bấm vào màn hình: mở cửa sổ Terminal, hoặc báo là chưa ai ngồi máy. */
export function openTerm(group: Group): void {
  if (stage.term) useApp.getState().setTermOpen(true);
  else say(group, 'Máy đang nghỉ 💤', 0.75);
}
