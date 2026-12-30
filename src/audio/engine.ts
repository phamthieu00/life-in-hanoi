import { simNow, useApp } from '../core/clock';
import { env } from '../core/env';
import { burstsBetween, fireClock } from '../core/fireworks';
import { thunderBetween } from '../core/lightning';
import { stage } from '../core/stage';
import type { Term, TermMood } from '../terminal/engine';
import { BEATS, barNotes, trackAt } from './lofi';
import { cicadaSeason, computeMix, type Mix } from './mix';
import { crackle, playNote, type RadioKit } from './radio';
import { alarm, bark, boom, chain, clink, filter, gain, horn, jingle, keyClick, loop, meow, pluck, smack, noiseBuffer, osc, passBy, rustle, thunder, type KeyKind } from './synth';

/**
 * Âm thanh nền tổng hợp bằng Web Audio, không dùng tệp âm thanh nào.
 * Mỗi lớp (xe cộ, máy xe, mưa, hơi phòng, văn phòng, quán xá, dế, chảo rán, mèo) chạy liên tục
 * với âm lượng 0; vòng cập nhật đọc `stage` / `env` rồi kéo âm lượng từng lớp về mức mong muốn,
 * nên đổi cảnh là các lớp tự hoà vào nhau. Tiếng lẻ (còi, gõ phím, báo động…) đi qua nhánh `fx`.
 */

const LAYERS = ['traffic', 'engine', 'rain', 'room', 'office', 'murmur', 'crickets', 'cicadas', 'sizzle', 'purr'] as const;
type Layer = (typeof LAYERS)[number];
type Shot = 'horn' | 'pass' | 'clink' | 'meow';
/** Tiếng lẻ gọi được từ ngoài. */
export type Sound = 'horn' | 'beep' | 'pass' | 'alarm' | 'jingle' | 'meow' | 'bark' | 'clink' | 'rustle' | 'boom' | 'hit' | 'pluck' | KeyKind;

/** Âm lượng riêng của từng lớp khi mức trộn bằng 1. */
const LEVEL: Record<Layer, number> = {
  traffic: 0.17,
  engine: 0.07,
  rain: 0.27,
  room: 0.07,
  office: 0.085,
  murmur: 0.32,
  crickets: 0.016,
  cicadas: 0.1,
  sizzle: 0.15,
  purr: 0.1,
};
const MASTER = 0.7;
const RADIO_LEVEL = 0.15;
/** Xếp nốt trước chừng này giây để nhịp không vấp khi khung hình chậm. */
const RADIO_AHEAD = 0.6;
const HORN_LEVEL = 0.14;
const PASS_LEVEL = 0.5;
const KEY_LEVEL = 0.16;
const ALARM_LEVEL = 0.05;
const JINGLE_LEVEL = 0.07;
const MEOW_LEVEL = 0.09;
const CLINK_LEVEL = 0.03;
const BARK_LEVEL = 0.12;
const RUSTLE_LEVEL = 0.1;
const HIT_LEVEL = 0.12;
const PLUCK_LEVEL = 0.05;
/** Thang năm cung cho tiếng đàn đường phố. */
const SCALE = [196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3];
const BOOM_LEVEL = 0.3;
const THUNDER_LEVEL = 0.75;
/** Tiếng nổ tới sau ánh sáng một chút vì pháo ở xa. */
const BOOM_DELAY = 0.45;

/** Bộ nén trên đường ra: chỉ chạm vào khi nhiều tiếng dồn lại, đóng vai trò chặn đỉnh. */
const COMP_THRESHOLD = -14;
const COMP_RATIO = 12;
/** DynamicsCompressor tự bù âm lượng theo công thức này; nhân ngược lại để tiếng nhỏ không bị đẩy to lên. */
const COMP_TRIM = 10 ** ((0.6 * COMP_THRESHOLD * (1 - 1 / COMP_RATIO)) / 20);

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

