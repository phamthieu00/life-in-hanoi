import { ME } from '../config/me';
import { Editor, type Host, type Script } from './nvim/editor';
import { PROJECTS } from './nvim/projects';
import { CODING, HOSTS, INCIDENTS, SESSIONS, type Ctx, type Incident, type Session, type Step } from './scripts';

export interface Line {
  t: string;
  /** Mã màu: '', r, g, y, d, b, m. */
  c: string;
  /** Dòng lệnh đã gõ (vẽ kèm dấu nhắc). */
  cmd?: boolean;
  cwd?: string;
}

export type TermMood = 'normal' | 'panic' | 'fix' | 'cheer';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const MAX_LINES = 160;
/** Tỉ lệ buổi mở neovim để code; còn lại là gõ lệnh vận hành. */
const CODING_SHARE = 0.65;

/** `?nvim=ts` trên địa chỉ: mở ngay buổi code đó để xem, ở terminal nào cũng được. */
function previewSession(): Session | null {
  if (typeof window === 'undefined') return null;
  const key = new URLSearchParams(window.location.search).get('nvim') ?? '';
  const edit = Object.entries(PROJECTS).find(([k]) => k === key)?.[1];
  return edit ? [{ cmd: `cd ${edit.cwd} && nvim .`, cwd: edit.cwd, edit }] : null;
}
const NEAR_KEYS: Record<string, string> = { a: 's', s: 'd', d: 'f', e: 'r', r: 't', t: 'y', o: 'p', l: 'k', k: 'j', n: 'm', c: 'v', u: 'i', i: 'o', g: 'h', b: 'n' };

/**
 * Một cửa sổ terminal tự gõ: gõ từng ký tự, thỉnh thoảng gõ nhầm rồi xóa,
 * in kết quả, và đôi lúc gặp sự cố phải xử lý gấp.
 */
export class Term {
  readonly user = ME.termUser;
  readonly host: string;
  cwd = '~';
  lines: Line[] = [];
  /** Dòng đang gõ dở. */
  input = '';
  /** Tăng mỗi khi nội dung đổi, để nơi hiển thị biết cần vẽ lại. */
  version = 0;
  mood: TermMood = 'normal';
  /** Câu than thở khi có sự cố. */
  bubble = '';
  allowIncidents = false;
  friday = false;
  incidentIn = rnd(40, 95);
  stats = { fixed: 0, restarts: 0, commands: 0 };
  /** Đếm số lần gõ phím (ký tự, xóa lùi, enter) để lớp âm thanh phát tiếng gõ đúng nhịp. */
  taps = { key: 0, back: 0, enter: 0 };
  /** Khác null khi đang mở neovim: nơi hiển thị vẽ neovim thay cho dòng lệnh. */
  editor: Editor | null = null;

  private clock = 0;
  private lastKey = -10;
  private wait = 0.8;
  private lastSession: Session | null = null;
  private gen: Generator<number, void, void>;

  constructor(readonly ctx: Ctx) {
    this.host = HOSTS[ctx];
    this.gen = this.main();
    this.print('§dPhiên làm việc mới. Gõ "help" cũng không ai giúp đâu.');
  }

  /** Gọi mỗi khung hình với thời gian thật trôi qua (giây). */
  update(dt: number): void {
    const step = Math.min(dt, 0.1);
    this.clock += step;
    if (this.allowIncidents && this.mood === 'normal') this.incidentIn -= step;
    this.wait -= step;
    let guard = 0;
    while (this.wait <= 0 && guard++ < 40) {
      const next = this.gen.next();
      this.wait += typeof next.value === 'number' ? next.value : 0.05;
    }
  }

  /** 1 khi vừa gõ phím, giảm dần về 0: dùng cho cử động tay. */
  get keyActivity(): number {
    return Math.max(0, 1 - (this.clock - this.lastKey) / 0.4);
  }

  /** Gây sự cố ngay (nút trên giao diện). */
  triggerIncident(): void {
    if (this.mood === 'normal') this.incidentIn = 0;
  }

  /** Tiêu đề cửa sổ. */
  get title(): string {
    return `${this.user}@${this.host}: ${this.editor ? `nvim ${this.cwd}` : this.cwd}`;
  }

  private get incidentDue(): boolean {
    return this.allowIncidents && this.incidentIn <= 0;
  }

  private print(raw: string): void {
    const colored = raw.startsWith('§');
    this.lines.push({ t: colored ? raw.slice(2) : raw, c: colored ? raw[1] : '' });
    if (this.lines.length > MAX_LINES) this.lines.splice(0, this.lines.length - MAX_LINES);
    this.version++;
  }

