import type { Lang } from './syntax';

/** Lỗi/cảnh báo do language server gắn vào một dòng. */
export interface Diag {
  line: string;
  sev: 'E' | 'W';
  msg: string;
}

export interface FileDef {
  path: string;
  lang: Lang;
  text: string;
}

/** Dòng trong khung của Claude Code / Codex. */
export interface AgentLine {
  /** ask: câu hỏi, tool: gọi công cụ, out: kết quả, add/del: dòng thêm/xoá, say: câu trả lời. */
  k: 'ask' | 'tool' | 'out' | 'add' | 'del' | 'say';
  t: string;
}

export type Who = 'claude' | 'codex';

/**
 * Một thao tác trong neovim. Phím tắt đúng theo cấu hình trên máy (leader là phím cách).
 * Chuỗi dạng ‹gõ|nhận|loại:gợi ý 1,gợi ý 2› nghĩa là gõ vài chữ đầu rồi chọn trong khung gợi ý của blink.cmp.
 */
export type Act =
  /** <leader>ff: tìm và mở file bằng telescope. */
  | { do: 'find'; query: string; path: string }
  /** <leader>fe: mở cây thư mục bằng oil. */
  | { do: 'oil'; dir: string; entries: string[]; pick: string; path: string }
  /** Mở dòng mới dưới dòng chứa `after` (cộng thêm `plus` dòng) và gõ. */
  | { do: 'add'; after: string; plus?: number; text: string[] }
  /** Đổi `from` thành `to` trên dòng chứa `line`. */
  | { do: 'swap'; line: string; from: string; to: string }
  | ({ do: 'diag' } & Diag)
  /** Xoá hết lỗi đã sửa. */
  | { do: 'fixed' }
  /** <leader>cf nếu `format`, rồi <C-s>. */
  | { do: 'save'; format?: boolean }
  /** <C-\>: chạy lệnh trong toggleterm. */
  | { do: 'shell'; cmd: string; out: string[] }
  /** <leader>ac hoặc <leader>ax: nhờ trợ lý AI; `writes` là file nó tạo ra. */
  | { do: 'agent'; who: Who; ask: string; reply: AgentLine[]; writes?: FileDef };

export interface Script {
  cwd: string;
  branch: string;
  /** Các file mở sẵn; neovim khôi phục phiên trước bằng persistence. */
  open: FileDef[];
  /** Các file khác trong dự án, để telescope tìm ra. */
  files: FileDef[];
  /** Tên file khác chỉ để danh sách tìm kiếm trông thật. */
  noise: string[];
  /** Mô tả ngắn hiện trên thanh trạng thái của trang web. */
  label: string;
  /** Câu nhân vật nghĩ thầm trong lúc code. */
  bubbles: string[];
  acts: Act[];
}

export interface Buf {
  path: string;
  lang: Lang;
  lines: string[];
  /** Dấu gitsigns ở lề của từng dòng. */
  signs: ('' | '+' | '~')[];
  modified: boolean;
  r: number;
  c: number;
  diags: Diag[];
}

export interface MenuItem {
  kind: string;
  text: string;
}

export interface Panel {
  who: Who;
  lines: AgentLine[];
  input: string;
  busy: string;
}

export type Popup =
  | null
  | { k: 'find'; query: string; items: string[]; total: number }
  | { k: 'keys'; title: string; items: [string, string][] }
  | { k: 'menu'; items: MenuItem[]; typed: number }
  | { k: 'cmd'; text: string };

export interface EditorState {
  cwd: string;
  branch: string;
  bufs: Buf[];
  cur: number;
  mode: 'NORMAL' | 'INSERT' | 'COMMAND' | 'TERMINAL';
  popup: Popup;
  panel: Panel | null;
  shell: null | { lines: string[]; input: string };
  toast: string;
}

/** Những gì trình soạn thảo cần từ terminal chứa nó. */
export interface Host {
  key(back?: boolean): void;
  enter(): void;
  changed(): void;
  /** Có việc gấp (sự cố): bỏ dở và thoát ngay. */
  interrupted(): boolean;
}