interface Graph {
  ctx: AudioContext;
  master: GainNode;
  /** Nhánh tiếng lẻ, tắt hẳn khi tua nhanh. */
  fx: GainNode;
  layers: Record<Layer, GainNode>;
  /** Âm lượng của radio và bộ đồ nghề để phát từng nốt. */
  radio: GainNode;
  radioKit: RadioKit;
  rainLp: BiquadFilterNode;
  engOsc: OscillatorNode;
  engOsc2: OscillatorNode;
  engLp: BiquadFilterNode;
  white: AudioBuffer;
  pink: AudioBuffer;
  pre: AnalyserNode | null;
  post: AnalyserNode | null;
}

type AudioContextCtor = typeof AudioContext;

function contextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** Dao động chậm cộng vào một tham số (âm lượng, tần số) để lớp nền không đứng im. */
function lfo(ctx: AudioContext, freq: number, depth: number, target: AudioParam, type: OscillatorType = 'sine'): void {
  chain(osc(ctx, type, freq), gain(ctx, depth)).connect(target);
}

/** Đường cong cắt mềm: tuyến tính tới 0.7, sau đó bo tròn và không bao giờ vượt 0.95. */
function softClip(): Float32Array<ArrayBuffer> {
  const n = 2049;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    curve[i] = a <= 0.7 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25));
  }
  return curve;
}

