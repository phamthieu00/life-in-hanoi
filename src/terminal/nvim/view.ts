import { C, type Run, type Style } from './cobalt';
import type { AgentLine, Buf, EditorState } from './editor';
import { highlight, type Lang } from './syntax';

/** Một khung hình của neovim: lưới chữ và con trỏ. */
export interface Frame {
  rows: Run[][];
  cursor: { r: number; c: number; bar: boolean } | null;
}

/** Biểu tượng theo loại file (nvim-web-devicons), nằm trong font term-symbols.woff2. */
const ICONS: Record<Lang, [string, string]> = {
  typescript: ['\ue628', '#519aba'],
  typescriptreact: ['\ue7ba', '#1354bf'],
  python: ['\ue606', '#ffbc03'],
  go: ['\ue627', '#00add8'],
  yaml: ['\ue6a8', '#a7b4c0'],
  markdown: ['\uf48a', '#dddddd'],
  oil: ['\uf07b', C.blue],
};

const KIND_ICONS: Record<string, string> = { Method: '\u{f0295}', Field: '\u{f0722}', Variable: '\u{f01a6}', Text: '\u{f027f}' };

const EXT: Record<string, Lang> = { ts: 'typescript', tsx: 'typescriptreact', py: 'python', go: 'go', yaml: 'yaml', yml: 'yaml', md: 'markdown' };

const SHELL_COLORS: Record<string, string> = { r: C.red, g: C.green, y: C.yellow, d: C.grey, b: C.blue, m: C.lightPink };

const width = (runs: Run[]) => runs.reduce((n, r) => n + [...r.t].length, 0);
const base = (path: string) => path.replace(/\/$/, '').split('/').pop() ?? path;
/** Tab rộng 2 ô như `tabstop` trong cấu hình. */
const expand = (s: string) => s.replaceAll('\t', '  ');

function iconFor(path: string): Run {
  const [t, c] = path.endsWith('/') ? ICONS.oil : (ICONS[EXT[path.split('.').pop() ?? '']] ?? ['\u25a0', C.grey]);
  return { t, c };
}

interface Cell extends Style {
  t: string;
}

class Grid {
  readonly cells: Cell[][];

  constructor(
    readonly cols: number,
    readonly rows: number,
  ) {
    this.cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ t: ' ', c: C.white, bg: C.bg })));
  }

  fill(r: number, c: number, w: number, h: number, bg: string): void {
    for (let y = Math.max(0, r); y < Math.min(this.rows, r + h); y++) {
      for (let x = Math.max(0, c); x < Math.min(this.cols, c + w); x++) this.cells[y][x] = { t: ' ', c: C.white, bg };
    }
  }

  /** Viết các đoạn chữ từ ô (r, c), cắt ở cột `max`. Không có `bg` thì giữ nền sẵn có. */
  put(r: number, c: number, runs: Run[], max = this.cols): number {
    if (r < 0 || r >= this.rows) return c;
    for (const run of runs) {
      for (const t of run.t) {
        if (c >= Math.min(max, this.cols)) return c;
        if (c >= 0) this.cells[r][c] = { t, c: run.c, bg: run.bg ?? this.cells[r][c].bg, b: run.b, i: run.i };
        c++;
      }
    }
    return c;
  }

  /** Khung bo góc có tiêu đề ở giữa cạnh trên. */
  box(r: number, c: number, w: number, h: number, title: Run, color: string = C.blue): void {
    this.fill(r, c, w, h, C.bg);
    const edge = { c: color };
    this.put(r, c, [{ t: `╭${'─'.repeat(w - 2)}╮`, ...edge }]);
    for (let y = 1; y < h - 1; y++) {
      this.put(r + y, c, [{ t: '│', ...edge }]);
      this.put(r + y, c + w - 1, [{ t: '│', ...edge }]);
    }
    this.put(r + h - 1, c, [{ t: `╰${'─'.repeat(w - 2)}╯`, ...edge }]);
    if (title.t) this.put(r, c + Math.floor((w - width([title])) / 2), [title]);
  }

  /** Gộp các ô liền nhau cùng kiểu thành đoạn. */
  runs(): Run[][] {
    return this.cells.map((row) => {
      const out: Run[] = [];
      for (const cell of row) {
        const last = out[out.length - 1];
        if (last && last.c === cell.c && last.bg === cell.bg && !last.b === !cell.b && !last.i === !cell.i) last.t += cell.t;
        else out.push({ ...cell });
      }
      return out;
    });
  }
}

