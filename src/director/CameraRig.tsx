import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type ComponentRef } from 'react';
import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { useApp } from '../core/clock';
import { stage } from '../core/stage';
import { hudInsets, isCompact } from '../ui/viewport';

const delta = new Vector3();
const goalPos = new Vector3();
const goalFocus = new Vector3();

/** Director căn các góc máy cho màn hình ngang cỡ 16:10 với ống kính 38°. */
const REF_ASPECT = 1.6;
const BASE_FOV = 38;
const MAX_FOV = 48;
const TAN_BASE = Math.tan(MathUtils.degToRad(BASE_FOV / 2));
const MAX_FOV_GAIN = Math.tan(MathUtils.degToRad(MAX_FOV / 2)) / TAN_BASE;
/**
 * Màn hình hẹp hơn khung gốc thì không thể giữ nguyên bề ngang (nhân vật sẽ bé tí), cũng không nên để nguyên
 * (chỉ còn thấy một dải hẹp). Giữ lại chừng này phần bề ngang gốc quanh điểm nhìn, đổi bằng ống kính rộng hơn
 * rồi mới lùi máy ra xa.
 */
const KEEP = { interior: 0.38, city: 0.4, overview: 0.62 };
const OVERVIEW_MAX = 2600;
/** Chế độ điện ảnh: máy lượn qua lại quanh điểm nhìn (radian) và tiến lùi nhẹ. Trên đường thì lượn ít hơn để xe không ra khỏi khung. */
const CINE = { swing: 0.42, roadSwing: 0.2, dolly: 0.07 };
const Y_AXIS = new Vector3(0, 1, 0);

/** Đang đi ngoài đường: phố Hà Nội hoặc quốc lộ. */
const onRoad = () => stage.scene === 'city' || stage.scene === 'road';

/**
 * Toàn cảnh trên màn hình dọc: bản đồ dài theo hướng đông – tây nên xoay máy 90° (đứng ở phía tây nhìn sang đông)
 * cho chiều dài chạy dọc màn hình, nhìn dốc xuống hơn, rồi lùi vừa đủ để cả thành phố lọt khung.
 */
const TALL_ASPECT = 0.9;
const TALL_FOV = 50;
const TALL_TAN = Math.tan(MathUtils.degToRad(TALL_FOV / 2));
const TALL_ELEV = MathUtils.degToRad(65);
/** Tâm bản đồ, nửa bề ngang (bắc – nam) và khoảng từ tâm tới mép gần máy nhất (mép tây), theo lưới đường. */
const MAP = { x: 40, halfWide: 470, near: 700 };

/** 0 ở khung ngang kiểu máy tính, 1 ở khung dọc (điện thoại, máy tính bảng dựng đứng). */
const narrowness = (aspect: number) => MathUtils.clamp((1.5 / aspect - 1) / 1.1, 0, 1);

/**
 * Tính góc máy cần tới (goalPos, goalFocus) từ góc máy của Director và tỉ lệ khung hình. Trả về góc mở ống kính.
 * Ở khung ngang từ 16:10 trở lên kết quả đúng bằng góc máy gốc.
 */
function frame(aspect: number, height: number, overview: boolean, cine: number | null): number {
  if (overview && aspect < TALL_ASPECT) {
    const cos = Math.cos(TALL_ELEV);
    const sin = Math.sin(TALL_ELEV);
    // Phần chiều cao màn hình mà HUD không che.
    const free = Math.max(0.4, 1 - (hudInsets.top + hudInsets.bottom) / height) * 0.94;
    const fitWide = MAP.halfWide / (TALL_TAN * aspect);
    const fitTall = (MAP.near * sin) / (TALL_TAN * free);
    const dist = Math.min(OVERVIEW_MAX - 50, Math.max(fitWide, fitTall) + MAP.near * cos);
    goalFocus.set(MAP.x, 0, 0);
    goalPos.set(MAP.x - dist * cos, dist * sin, 0);
    return TALL_FOV;
  }
  const interior = !overview && !onRoad();
  const keep = overview ? KEEP.overview : interior ? KEEP.interior : KEEP.city;
  const widen = Math.max(1, (keep * REF_ASPECT) / aspect);
  const fovGain = Math.min(widen, MAX_FOV_GAIN);
  let dolly = widen / fovGain;

  goalFocus.copy(stage.focus);
  if (!overview) {
    // Khung dọc không chứa nổi cả căn phòng: lấy nhân vật làm tâm thay vì tâm phòng. Trên phố, khung dọc hoặc
    // màn hình thấp thì kéo điểm nhìn từ phía trước về gần xe, để xe không tụt xuống sau các thẻ phía dưới.
    const pull = interior ? narrowness(aspect) * 0.65 : (isCompact() ? 1 : narrowness(aspect)) * 0.55;
    goalFocus.x += (stage.heroPos.x - goalFocus.x) * pull;
    goalFocus.z += (stage.heroPos.z - goalFocus.z) * pull;
  }
  delta.copy(stage.camPos).sub(stage.focus);
  if (overview) dolly = Math.min(dolly, (OVERVIEW_MAX - 50) / delta.length());
  else if (cine !== null) {
    delta.applyAxisAngle(Y_AXIS, Math.sin(cine * 0.17) * (onRoad() ? CINE.roadSwing : CINE.swing));
    dolly *= 1 - CINE.dolly + Math.sin(cine * 0.11 + 1) * CINE.dolly;
  }
  goalPos.copy(goalFocus).addScaledVector(delta, dolly);
  return MathUtils.radToDeg(2 * Math.atan(TAN_BASE * fovGain));
}

