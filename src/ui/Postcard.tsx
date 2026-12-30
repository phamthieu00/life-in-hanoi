import { useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { useApp } from '../core/clock';
import { shot } from './shot';

/** Đặt trong <Canvas>: cho phần chụp ảnh mượn bộ vẽ, cảnh và camera. */
export function ShotBridge() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    shot.ctx = { gl, scene, camera };
    return () => {
      shot.ctx = null;
    };
  }, [gl, scene, camera]);
  return null;
}

async function fileOf(photo: { url: string; name: string }): Promise<File> {
  const blob = await (await fetch(photo.url)).blob();
  return new File([blob], photo.name, { type: 'image/png' });
}

/** Bản xem trước tấm bưu thiếp vừa chụp, có nút tải về và chia sẻ. */
export function Postcard() {
  const photo = useApp((s) => s.photo);
  const { setPhoto } = useApp.getState();
  /** Chỉ hiện nút chia sẻ ở nơi hệ điều hành nhận file ảnh (chủ yếu là điện thoại). */
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    setFile(null);
    if (!photo || typeof navigator.canShare !== 'function') return;
    let alive = true;
    void fileOf(photo).then((f) => alive && navigator.canShare({ files: [f] }) && setFile(f));
    return () => {
      alive = false;
    };
  }, [photo]);

  if (!photo) return null;
  const share = () => {
    if (file) void navigator.share({ files: [file], title: 'Bưu thiếp từ Hà Nội' }).catch(() => undefined);
  };
  return (
    <div className="photo-wrap" onClick={() => setPhoto(null)}>
      <div className="photo-flash" key={photo.url} />
      <div className="photo" role="dialog" aria-label="Bưu thiếp vừa chụp" onClick={(e) => e.stopPropagation()}>
        <img src={photo.url} alt="Bưu thiếp chụp cảnh hiện tại" />
        <div className="photo-actions">
          <a className="btn btn-on" href={photo.url} download={photo.name}>
            ⬇️ Tải về
          </a>
          {file && (
            <button className="btn" onClick={share}>
              📤 Chia sẻ
            </button>
          )}
          <button className="btn" onClick={() => setPhoto(null)}>
            ✕ Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