/** Ngắt dòng theo từ cho khung hẹp; từ quá dài thì cắt ngang. */
export function wrap(text: string, w: number): string[] {
  const out: string[] = [];
  let line = '';
  for (let word of text.split(' ')) {
    while (word.length > w) {
      if (line) out.push(line);
      line = '';
      out.push(word.slice(0, w));
      word = word.slice(w);
    }
    if (!line) line = word;
    else if (line.length + 1 + word.length <= w) line += ` ${word}`;
    else {
      out.push(line);
      line = word;
    }
  }
  out.push(line);
  return out;
}

/** Một nơi hiển thị neovim. Giữ vị trí cuộn riêng vì mỗi nơi có số dòng khác nhau. */
export class NvimView {
  private tops = new WeakMap<Buf, number>();
  private g = new Grid(1, 1);
  private cursor: Frame['cursor'] = null;

  render(s: EditorState, cols: number, rows: number): Frame {
    const g = (this.g = new Grid(cols, rows));
    this.cursor = null;
    const bottom = rows - 1;
    const shellH = s.shell ? Math.min(15, Math.floor((rows - 2) * 0.45)) : 0;
    // Khung trợ lý chiếm 35% bên phải; màn hình hẹp thì chiếm hết chỗ.
    const panelW = s.panel ? (cols < 72 ? cols : Math.floor(cols * 0.35)) : 0;
    const codeW = panelW ? Math.max(0, cols - panelW - 1) : cols;
    const mainH = bottom - 1 - (shellH ? shellH + 1 : 0);

    this.tabs(s, cols);
    if (codeW > 0) this.code(s, 1, codeW, mainH);
    if (s.panel) {
      if (codeW > 0) for (let r = 1; r <= mainH; r++) g.put(r, codeW, [{ t: '│', c: C.blue }]);
      this.panel(s, 1, cols - panelW, panelW, mainH);
    }
    if (s.shell) {
      g.put(mainH + 1, 0, [{ t: '─'.repeat(cols), c: C.blue }]);
      this.shell(s, mainH + 2, cols, shellH);
    }
    this.status(s, bottom, cols);
    this.popup(s, cols, bottom);
    if (s.toast) {
      const t = ` ${s.toast} `;
      g.put(bottom - 1, Math.max(0, cols - t.length), [{ t, c: C.white, bg: C.dark }]);
    }
    return { rows: g.runs(), cursor: this.cursor };
  }

  /** Dải tab của bufferline, kiểu cạnh xiên. */
  private tabs(s: EditorState, cols: number): void {
    const g = this.g;
    g.fill(0, 0, cols, 1, C.line);
    const tabs = s.bufs.map((b, i) => {
      const on = i === s.cur;
      const bg = on ? C.bg : C.dark;
      const errors = b.diags.length;
      const name: Style = on ? { c: C.yellow, b: true } : { c: C.deepBlue, i: true };
      return [
        { t: '\ue0ba', c: bg, bg: C.line },
        { t: ' ', c: C.white, bg },
        { ...iconFor(b.path), bg },
        { t: ` ${base(b.path)} `, ...name, bg },
        ...(errors ? [{ t: `(${errors}) `, c: C.red, bg }] : []),
        ...(b.modified ? [{ t: '● ', c: C.green, bg }] : []),
        { t: '\ue0bc', c: bg, bg: C.line },
      ] satisfies Run[];
    });
    // Không đủ chỗ thì bỏ bớt tab bên trái để tab đang mở luôn hiện.
    let from = 0;
    while (from < s.cur && tabs.slice(from, s.cur + 1).reduce((n, t) => n + width(t), 0) > cols) from++;
    let c = 0;
    for (const tab of tabs.slice(from)) c = g.put(0, c, tab);
  }