function build(Ctor: AudioContextCtor, debug: boolean): Graph {
  const ctx = new Ctor({ latencyHint: 'interactive' });
  const white = noiseBuffer(ctx, 'white', 2.5);
  const pink = noiseBuffer(ctx, 'pink', 5);
  const brown = noiseBuffer(ctx, 'brown', 6);

  // Đường ra: bus → bỏ phần siêu trầm → âm lượng tổng → bộ nén → bù âm lượng → cắt mềm → loa.
  const bus = filter(ctx, 'highpass', 30);
  const master = gain(ctx, 0);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = COMP_THRESHOLD;
  comp.knee.value = 0;
  comp.ratio.value = COMP_RATIO;
  comp.attack.value = 0.004;
  comp.release.value = 0.25;
  const clip = ctx.createWaveShaper();
  clip.curve = softClip();
  chain(bus, master, comp, gain(ctx, COMP_TRIM), clip).connect(ctx.destination);

  let pre: AnalyserNode | null = null;
  let post: AnalyserNode | null = null;
  if (debug) {
    pre = ctx.createAnalyser();
    post = ctx.createAnalyser();
    pre.fftSize = post.fftSize = 2048;
    master.connect(pre);
    clip.connect(post);
  }

  const fx = gain(ctx, 1);
  fx.connect(bus);
  const layers = Object.fromEntries(
    LAYERS.map((name) => {
      const g = gain(ctx, 0);
      g.connect(bus);
      return [name, g];
    }),
  ) as Record<Layer, GainNode>;

  // Xe cộ: tiếng ầm trầm cộng một lớp "rào rào" lên xuống chậm như dòng xe lúc đông lúc thưa.
  // Phần "rào rào" ở dải trung là thứ loa nhỏ phát được, nên để nó ngang với phần ầm trầm.
  chain(loop(ctx, brown), filter(ctx, 'highpass', 45), filter(ctx, 'lowpass', 220), layers.traffic);
  const wash = gain(ctx, 1.2);
  chain(loop(ctx, pink), filter(ctx, 'bandpass', 480, 0.45), wash, layers.traffic);
  lfo(ctx, 0.11, 0.3, wash.gain);
  lfo(ctx, 0.043, 0.3, wash.gain);

  // Máy xe tay ga: răng cưa ở tần số nổ, thêm bội âm vuông và tiếng xì của ống xả đập theo nhịp nổ.
  const engOsc = osc(ctx, 'sawtooth', 26);
  const engOsc2 = osc(ctx, 'square', 52.2);
  const engLp = filter(ctx, 'lowpass', 300, 1.2);
  const body = filter(ctx, 'peaking', 190, 1);
  body.gain.value = 5;
  chain(engOsc, gain(ctx, 0.6), engLp);
  chain(engOsc2, gain(ctx, 0.22), engLp);
  chain(engLp, filter(ctx, 'highpass', 70), body, layers.engine);
  const puff = gain(ctx, 0.35);
  chain(engOsc, gain(ctx, 0.35)).connect(puff.gain);
  chain(loop(ctx, white), filter(ctx, 'bandpass', 800, 0.8), puff, gain(ctx, 0.6), layers.engine);
  lfo(ctx, 4.3, 1.1, engOsc.frequency);
  lfo(ctx, 2.9, 1.6, engOsc2.frequency);

  // Mưa: nhiễu trắng bỏ phần trầm, cộng chút nhiễu hồng cho dày; tần số cắt đổi theo trong nhà / ngoài trời.
  const rainLp = filter(ctx, 'lowpass', 1200, 0.5);
  chain(loop(ctx, white), filter(ctx, 'highpass', 450, 0.5), rainLp, layers.rain);
  chain(loop(ctx, pink), filter(ctx, 'highpass', 160, 0.5), filter(ctx, 'lowpass', 600, 0.5), gain(ctx, 0.6), rainLp);

  // Hơi phòng: nhiễu nâu trầm và một chút không khí.
  chain(loop(ctx, brown), filter(ctx, 'highpass', 70), filter(ctx, 'lowpass', 320), layers.room);
  chain(loop(ctx, pink), filter(ctx, 'bandpass', 450, 0.4), gain(ctx, 0.3), layers.room);

  // Văn phòng: tiếng ù của điện 50 Hz và gió điều hoà.
  chain(osc(ctx, 'sine', 100), gain(ctx, 0.14), layers.office);
  chain(osc(ctx, 'sine', 200.6), gain(ctx, 0.07), layers.office);
  chain(osc(ctx, 'sine', 301), gain(ctx, 0.035), layers.office);
  chain(loop(ctx, pink), filter(ctx, 'bandpass', 900, 0.35), gain(ctx, 1.2), layers.office);

  // Tiếng người rì rầm: nhiễu hồng qua năm dải giọng nói, mỗi dải nhấp nhô theo nhịp âm tiết riêng.
  const crowd = loop(ctx, pink);
  const bands: [freq: number, syllable: number, phrase: number][] = [
    [300, 2.3, 0.37],
    [520, 3.1, 0.53],
    [850, 4.2, 0.29],
    [1400, 3.7, 0.61],
    [2300, 5.1, 0.43],
  ];
  for (const [freq, syllable, phrase] of bands) {
    const band = gain(ctx, 0.5);
    chain(crowd, filter(ctx, 'bandpass', freq, 2.5), band, layers.murmur);
    lfo(ctx, syllable * rnd(0.9, 1.1), 0.28, band.gain);
    lfo(ctx, phrase, 0.2, band.gain);
  }

  // Dế đêm: ba con, mỗi con một cao độ, rung nhanh rồi ngắt quãng.
  const crickets: [freq: number, trill: number, gate: number][] = [
    [4300, 31, 0.83],
    [4850, 27, 0.57],
    [3900, 34, 0.39],
  ];
  for (const [freq, trill, gate] of crickets) {
    const fast = gain(ctx, 0.5);
    lfo(ctx, trill, 0.5, fast.gain);
    const slow = gain(ctx, 0.45);
    chain(osc(ctx, 'square', gate), filter(ctx, 'lowpass', 12), gain(ctx, 0.5)).connect(slow.gain);
    chain(osc(ctx, 'sine', freq), fast, slow, layers.crickets);
  }

  // Ve sầu: nhiễu cao tần hẹp rung rất nhanh, cả dàn ran lên rồi lắng xuống.
  const swell = gain(ctx, 0.6);
  lfo(ctx, 0.09, 0.3, swell.gain);
  lfo(ctx, 0.23, 0.1, swell.gain);
  swell.connect(layers.cicadas);
  const cicadas: [freq: number, trill: number][] = [
    [4600, 92],
    [5400, 118],
    [6500, 74],
  ];
  for (const [freq, trill] of cicadas) {
    const buzz = gain(ctx, 0.5);
    lfo(ctx, trill, 0.5, buzz.gain);
    chain(loop(ctx, white), filter(ctx, 'bandpass', freq, 14), gain(ctx, 3), buzz, swell);
  }

  // Chảo rán: nhiễu cao tần, âm lượng nhảy lách tách theo một nguồn nhiễu phát thật chậm.
  const sizzle = gain(ctx, 0.5);
  chain(loop(ctx, white), filter(ctx, 'highpass', 1800, 0.7), filter(ctx, 'lowpass', 9000, 0.7), sizzle, layers.sizzle);
  chain(loop(ctx, white, 0.0009), gain(ctx, 2)).connect(sizzle.gain);

  // Mèo gừ gừ: xung trầm 26 Hz, to nhỏ theo nhịp thở.
  const purr = gain(ctx, 0.5);
  chain(osc(ctx, 'sawtooth', 26.5), filter(ctx, 'highpass', 70), filter(ctx, 'lowpass', 420, 0.8), purr, layers.purr);
  lfo(ctx, 0.42, 0.45, purr.gain);

  // Radio lo-fi: mọi nốt đi qua bộ lọc làm ấm tiếng, cộng tiếng xì nhẹ của băng từ và cao độ trôi rất chậm.
  const radio = gain(ctx, 0);
  const radioIn = filter(ctx, 'lowpass', 3400, 0.5);
  chain(radioIn, filter(ctx, 'highpass', 55), radio, bus);
  chain(loop(ctx, pink), filter(ctx, 'highpass', 2800, 0.5), gain(ctx, 0.06), radio);
  const wow = gain(ctx, 7);
  osc(ctx, 'sine', 0.55).connect(wow);
  const radioKit: RadioKit = { ctx, dest: radioIn, noise: white, wow };

  return { ctx, master, fx, layers, radio, radioKit, rainLp, engOsc, engOsc2, engLp, white, pink, pre, post };
}