type Play = Generator<number, void, void>;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Bảng phím tắt của which-key, lấy từ cấu hình thật. */
const KEYS: Record<string, [string, string][]> = {
  '<leader>': [
    ['a', '+AI agents'],
    ['b', '+Buffers'],
    ['c', '+Code'],
    ['f', '+Find / filesystem'],
    ['g', '+Git'],
    ['h', '+Git hunks'],
    ['q', 'Quit window'],
    ['s', 'Horizontal split'],
    ['v', 'Vertical split'],
    ['w', 'Save file'],
  ],
  '<leader>a': [
    ['b', 'Codex: add current buffer'],
    ['c', 'Claude Code: toggle'],
    ['x', 'Codex: focus or hide'],
  ],
  '<leader>c': [
    ['a', 'Code action'],
    ['C', 'Claude Code: continue'],
    ['f', 'Code format'],
    ['h', 'Toggle inlay hints'],
  ],
  '<leader>f': [
    ['b', 'Find buffers'],
    ['d', 'Find diagnostics'],
    ['e', 'Explore files'],
    ['f', 'Find files'],
    ['g', 'Live grep'],
    ['r', 'Recent files'],
    ['s', 'Find document symbols'],
  ],
};

const CLOSER: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

/** Phần đóng ngoặc nvim-autopairs tự thêm: chỉ những dấu mà phần chưa gõ `rest` thật sự có. */
export function autopairs(typed: string, rest: string): string {
  const stack: string[] = [];
  let quote = '';
  for (const ch of typed) {
    if (quote) {
      if (ch === quote) {
        quote = '';
        stack.pop();
      }
    } else if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      stack.push(ch);
    } else if (CLOSER[ch]) stack.push(CLOSER[ch]);
    else if (stack.length && ch === stack[stack.length - 1]) stack.pop();
  }
  let out = '';
  let from = 0;
  for (const ch of stack.reverse()) {
    const at = rest.indexOf(ch, from);
    if (at < 0) continue;
    out += ch;
    from = at + 1;
  }
  return out;
}

interface Piece {
  /** Chữ gõ tay. */
  type: string;
  /** Chữ nhận từ khung gợi ý (đã gồm phần gõ tay). */
  accept?: string;
  items?: MenuItem[];
}

const KIND: Record<string, string> = { m: 'Method', f: 'Field', v: 'Variable', t: 'Text', c: 'Class' };

/** Tách dòng thành đoạn gõ tay và đoạn dùng gợi ý. */
export function parseLine(src: string): { plain: string; pieces: Piece[] } {
  const pieces: Piece[] = [];
  let plain = '';
  for (const part of src.split(/(‹[^›]*›)/)) {
    if (!part) continue;
    if (!part.startsWith('‹')) {
      pieces.push({ type: part });
      plain += part;
      continue;
    }
    const [type, accept, menu] = part.slice(1, -1).split('|');
    const [kind, names] = menu.split(':');
    pieces.push({ type, accept, items: names.split(',').map((text) => ({ kind: KIND[kind], text })) });
    plain += accept;
  }
  return { plain, pieces };
}

const toBuf = (f: FileDef, isNew = false): Buf => {
  const lines = f.text.split('\n');
  return { path: f.path, lang: f.lang, lines, signs: lines.map(() => (isNew ? '+' : '')), modified: false, r: 0, c: 0, diags: [] };
};

/** Một phiên neovim: giữ trạng thái và tự thao tác theo kịch bản. */
export class Editor {
  readonly state: EditorState;
  /** Đang làm gì, hiện trên thanh trạng thái của trang web. */
  activity: string;

  constructor(
    private readonly script: Script,
    private readonly host: Host,
  ) {
    this.activity = script.label;
    this.state = {
      cwd: script.cwd,
      branch: script.branch,
      bufs: script.open.map((f) => toBuf(f)),
      cur: 0,
      mode: 'NORMAL',
      popup: null,
      panel: null,
      shell: null,
      toast: '',
    };
  }

  get bubbles(): string[] {
    return this.script.bubbles;
  }

  get buf(): Buf {
    return this.state.bufs[this.state.cur];
  }

