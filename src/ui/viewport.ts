/**
 * Thông tin màn hình dùng chung cho giao diện, camera và cấu hình hiệu năng.
 * Bố cục thu gọn do CSS quyết định (xem `responsive.css`); phần JS ở đây chỉ để camera và Canvas biết cùng điều kiện đó.
 */

/** Phải khớp với điều kiện `@media` của bố cục thu gọn trong `responsive.css`. */
export const COMPACT_QUERY = '(max-width: 760px), (max-height: 520px)';

const hasWindow = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
const compactMq = hasWindow ? window.matchMedia(COMPACT_QUERY) : null;

/** Đang ở bố cục thu gọn (điện thoại dọc hoặc ngang). */
export const isCompact = (): boolean => compactMq?.matches ?? false;

/** Thiết bị điều khiển chính bằng ngón tay (điện thoại, máy tính bảng). */
export const COARSE = hasWindow && window.matchMedia('(pointer: coarse)').matches;

/** Trần mật độ điểm ảnh khi vẽ: điện thoại màn 3× không cần vẽ đủ 3×, máy tính giữ nguyên như cũ. */
export const MAX_DPR = COARSE ? 1.5 : 2;

/** Cạnh bản đồ bóng đổ. */
export const SHADOW_MAP = COARSE ? 1024 : 2048;

/**
 * Phần màn hình bị HUD che ở mép trên và mép dưới, tính bằng px. Hud đo sau mỗi lần vẽ,
 * CameraRig đọc để đặt nhân vật vào giữa vùng còn trống.
 */
export const hudInsets = { top: 0, bottom: 0 };