export interface Level {
  /** RMS và đỉnh của tín hiệu ra loa (sau bộ nén và cắt mềm). */
  rms: number;
  peak: number;
  db: number;
  /** RMS và đỉnh trước bộ nén, để biết còn dư bao nhiêu trước khi bị chặn. */
  preRms: number;
  prePeak: number;
}

class AudioEngine {
  readonly supported = contextCtor() !== null;
  private g: Graph | null = null;
  private wanted = false;
  private broken = false;
  private raf = 0;
  private lastFrame = 0;
  private sinceMix = 1;
  private suspendTimer = 0;
  private targets = new WeakMap<AudioParam, number>();
  private timers: Record<Shot, number> = { horn: 1, pass: 1, clink: 1, meow: 0.12 };
  private term: Term | null = null;
  private taps = { key: 0, back: 0, enter: 0 };
  private mood: TermMood = 'normal';
  private nextKeyAt = 0;
  private boomAt = 0;
  private thunderAt = 0;
  private note = 3;
  /** Radio: ô nhịp kế tiếp bắt đầu lúc nào (giờ của AudioContext), là ô thứ mấy, của bản nào. */
  private barAt = 0;
  private bar = 0;
  private track = NaN;
  /** Mức trộn gần nhất và mức ép tay (chỉ dùng khi kiểm thử). */
  lastMix: Mix | null = null;
  override: Partial<Mix> | null = null;
  /** Số tiếng lẻ đã phát theo loại, để kiểm thử biết cái gì đã kêu. */
  played: Record<string, number> = {};

  /** Người dùng đã bật âm thanh (có thể AudioContext còn chờ thao tác đầu tiên). */
  get active(): boolean {
    return this.wanted;
  }

  /** AudioContext đang thật sự phát. */
  get running(): boolean {
    return this.wanted && this.g?.ctx.state === 'running';
  }

  get state(): string {
    return this.g?.ctx.state ?? 'none';
  }

