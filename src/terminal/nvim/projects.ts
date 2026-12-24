import type { AgentLine, FileDef, Script } from './editor';

/**
 * Các buổi code trong neovim. Dự án ở đây là hư cấu; plugin và phím tắt thì theo đúng cấu hình trên máy.
 * TypeScript có language server báo lỗi và gợi ý, Python và Go chỉ gợi ý chữ trong file, đúng như máy thật.
 */

/** Claude tạo file mới: dòng gọi công cụ và mấy dòng đầu của file. */
function wrote(file: FileDef, shown = 7): AgentLine[] {
  const lines = file.text.split('\n');
  return [
    { k: 'tool', t: `Write(${file.path})` },
    { k: 'out', t: `Wrote ${lines.length} lines` },
    ...lines.slice(0, shown).map((t): AgentLine => ({ k: 'add', t })),
    { k: 'out', t: `… +${lines.length - shown} lines` },
  ];
}

const read = (path: string, lines: number): AgentLine[] => [
  { k: 'tool', t: `Read(${path})` },
  { k: 'out', t: `Read ${lines} lines` },
];

// ---------- TypeScript: API NestJS ----------

const ordersService: FileDef = {
  path: 'src/orders/orders.service.ts',
  lang: 'typescript',
  text: `import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async findOne(id: string) {
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) {
      throw new NotFoundException(\`Order \${id} not found\`);
    }
    return order;
  }
}`,
};

const ordersController: FileDef = {
  path: 'src/orders/orders.controller.ts',
  lang: 'typescript',
  text: `import { Controller, Get, Param } from '@nestjs/common';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.orders.findOne(id);
  }
}`,
};

const ordersSpec: FileDef = {
  path: 'src/orders/orders.service.spec.ts',
  lang: 'typescript',
  text: `import { OrdersService } from './orders.service';

describe('OrdersService', () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const service = new OrdersService({ order: { findMany } } as never);

  it('trả đơn mới nhất trước', async () => {
    await service.findRecent(5);
    expect(findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
  });
});`,
};

const apiTs: Script = {
  cwd: '~/work/api',
  branch: 'feat/don-gan-day',
  label: 'Code TypeScript bằng neovim',
  bubbles: ['Lại string với number…', 'Để Claude viết test cho nhanh'],
  open: [ordersController],
  files: [ordersService],
  noise: ['src/main.ts', 'src/app.module.ts', 'src/orders/orders.module.ts', 'src/prisma/prisma.service.ts', 'src/users/users.service.ts', 'test/orders.e2e-spec.ts', 'prisma/schema.prisma', 'package.json'],
  acts: [
    { do: 'find', query: 'ordserv', path: ordersService.path },
    {
      do: 'add',
      after: 'return order;',
      plus: 1,
      text: [
        '',
        '  async findRecent(limit: string) {',
        '    return this.prisma.order.‹fin|findMany|m:findMany,findFirst,findUnique›({',
        "      orderBy: { ‹crea|createdAt|f:createdAt›: 'desc' },",
        '      take: limit,',
        '    });',
        '  }',
      ],
    },
    { do: 'diag', line: 'take: limit', sev: 'E', msg: "Type 'string' is not assignable to type 'number'." },
    { do: 'swap', line: 'findRecent(limit', from: 'string', to: 'number' },
    { do: 'fixed' },
    { do: 'save', format: true },
    {
      do: 'agent',
      who: 'claude',
      ask: 'viết test cho findRecent',
      reply: [...read(ordersService.path, 22), ...wrote(ordersSpec), { k: 'say', t: 'Đã thêm test kiểm tra thứ tự và số đơn trả về. Bạn chạy pnpm test orders để xem nhé.' }],
      writes: ordersSpec,
    },
    {
      do: 'shell',
      cmd: 'pnpm test orders',
      out: ['', '§gPASS  src/orders/orders.service.spec.ts', '  OrdersService', '§g    ✓ trả đơn mới nhất trước (3 ms)', '', 'Tests:  1 passed, 1 total', '§dTime:   1.284 s'],
    },
    { do: 'find', query: 'ordcon', path: ordersController.path },
    { do: 'add', after: 'private readonly orders', text: ['', "  @Get('recent')", '  findRecent() {', '    return this.orders.‹findR|findRecent|m:findRecent›(20);', '  }'] },
    { do: 'save', format: true },
  ],
};

