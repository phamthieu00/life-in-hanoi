import type { LofiNote } from './lofi';
import { chain, filter, gain } from './synth';

/**
 * Tiếng đàn của chiếc radio lo-fi: đàn phím điện ấm, bass tròn, bộ trống mềm và tiếng sáo nhỏ.
 * Mỗi nốt là vài bộ dao động sống đúng bằng độ dài nốt rồi tự ngắt.
 */

function done(src: AudioScheduledSourceNode, last: AudioNode): void {
  src.onended = () => {
    try {
      last.disconnect();
    } catch {
      // Đã ngắt từ trước (ví dụ khi tắt hẳn âm thanh).
    }
  };
}

/** Lên nhanh, lùi về mức ngân, rồi tắt dần sau khi hết nốt. Trả về lúc có thể dừng bộ dao động. */
function shape(p: AudioParam, t: number, peak: number, attack: number, sustain: number, hold: number, release: number): number {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.setTargetAtTime(peak * sustain, t + attack, 0.18);
  p.setTargetAtTime(0, t + hold, release / 4);
  return t + hold + release * 1.5;
}

function tone(ctx: BaseAudioContext, type: OscillatorType, freq: number, detune: number, wow: AudioNode | null): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.detune.value = detune;
  // Băng từ quay không đều: cao độ của mọi nốt trôi lên xuống rất chậm theo cùng một nhịp.
  wow?.connect(o.detune);
  return o;
}

export interface RadioKit {
  ctx: BaseAudioContext;
  dest: AudioNode;
  noise: AudioBuffer;
  /** Nguồn dao động chậm (đơn vị cent) nối vào cao độ của các nốt. */
  wow: AudioNode | null;
}

/** Phát một nốt tại thời điểm `t`; `beat` là độ dài một phách (giây), `level` là âm lượng chung. */
export function playNote(kit: RadioKit, note: LofiNote, t: number, beat: number, level: number): void {
  const { ctx, dest, noise, wow } = kit;
  const hold = note.dur * beat;
  const v = note.vel * level;

  if (note.voice === 'keys') {
    const amp = gain(ctx, 0);
    const lp = filter(ctx, 'lowpass', 1500, 0.6);
    chain(lp, amp).connect(dest);
    const end = shape(amp.gain, t, v * 0.34, 0.012, 0.45, hold, 0.5);
    for (const [type, detune, k] of [
      ['triangle', -5, 1],
      ['sine', 6, 0.8],
    ] as const) {
      const o = tone(ctx, type, note.freq, detune, wow);
      chain(o, gain(ctx, k)).connect(lp);
      o.start(t);
      o.stop(end);
      if (type === 'triangle') done(o, amp);
    }
  } else if (note.voice === 'bass') {
    const amp = gain(ctx, 0);
    const o = tone(ctx, 'sine', note.freq, 0, wow);
    const o2 = tone(ctx, 'triangle', note.freq * 2, 0, wow);
    chain(o, amp);
    chain(o2, gain(ctx, 0.18), amp);
    chain(amp, filter(ctx, 'lowpass', 420, 0.7)).connect(dest);
    const end = shape(amp.gain, t, v * 0.75, 0.015, 0.7, hold, 0.22);
    for (const x of [o, o2]) {
      x.start(t);
      x.stop(end);
    }
    done(o, amp);
  } else if (note.voice === 'kick') {
    const amp = gain(ctx, 0);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(118, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    chain(o, amp).connect(dest);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(v * 0.95, t + 0.004);
    amp.gain.setTargetAtTime(0, t + 0.05, 0.07);
    o.start(t);
    o.stop(t + 0.45);
    done(o, amp);
  } else if (note.voice === 'snare' || note.voice === 'hat') {
    const snare = note.voice === 'snare';
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const amp = gain(ctx, 0);
    const band = snare ? filter(ctx, 'bandpass', 1700, 0.9) : filter(ctx, 'highpass', 6800, 0.8);
    chain(src, band, amp).connect(dest);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(v * (snare ? 1.5 : 0.75), t + 0.003);
    amp.gain.setTargetAtTime(0, t + (snare ? 0.03 : 0.01), snare ? 0.055 : 0.02);
    src.start(t, Math.random() * (noise.duration - 0.5));
    src.stop(t + (snare ? 0.4 : 0.15));
    done(src, amp);
  } else {
    // Tiếng sáo nhỏ: sin có rung nhẹ, vào chậm hơn đàn phím.
    const amp = gain(ctx, 0);
    const o = tone(ctx, 'sine', note.freq, 0, wow);
    const o2 = tone(ctx, 'sine', note.freq * 2, 4, wow);
    chain(o, amp);
    chain(o2, gain(ctx, 0.12), amp);
    chain(amp, filter(ctx, 'lowpass', 2400, 0.5)).connect(dest);
    const end = shape(amp.gain, t, v * 0.2, 0.05, 0.7, hold, 0.45);
    for (const x of [o, o2]) {
      x.start(t);
      x.stop(end);
    }
    done(o, amp);
  }
}

/** Tiếng lách tách của đĩa than: một hạt bụi rất ngắn. */
export function crackle(kit: RadioKit, t: number, level: number): void {
  const src = kit.ctx.createBufferSource();
  src.buffer = kit.noise;
  const amp = gain(kit.ctx, 0);
  chain(src, filter(kit.ctx, 'highpass', 2500, 0.7), amp).connect(kit.dest);
  amp.gain.setValueAtTime(level, t);
  amp.gain.setTargetAtTime(0, t + 0.002, 0.003);
  src.start(t, Math.random() * (kit.noise.duration - 0.2));
  src.stop(t + 0.05);
  done(src, amp);
}