  private code(s: EditorState, r0: number, w: number, h: number): void {
    const g = this.g;
    const b = s.bufs[s.cur];
    const off = Math.min(8, Math.floor((h - 1) / 2));
    let top = this.tops.get(b) ?? 0;
    if (b.r < top + off) top = b.r - off;
    if (b.r > top + h - 1 - off) top = b.r - h + 1 + off;
    top = Math.max(0, Math.min(top, Math.max(0, b.lines.length - h)));
    this.tops.set(b, top);

    const numW = Math.max(3, String(b.lines.length).length);
    const left = 2 + numW + 1;
    const curC = expand(b.lines[b.r].slice(0, b.c)).length;
    const shift = Math.max(0, curC - (w - left - 2));
    for (let y = 0; y < h; y++) {
      const n = top + y;
      if (n >= b.lines.length) break;
      const here = n === b.r;
      const r = r0 + y;
      if (here) g.fill(r, 0, w, 1, C.line);
      const diags = b.diags.filter((d) => b.lines[n].includes(d.line));
      const sign = b.signs[n];
      if (diags.length > 0) g.put(r, 0, [{ t: diags[0].sev, c: diags[0].sev === 'E' ? C.red : C.yellow }]);
      else if (sign) g.put(r, 0, [{ t: '┃', c: sign === '+' ? C.green : C.yellow }]);
      const num = here ? String(n + 1).padEnd(numW) : String(Math.abs(n - b.r)).padStart(numW);
      g.put(r, 2, [here ? { t: num, c: C.yellow, b: true } : { t: num, c: C.grey }]);
      const runs = highlight(expand(b.lines[n]), b.lang);
      if (b.lang === 'oil') runs.unshift({ ...iconFor(b.lines[n]) }, { t: ' ', c: C.white });
      for (const d of diags) runs.push({ t: `    ■ ${d.msg}`, c: d.sev === 'E' ? C.red : C.yellow });
      g.put(r, left, shift > 0 ? cut(runs, shift) : runs, w);
    }
    const icon = b.lang === 'oil' ? 2 : 0;
    this.cursor = { r: r0 + b.r - top, c: Math.min(w - 1, left + icon + curC - shift), bar: s.mode === 'INSERT' };
  }

  private status(s: EditorState, r: number, cols: number): void {
    const g = this.g;
    const b = s.bufs[s.cur];
    const e = b.diags.filter((d) => d.sev === 'E').length;
    const w = b.diags.length - e;
    const name = s.panel ? (s.panel.who === 'claude' ? 'claude' : 'codex') : s.shell ? 'zsh' : cols < 72 ? base(b.path) : b.path;
    const bg = C.line;
    g.fill(r, 0, cols, 1, bg);
    const pct = Math.round(((b.r + 1) / b.lines.length) * 100);
    const place = `${b.r + 1}:${b.c + 1} ${pct}% `;
    const right: Run[] = [{ t: `E:${e} W:${w} `, c: C.orange }, { t: cols < 72 ? place : `${b.lang} ${place}`, c: C.yellow }];
    const start = cols - width(right);
    const leftRuns: Run[] = [
      { t: ` ${s.mode} `, c: C.lightGreen, b: true },
      ...(cols < 72 ? [] : [{ t: `branch:${s.branch} `, c: C.blue }]),
      { t: `${name}${b.modified && !s.panel && !s.shell ? '[+]' : ''}`, c: C.yellow },
    ];
    g.put(r, 0, leftRuns, start - 1);
    g.put(r, start, right);
  }