  /** Bật âm thanh. Phải gọi từ một thao tác của người dùng thì trình duyệt mới cho phát. */
  start(): void {
    const Ctor = contextCtor();
    if (!Ctor || this.broken) return;
    try {
      this.wanted = true;
      window.clearTimeout(this.suspendTimer);
      if (!this.g) {
        this.g = build(Ctor, import.meta.env.DEV);
        document.addEventListener('visibilitychange', this.onVisibility);
      }
      const { ctx, master } = this.g;
      if (!document.hidden) {
        void ctx.resume().catch(() => undefined);
        if (!this.raf) this.raf = requestAnimationFrame(this.frame);
      }
      master.gain.setTargetAtTime(MASTER, ctx.currentTime, 0.2);
      this.term = null;
      this.sinceMix = 1;
      this.lastFrame = 0;
    } catch (err) {
      this.fail(err);
    }
  }

  /** Tắt: hạ âm lượng thật nhanh rồi tạm dừng AudioContext để không tốn CPU. */
  stop(): void {
    this.wanted = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    const g = this.g;
    if (!g) return;
    try {
      g.master.gain.setTargetAtTime(0, g.ctx.currentTime, 0.06);
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = window.setTimeout(() => {
        if (!this.wanted && g.ctx.state === 'running') void g.ctx.suspend().catch(() => undefined);
      }, 400);
    } catch (err) {
      this.fail(err);
    }
  }

  /** Dọn hẳn (khi module được nạp lại lúc phát triển). */
  dispose(): void {
    this.wanted = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    window.clearTimeout(this.suspendTimer);
    document.removeEventListener('visibilitychange', this.onVisibility);
    const g = this.g;
    this.g = null;
    if (g) void g.ctx.close().catch(() => undefined);
  }

  /** Đo mức âm thanh trong `ms` mili giây (chỉ có ở chế độ phát triển). */
  measure(ms = 1500): Promise<Level | null> {
    const g = this.g;
    if (!g?.pre || !g.post) return Promise.resolve(null);
    const { pre, post } = g;
    const a = new Float32Array(post.fftSize);
    const b = new Float32Array(pre.fftSize);
    let sum = 0;
    let preSum = 0;
    let n = 0;
    let peak = 0;
    let prePeak = 0;
    return new Promise((resolve) => {
      const id = window.setInterval(() => {
        post.getFloatTimeDomainData(a);
        pre.getFloatTimeDomainData(b);
        for (let i = 0; i < a.length; i++) {
          sum += a[i] * a[i];
          preSum += b[i] * b[i];
          peak = Math.max(peak, Math.abs(a[i]));
          prePeak = Math.max(prePeak, Math.abs(b[i]));
        }
        n += a.length;
      }, 40);
      window.setTimeout(() => {
        window.clearInterval(id);
        const rms = Math.sqrt(sum / Math.max(1, n));
        resolve({ rms, peak, db: 20 * Math.log10(Math.max(rms, 1e-9)), preRms: Math.sqrt(preSum / Math.max(1, n)), prePeak });
      }, ms);
    });
  }

  /** Tiếng đáp lại khi người xem bấm vào cảnh. Chưa bật âm thanh thì im lặng. */
  play(name: Sound): void {
    if (!this.running) return;
    try {
      this.fire(name);
      this.count(`tap:${name}`);
    } catch (err) {
      this.fail(err);
    }
  }

  /** Phát ngay một tiếng lẻ. */
  fire(name: Sound): void {
    const g = this.g;
    if (!g) return;
    const t = g.ctx.currentTime + 0.02;
    if (name === 'horn') this.honk(g, t, 0);
    else if (name === 'pass') this.pass(g, t);
    else if (name === 'alarm') alarm(g.ctx, g.fx, t, ALARM_LEVEL);
    else if (name === 'jingle') jingle(g.ctx, g.fx, t, JINGLE_LEVEL);
    else if (name === 'meow') meow(g.ctx, g.fx, t, MEOW_LEVEL);
    else if (name === 'clink') clink(g.ctx, g.fx, t, CLINK_LEVEL, 0);
    else if (name === 'bark') bark(g.ctx, g.fx, t, BARK_LEVEL);
    else if (name === 'rustle') rustle(g.ctx, g.fx, t, g.white, RUSTLE_LEVEL);
    else if (name === 'hit') smack(g.ctx, g.fx, t, g.white, HIT_LEVEL * rnd(0.6, 1), rnd(-0.4, 0.4));
    else if (name === 'pluck') {
      // Đi lên đi xuống từng bậc cho ra giai điệu.
      this.note = Math.max(0, Math.min(SCALE.length - 1, this.note + Math.round(rnd(-2.4, 2.4))));
      pluck(g.ctx, g.fx, t, SCALE[this.note], PLUCK_LEVEL);
    } else if (name === 'beep') [0, 0.2].forEach((dt) => horn(g.ctx, g.fx, t + dt, { freq: 480, dur: 0.1, level: HORN_LEVEL * 0.6, pan: 0, far: 0 }));
    else if (name === 'boom') boom(g.ctx, g.fx, t, g.pink, { level: BOOM_LEVEL, pan: 0, muffled: false });
    else keyClick(g.ctx, g.fx, t, g.white, name, KEY_LEVEL);
  }

