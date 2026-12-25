/**
 * Các viên gạch tổng hợp âm thanh: bộ đệm nhiễu, bộ lọc, và những tiếng lẻ
 * (còi xe, tiếng gõ phím, chuông báo động…). Không dùng tệp âm thanh nào.
 */

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export type NoiseKind = 'white' | 'pink' | 'brown';

/** Bộ đệm nhiễu lặp được (đầu và đuôi hoà vào nhau), chuẩn hoá về RMS 0.2. */
export function noiseBuffer(ctx: BaseAudioContext, kind: NoiseKind, seconds: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const fade = Math.floor(ctx.sampleRate * 0.08);
  const raw = new Float32Array(n + fade);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let last = 0;
  for (let i = 0; i < raw.length; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') {
      raw[i] = w;
    } else if (kind === 'pink') {
      // Bộ lọc Paul Kellet.
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      raw[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
    } else {
      last = (last + 0.02 * w) / 1.02;
      raw[i] = last;
    }
  }
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const out = buffer.getChannelData(0);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = i < fade ? raw[i] * (i / fade) + raw[n + i] * (1 - i / fade) : raw[i];
    out[i] = v;
    sum += v * v;
  }
  const k = 0.2 / Math.sqrt(sum / n || 1);
  for (let i = 0; i < n; i++) out[i] *= k;
  return buffer;
}

/** Phát lặp một bộ đệm nhiễu, bắt đầu ở vị trí ngẫu nhiên để các lớp không trùng pha. */
export function loop(ctx: BaseAudioContext, buffer: AudioBuffer, rate = 1): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.playbackRate.value = rate;
  src.start(0, Math.random() * buffer.duration);
  return src;
}

export function osc(ctx: BaseAudioContext, type: OscillatorType, freq: number): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.start();
  return o;
}