  /** Chạy hết kịch bản rồi thoát; có việc gấp thì bỏ dở ngay tại chỗ. */
  *play(): Play {
    for (const wait of this.work()) {
      yield wait;
      if (this.host.interrupted()) {
        yield* this.quit('qa!');
        return;
      }
    }
    yield* this.quit(this.state.bufs.some((b) => b.modified) ? 'wqa' : 'qa');
  }

  private *work(): Play {
    yield rnd(0.8, 1.4);
    for (const act of this.script.acts) {
      yield* this.act(act);
      this.activity = this.script.label;
      yield rnd(0.6, 1.4);
    }
  }

  private set(patch: Partial<EditorState>): void {
    Object.assign(this.state, patch);
    this.host.changed();
  }

  private *press(pause = rnd(0.12, 0.28)): Play {
    this.host.key();
    yield pause;
  }

  /** Bấm chuỗi phím sau leader; dừng một nhịp cho which-key hiện bảng gợi ý phím. */
  private *leader(keys: string): Play {
    yield* this.press(0.25);
    let prefix = '<leader>';
    this.set({ popup: { k: 'keys', title: prefix, items: KEYS[prefix] } });
    yield rnd(0.4, 0.8);
    for (const key of keys) {
      yield* this.press(0.15);
      prefix += key;
      if (KEYS[prefix]) {
        this.set({ popup: { k: 'keys', title: prefix, items: KEYS[prefix] } });
        yield rnd(0.35, 0.7);
      }
    }
    this.set({ popup: null });
  }

  private *act(act: Act): Play {
    switch (act.do) {
      case 'find':
        yield* this.leader('ff');
        yield* this.find(act.query, act.path);
        break;
      case 'oil':
        yield* this.leader('fe');
        yield* this.oil(act.dir, act.entries, act.pick, act.path);
        break;
      case 'add':
        yield* this.goto(this.lineOf(act.after) + (act.plus ?? 0));
        yield* this.add(act.text);
        break;
      case 'swap':
        yield* this.swap(act.line, act.from, act.to);
        break;
      case 'diag':
        yield 0.6;
        this.buf.diags.push({ line: act.line, sev: act.sev, msg: act.msg });
        this.host.changed();
        yield rnd(1.6, 2.6);
        break;
      case 'fixed':
        yield 0.5;
        this.buf.diags = [];
        this.host.changed();
        break;
      case 'save':
        yield* this.save(act.format ?? false);
        break;
      case 'shell':
        yield* this.shell(act.cmd, act.out);
        break;
      case 'agent':
        yield* this.agent(act.who, act.ask, act.reply, act.writes);
        break;
    }
  }

  private lineOf(text: string): number {
    const at = this.buf.lines.findIndex((l) => l.includes(text));
    if (at < 0) throw new Error(`Không thấy "${text}" trong ${this.buf.path}`);
    return at;
  }

  private open(file: FileDef, isNew = false): void {
    let at = this.state.bufs.findIndex((b) => b.path === file.path);
    if (at < 0) at = this.state.bufs.push(toBuf(file, isNew)) - 1;
    this.set({ cur: at });
  }

  private *find(query: string, path: string): Play {
    const all = [...this.state.bufs.map((b) => b.path), ...this.script.files.map((f) => f.path), ...this.script.noise];
    const names = [...new Set(all)].filter((n) => n !== path);
    const match = (q: string) => {
      const hit = (n: string) => {
        let i = 0;
        for (const ch of n.toLowerCase()) if (ch === q[i]) i++;
        return i >= q.length;
      };
      // Từ hai chữ trở lên thì file cần tìm đứng đầu, giống cách fzf chấm điểm.
      const rest = names.filter(hit);
      return q.length > 1 ? [path, ...rest] : [...rest.slice(0, 2), path, ...rest.slice(2)];
    };
    const show = (q: string) => this.set({ mode: 'INSERT', popup: { k: 'find', query: q, items: match(q), total: names.length + 1 } });
    show('');
    yield rnd(0.4, 0.8);
    for (let i = 1; i <= query.length; i++) {
      show(query.slice(0, i));
      yield* this.press(rnd(0.07, 0.17));
    }
    yield rnd(0.5, 0.9);
    this.host.enter();
    this.set({ mode: 'NORMAL', popup: null });
    const file = this.script.files.find((f) => f.path === path);
    if (file) this.open(file);
    else this.set({ cur: this.state.bufs.findIndex((b) => b.path === path) });
    yield rnd(0.6, 1.2);
  }