// ---------- Python: đọc log ----------

const report: FileDef = {
  path: 'report.py',
  lang: 'python',
  text: `"""Tổng hợp lỗi từ log truy cập."""

import sys
from collections import Counter
from pathlib import Path


def parse(line: str) -> dict[str, str]:
    ip, _, status, path = line.split(" ", 3)
    return {"ip": ip, "status": status, "path": path.strip()}


def load(path: Path) -> list[dict[str, str]]:
    return [parse(line) for line in path.open()]


if __name__ == "__main__":
    rows = load(Path(sys.argv[1]))
    print(len(rows), "requests")`,
};

const reportTest: FileDef = {
  path: 'tests/test_report.py',
  lang: 'python',
  text: `import pytest

from report import parse, top_errors


@pytest.mark.parametrize("status", ["500", "502", "503"])
def test_counts_server_errors(status: str) -> None:
    row = parse(f"10.0.0.7 09:15 {status} /api/orders")
    assert top_errors([row]) == [("/api/orders", 1)]


def test_skips_ok_requests() -> None:
    row = parse("10.0.0.7 09:15 200 /healthz")
    assert top_errors([row]) == []`,
};

const logPy: Script = {
  cwd: '~/work/log-report',
  branch: 'main',
  label: 'Code Python bằng neovim',
  bubbles: ['Lỗi 5xx dồn vào đâu nhỉ?', 'Counter là đủ, khỏi pandas'],
  open: [report],
  files: [],
  noise: ['README.md', 'access.log', 'pyproject.toml', 'tests/conftest.py'],
  acts: [
    {
      do: 'add',
      after: 'for line in path.open()',
      text: [
        '',
        '',
        'def top_errors(rows: list[dict[str, str]], limit: int = 5):',
        '    """Đường dẫn trả lỗi 5xx nhiều nhất."""',
        '    bad = [r["path"] for r in rows if r["status"].startswith("5")]',
        '    return ‹Cou|Counter|t:Counter›(bad).most_common(limit)',
      ],
    },
    { do: 'add', after: 'print(len(rows)', text: ['    for path, count in ‹top|top_errors|t:top_errors›(rows):', '        print(f"{count:>6}  {path}")'] },
    { do: 'save' },
    { do: 'shell', cmd: 'python3 report.py access.log', out: ['18204 requests', '    41  /api/orders', '    17  /api/cart', '     6  /api/users/me'] },
    {
      do: 'agent',
      who: 'claude',
      ask: 'viết pytest cho top_errors',
      reply: [...read(report.path, 27), ...wrote(reportTest), { k: 'say', t: 'Test cho lỗi 500, 502, 503 và cho request thành công.' }],
      writes: reportTest,
    },
    { do: 'shell', cmd: 'pytest -q', out: ['§g....                                    [100%]', '§g4 passed in 0.03s'] },
  ],
};

// ---------- YAML: triển khai lên Kubernetes ----------

const deployment: FileDef = {
  path: 'deployment.yaml',
  lang: 'yaml',
  text: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: payment-service
  namespace: prod
spec:
  replicas: 2
  selector:
    matchLabels:
      app: payment-service
  template:
    metadata:
      labels:
        app: payment-service
    spec:
      containers:
        - name: payment
          image: registry.local/payment:2.0.6
          ports:
            - containerPort: 3000
          resources:
            limits:
              memory: 512Mi
              cpu: 500m`,
};

const deployYaml: Script = {
  cwd: '~/work/infra',
  branch: 'main',
  label: 'Sửa manifest bằng neovim',
  bubbles: ['Đừng thụt sai dòng YAML…'],
  open: [deployment],
  files: [],
  noise: [],
  acts: [
    { do: 'swap', line: 'replicas: 2', from: '2', to: '3' },
    { do: 'swap', line: 'payment:2.0.6', from: '2.0.6', to: '2.0.7' },
    { do: 'save' },
  ],
};

// ---------- Go: API nhỏ ở nhà ----------

const health: FileDef = {
  path: 'internal/api/health.go',
  lang: 'go',
  text: `package api

import (
	"encoding/json"
	"net/http"
)

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, "ok")
}

