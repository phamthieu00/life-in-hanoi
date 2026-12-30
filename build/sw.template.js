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

/**
 * Máy chủ tĩnh (Cloudflare Pages) trả trang HTML với mã 200 cho file không tồn tại, kể cả trong vài giây ngay sau
 * khi triển khai bản mới. Một file không phải trang mà lại là HTML thì là câu trả lời thay thế đó: không được lưu.
 */
const isHtml = (response) => (response.headers.get('content-type') ?? '').includes('text/html');
const wrongKind = (file, response) => !file.endsWith('.html') && isHtml(response);

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    FILES.map(async (file) => {
      const response = await fetch(new Request(file, { cache: 'reload' }));
      // Thiếu một file thì bỏ cả lần cài này; lần mở trang sau trình duyệt tự thử lại.
      if (!response.ok || wrongKind(file, response)) throw new Error(`precache: ${file}`);
      await cache.put(file, response);
    }),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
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
  if (fresh.ok && fresh.type === 'basic' && !wrongKind(new URL(request.url).pathname, fresh)) await cache.put(request, fresh.clone());
  return fresh;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : asset(request));
});