/**
 * Camera tự bám theo góc máy mà Director chọn. Khi người xem kéo/xoay thì giữ nguyên góc của họ,
 * vẫn bám theo nhân vật, rồi một lúc sau mới từ từ quay về góc mặc định.
 * Trên màn hình hẹp, góc máy được nới rộng theo tỉ lệ khung hình và tâm ảnh được dời vào vùng HUD không che.
 */
export function CameraRig() {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera, clock } = useThree();
  const overview = useApp((s) => s.overview);
  const cinema = useApp((s) => s.cinema);
  /** Thông số ống kính đang áp dụng, để chỉ cập nhật ma trận chiếu khi có thay đổi. */
  const lens = useRef({ fov: BASE_FOV, shift: 0, w: 0, h: 0 });

  useEffect(() => {
    stage.camSnap = true;
  }, [overview]);

  // Thoát điện ảnh thì coi như người xem chưa đụng vào camera, để máy trượt về góc mặc định.
  useEffect(() => {
    if (!cinema) stage.userActiveAt = -1e9;
  }, [cinema]);

  useFrame((state, dt) => {
    const c = controls.current;
    if (!c) return;
    const { width, height } = state.size;
    // Xoay máy khi đang xem toàn cảnh: bố cục bản đồ đổi hẳn nên nhảy thẳng tới góc máy mới.
    if (overview && lens.current.w > 0 && width / height < TALL_ASPECT !== lens.current.w / lens.current.h < TALL_ASPECT) stage.camSnap = true;
    const fov = frame(width / height, height, overview, cinema ? clock.elapsedTime : null);

    // Dời tâm ảnh theo chiều dọc (như dịch ống kính, không đổi phối cảnh) để điểm nhìn nằm giữa vùng trống
    // giữa các thẻ trên và dưới. Áp dụng ở bố cục thu gọn và khung dọc; khung ngang trên máy tính giữ nguyên như cũ.
    const cam = camera as PerspectiveCamera;
    const l = lens.current;
    const wanted = ((hudInsets.bottom - hudInsets.top) / (2 * height)) * (isCompact() ? 1 : narrowness(width / height));
    // Trượt dần tới vị trí mới (thẻ trạng thái đổi chiều cao), trừ khi vừa đổi cảnh.
    const settle = stage.camSnap || l.w === 0 || Math.abs(wanted - l.shift) < 0.0005;
    const shift = settle ? wanted : l.shift + (wanted - l.shift) * (1 - Math.exp(-Math.min(dt, 0.1) * 6));
    if (Math.abs(fov - l.fov) > 0.01 || shift !== l.shift || l.w !== width || l.h !== height) {
      l.fov = cam.fov = fov;
      l.shift = shift;
      l.w = width;
      l.h = height;
      if (Math.abs(l.shift) < 0.0002) {
        if (cam.view?.enabled) cam.clearViewOffset();
        else cam.updateProjectionMatrix();
      } else {
        cam.setViewOffset(width, height, 0, l.shift * height, width, height);
      }
    }

    // Điện ảnh: máy tự lượn, không chờ người xem thả tay.
    const idle = cinema ? Infinity : clock.elapsedTime - stage.userActiveAt;
    const hold = onRoad() ? 5 : 14;
    // Khi tua nhanh trên phố, nhân vật chạy quá nhanh để camera đuổi kịp một cách mượt mà: bám cứng luôn.
    const fast = onRoad() && !overview && useApp.getState().speed > 20;
    if (stage.camSnap || (fast && idle > hold)) {
      camera.position.copy(goalPos);
      c.target.copy(goalFocus);
      if (stage.camSnap) stage.userActiveAt = -1e9;
      stage.camSnap = false;
    } else if (overview) {
      // Ở chế độ toàn cảnh người xem tự do điều khiển.
    } else if (idle > hold) {
      const k = 1 - Math.exp(-Math.min(dt, 0.1) * (onRoad() ? 3.2 : 1.8));
      camera.position.lerp(goalPos, k);
      c.target.lerp(goalFocus, k);
    } else {
      delta.copy(goalFocus).sub(c.target);
      camera.position.add(delta);
      c.target.add(delta);
    }
    c.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={overview}
      enableRotate={!cinema}
      enableDamping={false}
      minDistance={overview ? 150 : 3}
      maxDistance={overview ? OVERVIEW_MAX : 70}
      maxPolarAngle={overview ? 1.35 : 1.5}
      onStart={() => {
        stage.userActiveAt = Infinity;
      }}
      onEnd={() => {
        stage.userActiveAt = clock.elapsedTime;
      }}
    />
  );
}