func writeJSON(w http.ResponseWriter, code int, status string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(map[string]string{"status": status})
}`,
};

const server: FileDef = {
  path: 'internal/api/server.go',
  lang: 'go',
  text: `package api

import (
	"context"
	"net/http"
)

type Pinger interface {
	Ping(ctx context.Context) error
}

type Server struct {
	db Pinger
}

func New(db Pinger) *Server {
	return &Server{db: db}
}

func (s *Server) Routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.health)
	return mux
}`,
};

const healthTest: FileDef = {
  path: 'internal/api/health_test.go',
  lang: 'go',
  text: `package api

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

type fakeDB struct{ err error }

func (f fakeDB) Ping(context.Context) error { return f.err }

func TestReady(t *testing.T) {
	tests := map[string]struct {
		err  error
		want int
	}{
		"db up":   {nil, http.StatusOK},
		"db down": {errors.New("refused"), http.StatusServiceUnavailable},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodGet, "/readyz", nil)
			New(fakeDB{tt.err}).Routes().ServeHTTP(rec, req)
			if rec.Code != tt.want {
				t.Errorf("got %d, want %d", rec.Code, tt.want)
			}
		})
	}
}`,
};

const apiGo: Script = {
  cwd: '~/code/side-project',
  branch: 'main',
  label: 'Code Go bằng neovim',
  bubbles: ['if err != nil…', 'Quên import mất rồi'],
  open: [server],
  files: [health],
  noise: ['go.mod', 'cmd/server/main.go', 'internal/cache/cache.go', 'internal/store/store.go', 'internal/store/store_test.go', 'Dockerfile'],
  acts: [
    { do: 'find', query: 'health', path: health.path },
    {
      do: 'add',
      after: 'writeJSON(w, http.StatusOK, "ok")',
      plus: 1,
      text: [
        '',
        'func (s *Server) ready(w http.‹Res|ResponseWriter|t:ResponseWriter›, r *http.Request) {',
        '\tctx, cancel := context.WithTimeout(r.Context(), time.Second)',
        '\tdefer cancel()',
        '\tif err := s.db.Ping(ctx); err != nil {',
        '\t\t‹wri|writeJSON|t:writeJSON›(w, http.StatusServiceUnavailable, "db down")',
        '\t\treturn',
        '\t}',
        '\twriteJSON(w, http.StatusOK, "ready")',
        '}',
      ],
    },
    { do: 'save' },
    {
      do: 'shell',
      cmd: 'go build ./...',
      out: ['§d# side-project/internal/api', '§rinternal/api/health.go:13:17: undefined: context', '§rinternal/api/health.go:13:50: undefined: time'],
    },
    { do: 'add', after: 'import (', text: ['\t"context"'] },
    { do: 'add', after: '"net/http"', text: ['\t"time"'] },
    { do: 'save' },
    { do: 'find', query: 'server', path: server.path },
    { do: 'add', after: 'GET /healthz', text: ['\tmux.‹Han|HandleFunc|t:HandleFunc,Handler›("GET /readyz", s.ready)'] },
    { do: 'save' },
    {
      do: 'agent',
      who: 'claude',
      ask: 'viết table test cho /readyz',
      reply: [...read(health.path, 28), ...read(server.path, 25), ...wrote(healthTest), { k: 'say', t: 'Hai trường hợp: database sống và database chết.' }],
      writes: healthTest,
    },
    { do: 'shell', cmd: 'go test ./...', out: ['§d?   side-project/cmd/server  [no test files]', '§gok  side-project/internal/api    0.412s', '§gok  side-project/internal/store  0.187s'] },
  ],
};

const cache: FileDef = {
  path: 'internal/cache/cache.go',
  lang: 'go',
  text: `package cache