  private fail(err: unknown): void {
    this.broken = true;
    if (import.meta.env.DEV) console.warn('[audio] tắt âm thanh vì lỗi:', err);
    try {
      this.dispose();
    } catch {
      // Không còn gì để dọn.
    }
  }

  private onVisibility = (): void => {
    const g = this.g;
    if (!g) return;
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      if (g.ctx.state === 'running') void g.ctx.suspend().catch(() => undefined);
    } else if (this.wanted) {
      void g.ctx.resume().catch(() => undefined);
      this.lastFrame = 0;
      if (!this.raf) this.raf = requestAnimationFrame(this.frame);
    }
  };

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const g = this.g;
    if (!g) return;
    const dt = this.lastFrame ? Math.min(0.25, (now - this.lastFrame) / 1000) : 0;
    this.lastFrame = now;
    if (g.ctx.state !== 'running') return;
    try {
      this.update(g, dt);
    } catch (err) {
      this.fail(err);
    }
  };

  /** Kéo một tham số về giá trị mới theo hàm mũ; bỏ qua nếu gần như không đổi. */
  private glide(p: AudioParam, value: number, t: number, tau: number): void {
    const last = this.targets.get(p);
    if (last !== undefined && Math.abs(value - last) <= 1e-3 * Math.max(Math.abs(last), 0.01)) return;
    this.targets.set(p, value);
    p.setTargetAtTime(value, t, tau);
  }

  private update(g: Graph, dt: number): void {
    const app = useApp.getState();
    const fast = app.speed > 1;
    const t = g.ctx.currentTime;

    this.sinceMix += dt;
    if (this.sinceMix >= 0.08) {
      const step = Math.min(this.sinceMix, 0.25);
      this.sinceMix = 0;
      const ride = stage.ride;
      const computed = computeMix({
        scene: stage.scene,
        // Đi bộ thì không có tiếng máy xe.
        ride: ride?.mode === 'bike' ? { speed: ride.speed, stopped: ride.stopped, jam: ride.reason === 'jam' } : null,
        rain: env.rain,
        night: env.night,
        hour: env.secOfDay / 3600,
        asleep: stage.flags.asleep,
        cooking: stage.flags.cooking,
        petting: stage.flags.petting,
        overview: app.overview,
        fireworks: env.fireworks,
        fire: stage.flags.que === 'boil',
        storm: env.storm,
        summer: cicadaSeason(env.doy),
        radio: stage.flags.radio && app.radio,
      });
      const mix = this.override ? { ...computed, ...this.override } : computed;
      this.lastMix = mix;

      // Tua nhanh thì cảnh đổi liên tục: hoà chậm hơn cho đỡ giật.
      const tau = fast ? 0.9 : 0.45;
      for (const name of LAYERS) this.glide(g.layers[name].gain, mix[name] * LEVEL[name], t, tau);
      this.glide(g.rainLp.frequency, mix.rainCutoff, t, tau);
      const fire = 26 + 64 * mix.rev;
      this.glide(g.engOsc.frequency, fire, t, 0.3);
      this.glide(g.engOsc2.frequency, fire * 2.008, t, 0.3);
      this.glide(g.engLp.frequency, 300 + 1300 * mix.rev, t, 0.3);
      this.glide(g.fx.gain, fast ? 0 : 1, t, 0.12);
      this.glide(g.radio.gain, fast ? 0 : mix.radio * RADIO_LEVEL, t, 0.7);
      this.tune(g, mix.radio > 0 && !fast, t);

      if (!fast) this.oneShots(g, mix, step, t);
    }

    this.terminal(g, t, !fast && !app.overview, app.termOpen);
  }

  /** Radio đang mở thì xếp sẵn các ô nhịp sắp tới của bản đang phát. */
  private tune(g: Graph, on: boolean, t: number): void {
    if (!on) {
      this.barAt = 0;
      return;
    }
    const track = trackAt(simNow());
    if (track.seed !== this.track) {
      this.track = track.seed;
      this.bar = 0;
    }
    // Vừa mở (hoặc vừa quay lại thẻ): bắt đầu ngay, không phát bù những ô đã lỡ.
    if (this.barAt < t) this.barAt = t + 0.12;
    const beat = 60 / track.bpm;
    while (this.barAt < t + RADIO_AHEAD) {
      for (const n of barNotes(track, this.bar)) playNote(g.radioKit, n, this.barAt + n.at * beat, beat, 1);
      for (let i = 0; i < 3; i++) if (Math.random() < 0.6) crackle(g.radioKit, this.barAt + Math.random() * BEATS * beat, rnd(0.05, 0.2));
      this.barAt += BEATS * beat;
      this.bar++;
      this.count('bar');
    }
  }

  /** Đếm ngược tới tiếng lẻ kế tiếp; `rate` là số lần trung bình mỗi giây. */
  private due(name: Shot, rate: number, step: number, idle: number): boolean {
    if (rate <= 0) {
      this.timers[name] = idle;
      return false;
    }
    this.timers[name] -= step * rate;
    if (this.timers[name] > 0) return false;
    this.timers[name] = rnd(0.5, 1.5);
    return true;
  }

  private count(name: string): void {
    this.played[name] = (this.played[name] ?? 0) + 1;
  }

  private oneShots(g: Graph, mix: Mix, step: number, t: number): void {
    if (this.due('horn', mix.horns, step, rnd(0.2, 1))) this.honk(g, t + 0.02, stage.scene === 'lunch' ? 0.45 : 0);
    if (this.due('pass', mix.passes, step, rnd(0.2, 1))) this.pass(g, t + 0.02);
    if (this.due('clink', mix.clinks, step, rnd(0.2, 1))) {
      clink(g.ctx, g.fx, t + 0.02, CLINK_LEVEL * rnd(0.5, 1), rnd(-0.7, 0.7));
      this.count('clink');
    }
    const now = fireClock();
    if (mix.booms > 0) {
      // Quá một giây không cập nhật (vừa đổi thẻ) thì bỏ qua, không phát bù.
      const n = now - this.boomAt < 1 ? Math.min(3, burstsBetween(this.boomAt, now)) : 0;
      for (let i = 0; i < n; i++) {
        boom(g.ctx, g.fx, t + BOOM_DELAY + i * 0.06, g.pink, { level: BOOM_LEVEL * mix.booms * rnd(0.6, 1), pan: rnd(-0.6, 0.6), muffled: mix.booms < 0.5 });
        this.count('boom');
      }
    }
    this.boomAt = now;
    if (mix.thunder > 0 && now - this.thunderAt < 1) {
      for (const s of thunderBetween(this.thunderAt, now)) {
        thunder(g.ctx, g.fx, t + 0.02, g.pink, { level: THUNDER_LEVEL * mix.thunder, far: s.far, pan: s.side * 0.6, muffled: mix.thunder < 0.6 });
        this.count('thunder');
      }
    }
    this.thunderAt = now;
    if (this.due('meow', mix.meows, step, 0.12)) {
      meow(g.ctx, g.fx, t + 0.02, MEOW_LEVEL * rnd(0.7, 1));
      this.count('meow');
    }
  }

  /** Một chiếc xe bấm còi: xe máy bíp một tới ba tiếng ngắn, thỉnh thoảng là ô tô. */
  private honk(g: Graph, t: number, minFar: number): void {
    const car = Math.random() < 0.15;
    const far = rnd(minFar, 1);
    const freq = car ? rnd(310, 350) : rnd(430, 560);
    const dur = car ? rnd(0.3, 0.5) : rnd(0.07, 0.16);
    const count = car ? 1 : [1, 2, 2, 3][Math.floor(Math.random() * 4)];
    const pan = rnd(-0.8, 0.8);
    this.count('horn');
    let at = t;
    for (let i = 0; i < count; i++) {
      horn(g.ctx, g.fx, at, { freq, dur, level: HORN_LEVEL * (1 - 0.75 * far), pan, far });
      at += dur + rnd(0.08, 0.13);
    }
  }

  private pass(g: Graph, t: number): void {
    this.count('pass');
    passBy(g.ctx, g.fx, t, g.pink, { dur: rnd(2.2, 4), level: PASS_LEVEL * rnd(0.45, 1), dir: Math.random() < 0.5 ? 1 : -1, pitch: rnd(70, 125) });
  }

  /** Tiếng gõ phím theo đúng từng phím terminal vừa gõ, và nhạc hiệu khi có / hết sự cố. */
  private terminal(g: Graph, t: number, audible: boolean, zoomed: boolean): void {
    const term = stage.term;
    if (term !== this.term) {
      // Vừa ngồi vào máy khác (hoặc rời máy): lấy mốc mới, không phát bù những gì đã gõ trước đó.
      this.term = term;
      if (term) {
        this.taps = { ...term.taps };
        this.mood = term.mood;
      }
      return;
    }
    if (!term) return;

    const now = term.taps;
    const fresh: [KeyKind, number][] = [
      ['back', now.back - this.taps.back],
      ['key', now.key - this.taps.key],
      ['enter', now.enter - this.taps.enter],
    ];
    this.taps = { ...now };
    if (audible) {
      const level = KEY_LEVEL * (zoomed ? 1.4 : 1);
      let budget = 3;
      for (const [kind, count] of fresh) {
        for (let i = 0; i < count && budget > 0; i++, budget--) {
          const at = Math.max(t + 0.005, this.nextKeyAt);
          keyClick(g.ctx, g.fx, at, g.white, kind, level);
          this.count(kind);
          this.nextKeyAt = at + 0.028;
        }
      }
    }

    if (term.mood !== this.mood) {
      this.mood = term.mood;
      if (audible && term.mood === 'panic') {
        alarm(g.ctx, g.fx, t + 0.05, ALARM_LEVEL);
        this.count('alarm');
      } else if (audible && term.mood === 'cheer') {
        jingle(g.ctx, g.fx, t + 0.05, JINGLE_LEVEL);
        this.count('jingle');
      }
    }
  }
}

export const audio = new AudioEngine();

if (import.meta.env.DEV && typeof window !== 'undefined') {
  // Tay nắm kiểm thử: window.__audio.level() đo âm lượng, .override() ép mức trộn, .fire() phát thử tiếng lẻ,
  // .played đếm tiếng lẻ đã phát, .stage là trạng thái sân khấu mà bộ máy đang đọc.
  (window as unknown as { __audio?: unknown }).__audio = {
    engine: audio,
    get state() {
      return audio.state;
    },
    get mix() {
      return audio.lastMix;
    },
    get played() {
      return audio.played;
    },
    stage,
    level: (ms?: number) => audio.measure(ms),
    override: (mix: Partial<Mix> | null) => {
      audio.override = mix;
    },
    fire: (name: Parameters<AudioEngine['fire']>[0]) => audio.fire(name),
  };
}

if (import.meta.hot) {
  // Nạp lại module khi đang phát: đóng AudioContext cũ để không bị hai lớp tiếng chồng nhau.
  import.meta.hot.dispose((data) => {
    data.wasActive = audio.active;
    audio.dispose();
  });
  if (import.meta.hot.data.wasActive) audio.start();
}
