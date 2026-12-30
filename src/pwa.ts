import { useApp } from './core/clock';

/** Sự kiện "có thể cài như ứng dụng" của Chrome / Edge (chưa có trong bộ kiểu chuẩn của DOM). */
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let pending: InstallPrompt | null = null;

/**
 * Đăng ký service worker (chỉ ở bản build thật) để trang mở được khi mất mạng,
 * và giữ lại lời mời cài ứng dụng của trình duyệt để nút "Cài ứng dụng" gọi đúng lúc người xem bấm.
 */
export function setupPwa(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    pending = e as InstallPrompt;
    useApp.setState({ installable: true });
  });
  window.addEventListener('appinstalled', () => {
    pending = null;
    useApp.setState({ installable: false });
  });
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      // Không đăng ký được (trình duyệt chặn, mở từ file://…) thì trang vẫn chạy bình thường, chỉ là cần mạng.
      navigator.serviceWorker.register('./sw.js').catch(() => undefined);
    });
  }
}

/** Mở hộp thoại cài ứng dụng của trình duyệt. Phải gọi từ một cú bấm. */
export async function installApp(): Promise<void> {
  const prompt = pending;
  if (!prompt) return;
  pending = null;
  useApp.setState({ installable: false });
  try {
    await prompt.prompt();
    await prompt.userChoice;
  } catch {
    // Trình duyệt từ chối mở hộp thoại: coi như người xem chưa muốn cài.
  }
}