import "sync"

type Cache struct {
	mu    sync.RWMutex
	items map[string]string
}

func New() *Cache {
	return &Cache{items: make(map[string]string)}
}

func (c *Cache) Get(key string) (string, bool) {
	value, ok := c.items[key]
	return value, ok
}

func (c *Cache) Set(key, value string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.items[key] = value
}`,
};

const cacheGo: Script = {
  cwd: '~/code/side-project',
  branch: 'cache',
  label: 'Code Go bằng neovim',
  bubbles: ['Codex soi kỹ thật', 'Khoá trước, đọc sau'],
  open: [cache, server],
  files: [],
  noise: [],
  acts: [
    {
      do: 'agent',
      who: 'codex',
      ask: 'soát lỗi file này giúp tôi',
      reply: [
        { k: 'tool', t: 'Explored' },
        { k: 'out', t: 'Read cache.go' },
        { k: 'say', t: 'Get đọc map mà không khoá, nên sẽ đụng với Set khi chạy song song. Thêm RLock và RUnlock ở đầu hàm.' },
      ],
    },
    { do: 'add', after: 'Get(key string)', text: ['\tc.mu.RLock()', '\tdefer c.mu.RUnlock()'] },
    { do: 'save' },
    { do: 'shell', cmd: 'go test -race ./internal/cache', out: ['§gok  side-project/internal/cache  1.318s'] },
  ],
};

// ---------- Python: đo homelab ----------

const disk: FileDef = {
  path: 'exporter/disk.py',
  lang: 'python',
  text: `"""Đo dung lượng ổ đĩa cho Prometheus."""

import shutil
import time

from prometheus_client import Gauge, start_http_server

DISK_FREE = Gauge("homelab_disk_free_bytes", "Dung lượng trống", ["mount"])
MOUNTS = ["/", "/data"]


def collect() -> None:
    for mount in MOUNTS:
        usage = shutil.disk_usage(mount)
        DISK_FREE.labels(mount).set(usage.free)


if __name__ == "__main__":
    start_http_server(9105)
    while True:
        collect()
        time.sleep(15)`,
};

const homelabPy: Script = {
  cwd: '~/homelab',
  branch: 'main',
  label: 'Code Python bằng neovim',
  bubbles: ['Ổ /data sắp đầy rồi', 'Đo được thì mới yên tâm'],
  open: [{ path: 'docker-compose.yml', lang: 'yaml', text: 'services:\n  pihole:\n    image: pihole/pihole:latest\n    restart: unless-stopped\n  exporter:\n    build: ./exporter\n    ports:\n      - "9105:9105"' }],
  files: [disk],
  noise: [],
  acts: [
    { do: 'oil', dir: 'exporter/', entries: ['../', 'Dockerfile', 'disk.py', 'requirements.txt'], pick: 'disk.py', path: disk.path },
    { do: 'add', after: 'DISK_FREE = Gauge', text: ['DISK_USED = ‹Gau|Gauge|t:Gauge›("homelab_disk_used_ratio", "Tỉ lệ đã dùng", ["mount"])'] },
    { do: 'add', after: 'set(usage.free)', text: ['        ‹DISK_U|DISK_USED|t:DISK_USED,DISK_FREE›.labels(mount).set(usage.used / usage.total)'] },
    { do: 'save' },
    { do: 'shell', cmd: 'docker compose up -d --build exporter', out: ['§d[+] Building 6.2s (9/9) FINISHED', '§g ✓ Container homelab-exporter-1  Started'] },
    { do: 'shell', cmd: 'curl -s localhost:9105/metrics | grep used', out: ['§d# TYPE homelab_disk_used_ratio gauge', 'homelab_disk_used_ratio{mount="/"} 0.41', 'homelab_disk_used_ratio{mount="/data"} 0.73'] },
  ],
};

// ---------- TSX: blog viết ở quán cà phê ----------

const postCard: FileDef = {
  path: 'src/components/PostCard.tsx',
  lang: 'typescriptreact',
  text: `import type { Post } from '../lib/posts';