  /** Claude Code hoặc Codex chạy trong cửa sổ dọc bên phải. */
  private panel(s: EditorState, r0: number, c0: number, w: number, h: number): void {
    const g = this.g;
    const p = s.panel!;
    const claude = p.who === 'claude';
    const inner = w - 2;
    const dim: Style = { c: C.grey };
    const head: Run[][] = claude
      ? [
          [{ t: ' ▐▛███▜▌  ', c: C.claude }, { t: 'Claude Code', c: C.white, b: true }],
          [{ t: '▝▜█████▛▘ ', c: C.claude }, { t: s.cwd, ...dim }],
          [{ t: '  ▘▘ ▝▝', c: C.claude }],
        ]
      : [[{ t: '>_ ', ...dim }, { t: 'OpenAI Codex', c: C.white, b: true }], [{ t: s.cwd, ...dim }], []];

    const body: Run[][] = [];
    const block = (t: string, first: Run, style: Style) => {
      const pad = width([first]);
      wrap(t, inner - pad).forEach((line, i) => body.push([i === 0 ? first : { t: ' '.repeat(pad), c: C.white }, { t: line, ...style }]));
    };
    const dot = claude ? '● ' : '• ';
    const draw = (l: AgentLine) => {
      if (l.k !== 'add' && l.k !== 'del' && l.k !== 'out' && body.length > 0) body.push([]);
      if (l.k === 'ask') block(l.t, { t: '> ', ...dim }, { c: C.white, bg: C.hover });
      else if (l.k === 'tool') block(l.t, { t: dot, c: C.green }, { c: C.white, b: true });
      else if (l.k === 'say') block(l.t, { t: dot, c: C.white }, { c: C.white });
      else if (l.k === 'out') block(l.t, { t: '  └ ', ...dim }, dim);
      else {
        const line = `${l.k === 'add' ? '+' : '-'} ${expand(l.t)}`;
        body.push([{ t: '    ', c: C.white }, { t: [...line].slice(0, inner - 4).join('').padEnd(inner - 4), c: C.white, bg: l.k === 'add' ? C.addBg : C.delBg }]);
      }
    };
    p.lines.forEach(draw);
    if (p.busy) body.push([], [{ t: `* ${p.busy}…`, c: claude ? C.claude : C.cyan }]);

    // Ô nhập nằm ngay dưới nội dung, dính đáy khi nội dung dài.
    const typed = wrap(p.input, inner - 3);
    const footer = typed.length + 3;
    const all = [...head, [], ...body, []];
    const shown = all.slice(Math.max(0, all.length - (h - footer)));
    let r = r0;
    for (const row of shown) g.put(r++, c0 + 1, row, c0 + w - 1);
    const rule: Run = { t: '─'.repeat(inner), ...dim };
    g.put(r++, c0 + 1, [rule]);
    typed.forEach((line, i) => g.put(r + i, c0 + 1, [{ t: i === 0 ? '> ' : '  ', ...dim }, { t: line, c: C.white }]));
    r += typed.length;
    this.cursor = { r: r - 1, c: c0 + 3 + typed[typed.length - 1].length, bar: false };
    g.put(r++, c0 + 1, [rule]);
    if (claude) g.put(r, c0 + 3, [{ t: '? for shortcuts', ...dim }]);
  }

  /** Terminal của toggleterm ở đáy. */
  private shell(s: EditorState, r0: number, cols: number, h: number): void {
    const g = this.g;
    const sh = s.shell!;
    const prompt = (cmd: string): Run[] => [{ t: '➜ ', c: C.green }, { t: `${base(s.cwd)} `, c: C.cyan }, { t: cmd, c: C.white }];
    const rows = sh.lines.map((l): Run[] => {
      if (l.startsWith('§p')) return prompt(l.slice(2));
      if (l.startsWith('§')) return [{ t: l.slice(2), c: SHELL_COLORS[l[1]] ?? C.white }];
      return [{ t: l, c: C.white }];
    });
    const live = prompt(sh.input);
    rows.push(live);
    const shown = rows.slice(-h);
    shown.forEach((row, i) => g.put(r0 + i, 0, row));
    this.cursor = { r: r0 + shown.length - 1, c: Math.min(cols - 1, width(live)), bar: false };
  }