  private key(back = false): void {
    this.lastKey = this.clock;
    this.version++;
    if (back) this.taps.back++;
    else this.taps.key++;
  }

  private enter(): void {
    this.lastKey = this.clock;
    this.version++;
    this.taps.enter++;
  }

  private *type(text: string, fast: boolean): Generator<number, void, void> {
    for (const ch of text) {
      const near = NEAR_KEYS[ch];
      if (!fast && near && Math.random() < 0.045) {
        this.input += near;
        this.key();
        yield rnd(0.2, 0.45);
        this.input = this.input.slice(0, -1);
        this.key(true);
        yield rnd(0.08, 0.18);
      }
      this.input += ch;
      this.key();
      if (fast) yield rnd(0.018, 0.05);
      else yield ch === ' ' ? rnd(0.08, 0.24) : rnd(0.035, 0.13);
    }
  }

  private *erase(): Generator<number, void, void> {
    while (this.input.length > 0) {
      this.input = this.input.slice(0, -1);
      this.key(true);
      yield 0.024;
    }
  }

  private *run(step: Step, fast = false): Generator<number, void, void> {
    yield fast ? 0.3 : rnd(0.5, 1.5);
    if (step.oops && Math.random() < 0.8) {
      yield* this.type(step.oops, fast);
      yield rnd(0.7, 1.4);
      yield* this.erase();
      yield rnd(0.2, 0.5);
    }
    yield* this.type(step.cmd, fast);
    yield rnd(0.15, 0.4);

    this.lines.push({ t: step.cmd, c: '', cmd: true, cwd: this.cwd });
    this.input = '';
    this.stats.commands++;
    this.enter();
    if (step.clear) this.lines = [];
    if (step.cwd) this.cwd = step.cwd;

    yield rnd(0.15, 0.6);
    if (step.edit) {
      yield* this.edit(step.edit);
      if (this.incidentDue) return;
    }
    const out = typeof step.out === 'function' ? step.out() : (step.out ?? []);
    for (const line of out) {
      this.print(line);
      yield rnd(0.02, 0.11);
    }
    yield step.wait ?? rnd(0.8, 2.2);
  }

  private *edit(script: Script): Generator<number, void, void> {
    const host: Host = {
      key: (back) => this.key(back),
      enter: () => this.enter(),
      changed: () => this.version++,
      interrupted: () => this.incidentDue,
    };
    this.editor = new Editor(script, host);
    this.version++;
    yield* this.editor.play();
    this.editor = null;
    this.version++;
  }

  private *incident(inc: Incident): Generator<number, void, void> {
    this.mood = 'panic';
    this.bubble = inc.bubble;
    this.input = '';
    this.version++;
    for (const alert of inc.alert) {
      this.print(`§r${alert}`);
      yield 0.4;
    }
    yield 4.2;
    this.mood = 'fix';
    this.bubble = '';
    for (const step of inc.fix) yield* this.run(step, true);
    this.print(`§g${inc.done}`);
    this.stats.fixed++;
    this.stats.restarts += inc.restarts;
    this.mood = 'cheer';
    yield 4;
    this.mood = 'normal';
    this.version++;
  }

  private pickIncident(): Incident {
    const friday = INCIDENTS.filter((i) => i.fridayOnly);
    const normal = INCIDENTS.filter((i) => !i.fridayOnly);
    if (this.friday && friday.length > 0 && Math.random() < 0.5) return friday[Math.floor(Math.random() * friday.length)];
    return normal[Math.floor(Math.random() * normal.length)];
  }

  /** Chọn ngẫu nhiên một buổi khác buổi vừa rồi. */
  private pick(from: Session[]): Session {
    const fresh = from.filter((s) => s !== this.lastSession);
    const pool = fresh.length > 0 ? fresh : SESSIONS[this.ctx];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private *main(): Generator<number, void, void> {
    let next = previewSession() ?? this.pick(CODING[this.ctx]);
    for (;;) {
      if (this.incidentDue) {
        yield* this.incident(this.pickIncident());
        this.incidentIn = rnd(100, 220);
        continue;
      }
      this.lastSession = next;
      for (const step of next) {
        yield* this.run(step);
        if (this.incidentDue) break;
      }
      next = this.pick(Math.random() < CODING_SHARE ? CODING[this.ctx] : SESSIONS[this.ctx]);
      if (!this.incidentDue) yield rnd(1, 2.5);
    }
  }
}

/** Mỗi nơi một terminal riêng, giữ nguyên nội dung khi quay lại. */
export const terms: Record<Ctx, Term> = {
  office: new Term('office'),
  home: new Term('home'),
  cafe: new Term('cafe'),
};