interface Props {
  post: Post;
}

export function PostCard({ post }: Props) {
  return (
    <article className="card">
      <a href={\`/posts/\${post.slug}\`}>
        <h2>{post.title}</h2>
      </a>
      <p>{post.summary}</p>
    </article>
  );
}`,
};

const readingTime: FileDef = {
  path: 'src/lib/readingTime.ts',
  lang: 'typescript',
  text: `const WORDS_PER_MINUTE = 200;

/** Số phút đọc hết một bài, ít nhất là 1. */
export function readingTime(text: string): number {
  const words = text.trim().split(/\\s+/).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}`,
};

const blogTsx: Script = {
  cwd: '~/code/blog',
  branch: 'the-bai-viet',
  label: 'Code TypeScript bằng neovim',
  bubbles: ['Thẻ bài viết thiếu cái ngày', '☕ Nâu đá'],
  open: [postCard],
  files: [],
  noise: ['src/lib/posts.ts', 'src/lib/date.ts', 'src/pages/index.tsx', 'src/components/Header.tsx'],
  acts: [
    { do: 'add', after: '</a>', text: ['      <time dateTime={post.‹da|date|f:date›}>{formatDate(post.date)}</time>'] },
    { do: 'diag', line: 'formatDate(', sev: 'E', msg: "Cannot find name 'formatDate'." },
    { do: 'add', after: "from '../lib/posts'", text: ["import { ‹form|formatDate|m:formatDate› } from '../lib/date';"] },
    { do: 'fixed' },
    { do: 'save', format: true },
    {
      do: 'agent',
      who: 'claude',
      ask: 'viết hàm tính số phút đọc một bài',
      reply: [...wrote(readingTime, 5), { k: 'say', t: 'Tính 200 từ một phút, bài ngắn mấy cũng ghi 1 phút.' }],
      writes: readingTime,
    },
    { do: 'shell', cmd: 'pnpm typecheck', out: ['§d> blog@0.3.0 typecheck', '§d> tsc --noEmit', ''] },
  ],
};

const k8sPost: FileDef = {
  path: 'content/posts/k8s-o-nha.md',
  lang: 'markdown',
  text: `# Dựng cụm Kubernetes ở nhà bằng 3 con Raspberry Pi

Cuối tuần rảnh, mình ra quán cà phê ngồi viết lại quá trình dựng homelab.

## 1. Chuẩn bị

- 3 x Raspberry Pi 5 (8GB)
- 1 x switch 5 cổng`,
};

const blogPost: Script = {
  cwd: '~/code/blog',
  branch: 'viet-bai-moi',
  label: 'Viết blog bằng neovim',
  bubbles: ['Viết nốt bài blog', 'Câu này hơi dài…'],
  open: [k8sPost],
  files: [],
  noise: [],
  acts: [
    {
      do: 'add',
      after: 'switch 5 cổng',
      text: ['- 3 x thẻ nhớ 64GB, mua dư một cái phòng khi hỏng', '', '## 2. Cài k3s', '', 'Trên máy chính chạy `curl -sfL https://get.k3s.io | sh -`,', 'rồi lấy **token** để hai máy còn lại nhập cụm.'],
    },
    { do: 'save', format: true },
  ],
};

/** Khoá dùng được cho `?nvim=` trên địa chỉ, để xem ngay một buổi. */
export const PROJECTS = { ts: apiTs, py: logPy, yaml: deployYaml, go: apiGo, codex: cacheGo, exporter: homelabPy, tsx: blogTsx, md: blogPost } satisfies Record<string, Script>;
