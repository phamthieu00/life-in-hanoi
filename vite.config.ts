import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Những file không cần tải sẵn để chạy khi mất mạng: ảnh xem trước của mạng xã hội, phông chữ dự phòng, bộ chữ không dùng tới. */
const SKIP = /(^sw\.js$|^og\.jpg$|\.md$|\.map$|\.woff$|-(devanagari|cyrillic|cyrillic-ext|greek|greek-ext)-)/;

function listFiles(dir: string, root = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? listFiles(path, root) : [relative(root, path).split('\\').join('/')];
  });
}

/** Danh sách file tải sẵn và mã phiên bản (đổi khi bất kỳ file nào đổi) cho service worker. */
export function precache(dist: string): { files: string[]; version: string } {
  const files = listFiles(dist)
    .filter((file) => !SKIP.test(file))
    .sort();
  const hash = createHash('sha1');
  for (const file of files) hash.update(file).update(readFileSync(join(dist, file)));
  return { files, version: hash.digest('hex').slice(0, 12) };
}

/** Sau khi build xong: ghi dist/sw.js từ khuôn build/sw.template.js. */
function offline(): Plugin {
  let dist = '';
  return {
    name: 'offline-sw',
    apply: 'build',
    configResolved(config) {
      dist = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const { files, version } = precache(dist);
      const template = readFileSync(resolve(import.meta.dirname, 'build/sw.template.js'), 'utf8');
      writeFileSync(join(dist, 'sw.js'), template.replace("'__VERSION__'", JSON.stringify(version)).replace('__FILES__', JSON.stringify(files)));
    },
  };
}

export default defineConfig({
  plugins: [react(), offline()],
  base: './',
  server: { port: 5173 },
  build: { chunkSizeWarningLimit: 2000 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
