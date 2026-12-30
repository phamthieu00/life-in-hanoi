/*
 * Service worker để trang mở được khi mất mạng. File này là khuôn: lúc build, vite.config.ts điền danh sách
 * file và mã phiên bản vào hai chỗ đánh dấu bên dưới rồi ghi ra dist/sw.js.
 *
 * - Lúc cài: tải sẵn toàn bộ trang (HTML, JS, CSS, phông chữ, mô hình 3D).
 * - Mở trang: ưu tiên lấy HTML mới từ mạng, mất mạng thì dùng bản đã lưu.
 * - File khác cùng tên miền: lấy trong bộ nhớ đệm trước, chưa có thì tải rồi lưu lại.
 * - Tên miền khác (thời tiết Open-Meteo): không đụng tới; mất mạng thì trang tự dùng thời tiết mô phỏng.
 *
 * Bản mới chỉ thay bản cũ khi mọi thẻ của trang đã đóng (không gọi skipWaiting), để trang đang mở
 * không bị mất các file của phiên bản nó đang chạy.
 */
const VERSION = '__VERSION__';
const CACHE = `life-${VERSION}`;
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('life-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function page(request) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) await cache.put('index.html', fresh.clone());
    return fresh;
  } catch {
    // Mất mạng: mọi địa chỉ của trang (kể cả có ?t=…) đều dùng chung một file HTML.
    return (await cache.match('index.html')) ?? Response.error();
  }
}

async function asset(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const fresh = await fetch(request);
  if (fresh.ok && fresh.type === 'basic') await cache.put(request, fresh.clone());
  return fresh;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : asset(request));
});
