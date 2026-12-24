import { describe, expect, it } from 'vitest';
import { autopairs, Editor, parseLine, type EditorState, type Host } from './editor';
import { PROJECTS } from './projects';
import { highlight } from './syntax';
import { NvimView } from './view';

/** Màn hình 3D, bản phóng to trên máy tính, và điện thoại dọc. */
const SIZES = [
  [88, 23],
  [108, 28],
  [50, 34],
];

function play(name: keyof typeof PROJECTS, each: (s: EditorState) => void, interrupted = () => false) {
  let frames = 0;
  const host: Host = { key: () => {}, enter: () => {}, changed: () => each(editor.state), interrupted };
  const editor = new Editor(PROJECTS[name], host);
  let seconds = 0;
  for (const wait of editor.play()) {
    seconds += wait;
    if (frames++ > 20000) throw new Error('kịch bản không kết thúc');
  }
  return { editor, seconds };
}

const text = (e: Editor, path: string) => e.state.bufs.find((b) => b.path === path)!.lines.join('\n');

describe('neovim', () => {
  it.each(Object.keys(PROJECTS) as (keyof typeof PROJECTS)[])('kịch bản %s chạy hết và luôn vẽ đủ ô', (name) => {
    const views = SIZES.map(() => new NvimView());
    const { editor, seconds } = play(name, (s) => {
      SIZES.forEach(([cols, rows], i) => {
        const f = views[i].render(s, cols, rows);
        expect(f.rows).toHaveLength(rows);
        for (const row of f.rows) {
          const line = row.map((r) => r.t).join('');
          if ([...line].length !== cols || /[‹›§\t\n]/.test(line)) throw new Error(`${cols} cột, dòng hỏng: "${line}"`);
        }
        const c = f.cursor!;
        if (c.r < 0 || c.r >= rows || c.c < 0 || c.c >= cols) throw new Error(`con trỏ ra ngoài: ${c.r},${c.c} trên ${cols}x${rows}`);
      });
    });
    expect(seconds).toBeGreaterThan(8);
    for (const b of editor.state.bufs) {
      expect(b.modified, b.path).toBe(false);
      expect(b.diags, b.path).toEqual([]);
      expect(b.signs).toHaveLength(b.lines.length);
    }
  });

  it('gõ ra đúng code TypeScript, Python và Go', () => {
    const ts = text(play('ts', () => {}).editor, 'src/orders/orders.service.ts');
    expect(ts).toContain('  async findRecent(limit: number) {\n    return this.prisma.order.findMany({\n');
    const py = text(play('py', () => {}).editor, 'report.py');
    expect(py).toContain('    return Counter(bad).most_common(limit)\n\n\nif __name__');
    const go = text(play('go', () => {}).editor, 'internal/api/health.go');
    expect(go).toContain('import (\n\t"context"\n\t"encoding/json"\n\t"net/http"\n\t"time"\n)');
    expect(go).toContain('\n\nfunc (s *Server) ready(w http.ResponseWriter, r *http.Request) {\n');
  });

  it('khung gợi ý hiện ngay dưới chữ đang gõ', () => {
    const view = new NvimView();
    let seen: string[] = [];
    play('ts', (s) => {
      if (s.popup?.k !== 'menu' || seen.length > 0) return;
      seen = view.render(s, 108, 28).rows.map((row) => row.map((r) => r.t.replace(/[\u{f0000}-\u{fffff}]/gu, '?')).join(''));
    });
    const at = seen.findIndex((l) => l.includes('return this.prisma.order.fi'));
    expect(seen[at + 1]).toContain('findMany');
    expect(seen[at + 2]).toContain('findFirst');
    expect(seen[at + 1].indexOf('findMany')).toBe(seen[at].indexOf('fi', seen[at].indexOf('order.')));
  });

  it('Claude tạo file mới và file đó mở ra trong neovim', () => {
    const { editor } = play('go', () => {});
    expect(text(editor, 'internal/api/health_test.go')).toContain('func TestReady');
  });

  it('có sự cố thì thoát ngay bằng :qa!', () => {
    let n = 0;
    let last = '';
    const { seconds } = play('ts', (s) => (last = s.popup?.k === 'cmd' ? s.popup.text : last), () => ++n > 60);
    expect(last).toBe('qa!');
    expect(seconds).toBeLessThan(20);
  });

  it('tự đóng ngoặc như nvim-autopairs, chỉ khi dòng có ngoặc đóng', () => {
    expect(autopairs("  @Get('", "recent')")).toBe("')");
    expect(autopairs('func ready() {', '')).toBe('');
  });

  it('tách đoạn gõ tay và đoạn nhận từ khung gợi ý', () => {
    const { plain, pieces } = parseLine('order.‹findM|findMany|m:findMany,findFirst›({');
    expect(plain).toBe('order.findMany({');
    expect(pieces).toHaveLength(3);
  });

  it('chú thích khối tô một màu, còn trong Python thì không phải chú thích', () => {
    expect(highlight('/** Ít nhất là 1. */', 'typescript')).toHaveLength(1);
    expect(highlight('x = a /* b', 'python').map((r) => r.t).join('')).toBe('x = a /* b');
    expect(highlight('a // b # c', 'python').map((r) => r.t).join('')).toBe('a // b # c');
  });

  it('tô màu không làm mất chữ', () => {
    for (const p of Object.values(PROJECTS)) {
      for (const f of p.open) for (const l of f.text.split('\n')) expect(highlight(l, f.lang).map((r) => r.t).join('')).toBe(l);
    }
  });
});
