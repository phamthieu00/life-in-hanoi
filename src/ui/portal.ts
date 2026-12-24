/**
 * Lớp DOM cố định chứa các nhãn/bong bóng gắn vào cảnh 3D (drei <Html portal={htmlPortal}>).
 * Dùng một phần tử có sẵn từ đầu để <Html> không phải đổi nơi gắn sau lần vẽ đầu tiên.
 */
const el = document.createElement('div');
el.id = 'labels';
document.body.appendChild(el);

export const htmlPortal = { current: el as HTMLElement };