  private *oil(dir: string, entries: string[], pick: string, path: string): Play {
    this.open({ path: dir, lang: 'oil', text: entries.join('\n') });
    yield rnd(0.6, 1);
    while (this.buf.lines[this.buf.r] !== pick) {
      this.buf.r++;
      yield* this.press(rnd(0.1, 0.2));
    }
    yield rnd(0.3, 0.6);
    this.host.enter();
    // Oil dùng lại cửa sổ cũ, mở file xong thì danh sách biến mất.
    this.state.bufs.splice(this.state.cur, 1);
    const file = this.script.files.find((f) => f.path === path);
    if (file) this.open(file);
    yield rnd(0.6, 1);
  }

  /** Nhảy tới dòng theo số dòng tương đối: vài nhịp bấm rồi tới nơi. */
  private *goto(row: number): Play {
    const b = this.buf;
    const from = b.r;
    if (from !== row) {
      for (const _ of String(Math.abs(row - from))) yield* this.press(0.12);
      yield* this.press(0.1);
      b.r = row;
    }
    b.c = b.lines[row].length - b.lines[row].trimStart().length;
    this.host.changed();
    yield rnd(0.3, 0.7);
  }

  private *add(text: string[]): Play {
    const b = this.buf;
    // Phím o: mở dòng mới bên dưới.
    yield* this.press(0.15);
    this.set({ mode: 'INSERT' });
    for (const src of text) {
      const { plain, pieces } = parseLine(src);
      b.r++;
      b.lines.splice(b.r, 0, '');
      b.signs.splice(b.r, 0, '+');
      b.modified = true;
      const indent = plain.slice(0, plain.length - plain.trimStart().length);
      // Phần thụt đầu dòng do autoindent thêm, không phải gõ.
      if (pieces.length > 0) pieces[0].type = pieces[0].type.slice(indent.length);
      yield* this.typeLine(b.r, indent, '', plain.slice(indent.length), pieces);
      this.host.enter();
      this.host.changed();
      yield rnd(0.12, 0.3);
    }
    yield* this.escape();
  }

  /** Gõ `plain` vào dòng `r`, giữa phần `before` và `after` đã có sẵn. */
  private *typeLine(r: number, before: string, after: string, plain: string, pieces: Piece[]): Play {
    const b = this.buf;
    let done = '';
    const draw = () => {
      b.lines[r] = before + done + autopairs(done, plain.slice(done.length)) + after;
      b.c = before.length + done.length;
      this.host.changed();
    };
    draw();
    for (const piece of pieces) {
      let typed = 0;
      for (const ch of piece.type) {
        typed++;
        done += ch;
        draw();
        if (piece.items && typed >= 2) {
          const head = piece.type.slice(0, typed).toLowerCase();
          const items = piece.items.filter((i) => i.text.toLowerCase().startsWith(head));
          this.set({ popup: { k: 'menu', items, typed } });
        }
        yield* this.press(ch === ' ' ? rnd(0.06, 0.18) : rnd(0.035, 0.11));
      }
      if (piece.accept) {
        yield rnd(0.45, 0.8);
        // <C-y>: nhận gợi ý đầu tiên.
        this.host.key();
        done = done.slice(0, done.length - typed) + piece.accept;
        this.state.popup = null;
        draw();
        yield rnd(0.1, 0.25);
      }
    }
    b.lines[r] = before + plain + after;
    b.c = before.length + plain.length;
  }

  private *escape(): Play {
    yield* this.press(0.2);
    this.buf.c = Math.max(0, this.buf.c - 1);
    this.set({ mode: 'NORMAL', popup: null });
  }