export function gain(ctx: BaseAudioContext, value: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

export function filter(ctx: BaseAudioContext, type: BiquadFilterType, freq: number, q = 0.707): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

/** Nối các nút thành chuỗi, trả về nút cuối. */
export function chain<T extends AudioNode>(...nodes: [...AudioNode[], T]): T {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
  return nodes[nodes.length - 1] as T;
}

/** Nút chỉnh trái – phải; trình duyệt cũ không có thì dùng nút âm lượng thường. */
function panner(ctx: BaseAudioContext, pan: number): { node: AudioNode; pan: AudioParam | null } {
  if (typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    return { node: p, pan: p.pan };
  }
  return { node: gain(ctx, 1), pan: null };
}

/** Bao biên độ: lên nhanh, giữ, rồi tắt dần. */
function envelope(p: AudioParam, t: number, peak: number, attack: number, hold: number, release: number): number {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.setValueAtTime(peak, t + attack + hold);
  p.setTargetAtTime(0, t + attack + hold, release / 4);
  return t + attack + hold + release * 1.6;
}

/** Ngắt nút cuối khỏi đích khi nguồn phát xong, để đồ thị không phình ra. */
function release(src: AudioScheduledSourceNode, last: AudioNode): void {
  src.onended = () => {
    try {
      last.disconnect();
    } catch {
      // Đã ngắt từ trước (ví dụ khi tắt hẳn âm thanh).
    }
  };
}

/** Một tiếng còi "bíp" của xe máy, hoặc còi ô tô trầm và dài hơn. */
export function horn(ctx: BaseAudioContext, dest: AudioNode, t: number, o: { freq: number; dur: number; level: number; pan: number; far: number }): void {
  const lp = filter(ctx, 'lowpass', 2600 - 1700 * o.far, 0.8);
  const amp = gain(ctx, 0);
  const pan = panner(ctx, o.pan);
  chain(lp, amp, pan.node).connect(dest);
  const end = envelope(amp.gain, t, o.level * 0.5, 0.008, o.dur, 0.06);
  [1, 1.26].forEach((mul, i) => {
    const v = ctx.createOscillator();
    v.type = 'square';
    v.frequency.value = o.freq * mul;
    v.connect(lp);
    v.start(t);
    v.stop(end);
    if (i === 0) release(v, pan.node);
  });
}

/** Một chiếc xe lướt ngang: tiếng gió và tiếng máy trôi từ bên này sang bên kia. */
export function passBy(ctx: BaseAudioContext, dest: AudioNode, t: number, noise: AudioBuffer, o: { dur: number; level: number; dir: 1 | -1; pitch: number }): void {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const bp = filter(ctx, 'bandpass', 950, 0.7);
  bp.frequency.setValueAtTime(950, t);
  bp.frequency.linearRampToValueAtTime(520, t + o.dur);
  const amp = gain(ctx, 0);
  const pan = panner(ctx, -0.85 * o.dir);
  pan.pan?.setValueAtTime(-0.85 * o.dir, t);
  pan.pan?.linearRampToValueAtTime(0.85 * o.dir, t + o.dur);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(o.level, t + o.dur * 0.45);
  amp.gain.linearRampToValueAtTime(0, t + o.dur);
  chain(src, bp, amp, pan.node).connect(dest);

  // Tiếng máy: trầm dần khi xe đi qua (hiệu ứng Doppler giản lược).
  const eng = ctx.createOscillator();
  eng.type = 'sawtooth';
  eng.frequency.setValueAtTime(o.pitch * 1.06, t);
  eng.frequency.linearRampToValueAtTime(o.pitch * 0.92, t + o.dur);
  chain(eng, filter(ctx, 'lowpass', 420, 0.7), gain(ctx, 0.5), amp);

  src.start(t, Math.random() * noise.duration);
  src.stop(t + o.dur + 0.05);
  eng.start(t);
  eng.stop(t + o.dur + 0.05);
  release(src, pan.node);
}

export type KeyKind = 'key' | 'back' | 'enter';

/** Tiếng gõ một phím: tiếng "tách" ngắn cộng chút tiếng "cộc" của thân bàn phím. */
export function keyClick(ctx: BaseAudioContext, dest: AudioNode, t: number, noise: AudioBuffer, kind: KeyKind, level: number): void {
  const center = kind === 'enter' ? 1500 : kind === 'back' ? 2700 : rnd(1900, 2600);
  const peak = level * (kind === 'enter' ? 1.35 : rnd(0.75, 1));
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const amp = gain(ctx, 0);
  const pan = panner(ctx, rnd(-0.18, 0.18));
  chain(src, filter(ctx, 'bandpass', center, 1.4), amp, pan.node).connect(dest);
  amp.gain.setValueAtTime(peak, t);
  amp.gain.setTargetAtTime(0, t + 0.002, 0.006);
  src.start(t, Math.random() * (noise.duration - 0.1), 0.05);

  const thock = ctx.createOscillator();
  thock.frequency.setValueAtTime(kind === 'enter' ? 190 : 260, t);
  thock.frequency.exponentialRampToValueAtTime(kind === 'enter' ? 100 : 130, t + 0.03);
  const tAmp = gain(ctx, 0);
  tAmp.gain.setValueAtTime(peak * 0.35, t);
  tAmp.gain.setTargetAtTime(0, t + 0.004, 0.012);
  chain(thock, tAmp, pan.node);
  thock.start(t);
  thock.stop(t + 0.09);
  release(thock, pan.node);
}

/** Dãy nốt ngắn dùng cho chuông báo động và điệu nhạc ăn mừng. */
function notes(ctx: BaseAudioContext, dest: AudioNode, t: number, type: OscillatorType, cutoff: number, seq: [freq: number, at: number, hold: number, level: number, tail: number][]): void {
  const lp = filter(ctx, 'lowpass', cutoff, 0.7);
  lp.connect(dest);
  let latest: OscillatorNode | null = null;
  let latestEnd = 0;
  for (const [freq, at, hold, level, tail] of seq) {
    const v = ctx.createOscillator();
    v.type = type;
    v.frequency.value = freq;
    const amp = gain(ctx, 0);
    chain(v, amp, lp);
    const end = envelope(amp.gain, t + at, level, 0.008, hold, tail);
    v.start(t + at);
    v.stop(end);
    if (end > latestEnd) {
      latestEnd = end;
      latest = v;
    }
  }
  if (latest) release(latest, lp);
}

/** Báo động khi có sự cố: ba lần "tí – tu" gấp gáp nhưng nhỏ. */
export function alarm(ctx: BaseAudioContext, dest: AudioNode, t: number, level: number): void {
  const seq: [number, number, number, number, number][] = [];
  for (let i = 0; i < 3; i++) {
    seq.push([932, i * 0.34, 0.1, level, 0.05]);
    seq.push([698, i * 0.34 + 0.15, 0.1, level, 0.05]);
  }
  notes(ctx, dest, t, 'square', 2400, seq);
}

/** Xử lý xong sự cố: hợp âm rải đi lên, nốt cuối ngân một chút. */
export function jingle(ctx: BaseAudioContext, dest: AudioNode, t: number, level: number): void {
  const seq: [number, number, number, number, number][] = [
    [523.25, 0, 0.05, level, 0.25],
    [659.25, 0.1, 0.05, level, 0.25],
    [783.99, 0.2, 0.05, level, 0.25],
    [1046.5, 0.32, 0.08, level * 1.1, 0.7],
    [1318.5, 0.32, 0.08, level * 0.45, 0.7],
  ];
  notes(ctx, dest, t, 'triangle', 5000, seq);
}

/** Tiếng mèo kêu: âm răng cưa uốn giọng lên rồi xuống, lọc qua hai dải cộng hưởng. */
export function meow(ctx: BaseAudioContext, dest: AudioNode, t: number, level: number): void {
  const dur = rnd(0.42, 0.6);
  const base = rnd(480, 560);
  const v = ctx.createOscillator();
  v.type = 'sawtooth';
  v.frequency.setValueAtTime(base, t);
  v.frequency.linearRampToValueAtTime(base * 1.5, t + dur * 0.35);
  v.frequency.linearRampToValueAtTime(base * 1.05, t + dur);
  const amp = gain(ctx, 0);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(level, t + dur * 0.25);
  amp.gain.setValueAtTime(level, t + dur * 0.55);
  amp.gain.linearRampToValueAtTime(0, t + dur);
  amp.connect(dest);
  const f1 = filter(ctx, 'bandpass', 1100, 2.2);
  f1.frequency.setValueAtTime(900, t);
  f1.frequency.linearRampToValueAtTime(1500, t + dur * 0.4);
  f1.frequency.linearRampToValueAtTime(1000, t + dur);
  chain(v, f1, amp);
  chain(v, filter(ctx, 'bandpass', 2600, 3), gain(ctx, 0.4), amp);
  v.start(t);
  v.stop(t + dur + 0.05);
  release(v, amp);
}

/** Tiếng sấm: rền trầm lăn dài vài giây; sét gần (`far` nhỏ) thì có thêm tiếng "đoàng" ở đầu. */
export function thunder(ctx: BaseAudioContext, dest: AudioNode, t: number, noise: AudioBuffer, o: { level: number; far: number; pan: number; muffled: boolean }): void {
  const out = panner(ctx, o.pan);
  const lp = filter(ctx, 'lowpass', o.muffled ? 220 : 900 - 550 * o.far, 0.4);
  const amp = gain(ctx, 0);
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  chain(src, lp, amp, out.node).connect(dest);
  const dur = 3 + 2.5 * o.far;
  const level = o.level * (1 - 0.55 * o.far);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(level, t + 0.04 + 0.5 * o.far);
  // Rền từng đợt, mỗi đợt nhỏ dần.
  const n = 5;
  for (let i = 1; i <= n; i++) amp.gain.linearRampToValueAtTime(level * (1 - i / (n + 1)) * rnd(0.45, 1), t + 0.5 + ((dur - 0.7) * i) / n);
  amp.gain.linearRampToValueAtTime(0, t + dur);
  if (o.far < 0.4 && !o.muffled) {
    const crack = gain(ctx, 0);
    chain(src, filter(ctx, 'highpass', 1200, 0.5), crack, out.node);
    envelope(crack.gain, t, level * 0.5, 0.003, 0.03, 0.35);
  }
  src.start(t, Math.random() * noise.duration);
  src.stop(t + dur + 0.05);
  release(src, out.node);
}

/** Một quả pháo hoa nổ ở xa: tiếng "bụp" trầm, rồi tia lửa lép bép. `muffled`: nghe từ trong nhà. */
export function boom(ctx: BaseAudioContext, dest: AudioNode, t: number, noise: AudioBuffer, o: { level: number; pan: number; muffled: boolean }): void {
  const out = panner(ctx, o.pan);
  const lp = filter(ctx, 'lowpass', o.muffled ? 420 : 5200, 0.5);
  chain(lp, out.node).connect(dest);
  const thump = ctx.createOscillator();
  thump.frequency.setValueAtTime(rnd(105, 130), t);
  thump.frequency.exponentialRampToValueAtTime(42, t + 0.35);
  const low = gain(ctx, 0);
  chain(thump, low, lp);
  const end = envelope(low.gain, t, o.level, 0.006, 0.05, 0.5);
  thump.start(t);
  thump.stop(end);

  const burst = ctx.createBufferSource();
  burst.buffer = noise;
  burst.loop = true;
  const body = gain(ctx, 0);
  chain(burst, filter(ctx, 'lowpass', 900, 0.4), body, lp);
  envelope(body.gain, t, o.level * 1.6, 0.004, 0.04, 0.6);
  // Lép bép: vài chục hạt nhiễu cao tần rải rác sau tiếng nổ.
  const crackle = gain(ctx, 0);
  chain(burst, filter(ctx, 'highpass', 2600, 0.7), crackle, lp);
  crackle.gain.setValueAtTime(0, t);
  for (let i = 0; i < 14; i++) {
    const at = t + 0.3 + i * 0.07 + rnd(0, 0.05);
    crackle.gain.setValueAtTime(o.level * rnd(0.3, 0.9) * (1 - i / 16), at);
    crackle.gain.setTargetAtTime(0, at + 0.004, 0.008);
  }
  burst.start(t, Math.random() * noise.duration);
  burst.stop(t + 1.6);
  release(burst, out.node);
}

/** Tiếng cốc chén chạm nhau khe khẽ ở quán. */
export function bark(ctx: BaseAudioContext, dest: AudioNode, t: number, level: number): void {
  for (let i = 0; i < 2; i++) {
    const at = t + i * 0.24;
    const v = ctx.createOscillator();
    v.type = 'sawtooth';
    v.frequency.setValueAtTime(rnd(300, 340), at);
    v.frequency.exponentialRampToValueAtTime(150, at + 0.13);
    const amp = gain(ctx, 0);
    amp.connect(dest);
    chain(v, filter(ctx, 'bandpass', 750, 1.1), amp);
    const end = envelope(amp.gain, at, level, 0.008, 0.03, 0.13);
    v.start(at);
    v.stop(end);
    release(v, amp);
  }
}

/** Vợt chạm cầu: một tiếng "bốp" khô và ngắn. */
export function smack(ctx: BaseAudioContext, dest: AudioNode, t: number, noise: AudioBuffer, level: number, pan: number): void {
  const out = panner(ctx, pan);
  out.node.connect(dest);
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const amp = gain(ctx, 0);
  chain(src, filter(ctx, 'bandpass', 1500, 1.4), amp, out.node);
  const end = envelope(amp.gain, t, level, 0.001, 0.008, 0.06);
  src.start(t, Math.random() * noise.duration * 0.5);
  src.stop(end);
  release(src, out.node);
}

/** Một nốt đàn ghi ta gảy nhẹ. */
export function pluck(ctx: BaseAudioContext, dest: AudioNode, t: number, freq: number, level: number): void {
  const v = ctx.createOscillator();
  v.type = 'triangle';
  v.frequency.value = freq;
  const amp = gain(ctx, 0);
  chain(v, filter(ctx, 'lowpass', 2200, 0.7), amp).connect(dest);
  const end = envelope(amp.gain, t, level, 0.004, 0.02, 0.7);
  v.start(t);
  v.stop(end);
  release(v, amp);
}

/** Lá cây sột soạt. */
export function rustle(ctx: BaseAudioContext, dest: AudioNode, t: number, noise: AudioBuffer, level: number): void {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const amp = gain(ctx, 0);
  chain(src, filter(ctx, 'bandpass', 3200, 0.7), amp).connect(dest);
  amp.gain.setValueAtTime(0, t);
  for (let i = 0; i < 5; i++) {
    amp.gain.setTargetAtTime(level * (1 - i / 6), t + i * 0.12, 0.015);
    amp.gain.setTargetAtTime(level * 0.12, t + i * 0.12 + 0.05, 0.03);
  }
  amp.gain.setTargetAtTime(0, t + 0.62, 0.05);
  src.start(t, Math.random() * noise.duration);
  src.stop(t + 1);
  release(src, amp);
}

export function clink(ctx: BaseAudioContext, dest: AudioNode, t: number, level: number, pan: number): void {
  const base = rnd(2300, 3400);
  const out = panner(ctx, pan);
  out.node.connect(dest);
  [1, 2.76].forEach((mul, i) => {
    const v = ctx.createOscillator();
    v.frequency.value = base * mul;
    const amp = gain(ctx, 0);
    chain(v, amp, out.node);
    const end = envelope(amp.gain, t, level * (i === 0 ? 1 : 0.35), 0.002, 0.004, i === 0 ? 0.22 : 0.1);
    v.start(t);
    v.stop(end);
    if (i === 0) release(v, out.node);
  });
}