  private popup(s: EditorState, cols: number, bottom: number): void {
    const p = s.popup;
    if (!p) return;
    const g = this.g;
    if (p.k === 'find') {
      const w = Math.max(30, Math.floor(cols * 0.8));
      const h = Math.max(8, Math.floor(bottom * 0.85));
      const c = Math.floor((cols - w) / 2);
      const r = Math.max(1, Math.floor((bottom - h) / 2));
      const title = (t: string): Run => ({ t: ` ${t} `, c: C.yellow, bg: C.hover });
      const listH = h - 3;
      g.box(r, c, w, listH, title('Results'));
      const room = listH - 2;
      p.items.slice(0, room).forEach((path, i) => {
        const y = r + listH - 2 - i;
        const on = i === 0;
        if (on) g.fill(y, c + 1, w - 2, 1, C.hover);
        g.put(y, c + 1, [{ t: on ? '> ' : '  ', c: C.blue }, iconFor(path), { t: ' ', c: C.white }, ...matched(path, p.query, on ? C.blue : C.white)], c + w - 1);
      });
      const y = r + listH;
      g.box(y, c, w, 3, title('Find Files'));
      g.put(y + 1, c + 1, [{ t: '> ', c: C.orange }, { t: p.query, c: C.white }]);
      const count = `${p.items.length} / ${p.total}`;
      g.put(y + 1, c + w - 2 - count.length, [{ t: count, c: C.dirtyBlue }]);
      this.cursor = { r: y + 1, c: c + 3 + p.query.length, bar: true };
    } else if (p.k === 'keys') {
      const colW = Math.min(30, Math.max(24, Math.floor((cols - 2) / 3)));
      const per = Math.max(1, Math.floor((cols - 2) / colW));
      const lines = Math.ceil(p.items.length / per);
      const r = bottom - lines - 3;
      g.fill(r, 0, cols, lines + 3, C.dark);
      p.items.forEach(([key, text], i) => {
        const c = 2 + Math.floor(i / lines) * colW;
        const group = text.startsWith('+');
        g.put(r + 1 + (i % lines), c, [{ t: key, c: C.pink }, { t: ' ➜ ', c: C.green }, { t: text, c: group ? C.blue : C.yellow, i: group }], c + colW - 1);
      });
      g.put(r + lines + 2, 2, [{ t: p.title, c: C.pink }]);
      g.put(r + lines + 2, Math.max(16, cols - 24), [{ t: '<esc> close  <bs> back', c: C.dirtyBlue }]);
    } else if (p.k === 'menu' && this.cursor) {
      const w = Math.max(...p.items.map((i) => i.text.length)) + 5;
      const at = this.cursor;
      const c = Math.max(0, Math.min(cols - w, at.c - p.typed - 3));
      const below = at.r + 1 + p.items.length <= bottom;
      p.items.forEach((item, i) => {
        const r = below ? at.r + 1 + i : at.r - p.items.length + i;
        const bg = i === 0 ? C.hover : C.dark;
        g.fill(r, c, w, 1, bg);
        g.put(r, c + 1, [
          { t: KIND_ICONS[item.kind] ?? ' ', c: item.kind === 'Text' ? C.lightGreen : C.lightPink },
          { t: ' ', c: C.white },
          { t: item.text.slice(0, p.typed), c: C.yellow, b: true },
          { t: item.text.slice(p.typed), c: C.white, b: i === 0 },
        ]);
      });
    } else if (p.k === 'cmd') {
      const w = Math.min(60, cols - 4);
      const c = Math.floor((cols - w) / 2);
      const r = Math.min(3, bottom - 3);
      g.box(r, c, w, 3, { t: ' Cmdline ', c: C.blue });
      g.put(r + 1, c + 2, [{ t: '\uf054 ', c: C.blue }, { t: p.text, c: C.white }]);
      this.cursor = { r: r + 1, c: c + 4 + p.text.length, bar: false };
    }
  }
}

/** Bỏ `n` ký tự đầu của dòng khi cuộn ngang. */
function cut(runs: Run[], n: number): Run[] {
  const out: Run[] = [];
  for (const run of runs) {
    const chars = [...run.t];
    if (n < chars.length) out.push({ ...run, t: chars.slice(n).join('') });
    n = Math.max(0, n - chars.length);
  }
  return out;
}

/** Tô sáng các chữ khớp với từ khoá, dò từ cuối lên vì tên file nằm cuối đường dẫn. */
function matched(path: string, query: string, color: string): Run[] {
  let i = query.length - 1;
  const out: Run[] = [];
  for (const t of [...path].reverse()) {
    const hit = i >= 0 && t.toLowerCase() === query[i];
    if (hit) i--;
    out.unshift({ t, c: hit ? C.yellow : color, b: hit });
  }
  return out;
}