  private *swap(line: string, from: string, to: string): Play {
    const row = this.lineOf(line);
    yield* this.goto(row);
    const b = this.buf;
    const old = b.lines[row];
    const at = old.indexOf(from);
    if (at < 0) throw new Error(`Không thấy "${from}" trên dòng "${line}"`);
    b.c = at;
    this.host.changed();
    yield rnd(0.4, 0.8);
    // ciw: xoá từ cũ rồi gõ từ mới.
    for (let i = 0; i < 3; i++) yield* this.press(0.1);
    const { plain, pieces } = parseLine(to);
    b.modified = true;
    if (!b.signs[row]) b.signs[row] = '~';
    this.set({ mode: 'INSERT' });
    yield* this.typeLine(row, old.slice(0, at), old.slice(at + from.length), plain, pieces);
    yield* this.escape();
  }

  private *save(format: boolean): Play {
    if (format) {
      yield* this.leader('cf');
      yield rnd(0.3, 0.6);
    }
    yield* this.press(0.2);
    const b = this.buf;
    b.modified = false;
    const bytes = new TextEncoder().encode(b.lines.join('\n')).length + 1;
    this.set({ toast: `"${b.path}" ${b.lines.length}L, ${bytes}B written` });
    yield 1.6;
    this.set({ toast: '' });
  }

  private *shell(cmd: string, out: string[]): Play {
    this.activity = 'Chạy thử trong terminal của neovim';
    yield* this.press(0.3);
    const shell = { lines: [] as string[], input: '' };
    this.set({ mode: 'TERMINAL', shell });
    yield 0.5;
    for (const ch of cmd) {
      shell.input += ch;
      this.host.changed();
      yield* this.press(rnd(0.04, 0.12));
    }
    this.host.enter();
    shell.lines.push(`§p${cmd}`);
    shell.input = '';
    this.host.changed();
    yield rnd(0.6, 1.4);
    for (const line of out) {
      shell.lines.push(line);
      this.host.changed();
      yield rnd(0.05, 0.25);
    }
    yield rnd(2, 3);
    yield* this.press(0.2);
    this.set({ mode: 'NORMAL', shell: null });
  }

  private *agent(who: Who, ask: string, reply: AgentLine[], writes?: FileDef): Play {
    this.activity = who === 'claude' ? 'Nhờ Claude Code phụ một tay' : 'Nhờ Codex xem lại code';
    yield* this.leader(who === 'claude' ? 'ac' : 'ax');
    const panel: Panel = { who, lines: [], input: '', busy: '' };
    this.set({ mode: 'TERMINAL', panel });
    yield rnd(0.9, 1.4);
    for (const ch of ask) {
      panel.input += ch;
      this.host.changed();
      yield* this.press(ch === ' ' ? rnd(0.06, 0.18) : rnd(0.035, 0.1));
    }
    yield 0.4;
    this.host.enter();
    panel.lines.push({ k: 'ask', t: ask });
    panel.input = '';
    for (const line of reply) {
      const slow = line.k === 'tool' || line.k === 'say';
      if (slow) {
        // Đang nghĩ: đếm giây như thật.
        panel.busy = line.k === 'say' ? 'Đang viết' : 'Đang nghĩ';
        this.host.changed();
        yield rnd(1.2, 2.4);
      }
      panel.lines.push(line);
      panel.busy = '';
      this.host.changed();
      yield line.k === 'add' || line.k === 'del' ? rnd(0.05, 0.12) : rnd(0.3, 0.6);
    }
    if (writes) this.open(writes, true);
    yield rnd(2.5, 4);
    yield* this.press(0.25);
    this.set({ mode: 'NORMAL', panel: null });
  }

  private *quit(text: string): Play {
    this.set({ panel: null, shell: null, toast: '' });
    this.set({ mode: 'COMMAND', popup: { k: 'cmd', text: '' } });
    yield* this.press(0.2);
    for (let i = 1; i <= text.length; i++) {
      this.set({ popup: { k: 'cmd', text: text.slice(0, i) } });
      yield* this.press(0.12);
    }
    yield 0.3;
    this.host.enter();
  }
}
