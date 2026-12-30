import { hash2, mulberry32 } from '../core/rng';

/**
 * Soạn nhạc lo-fi cho chiếc radio trong phòng: phần này chỉ quyết định nốt nào, lúc nào (hàm thuần),
 * còn tiếng đàn tổng hợp bằng Web Audio nằm ở `radio.ts`. Không dùng tệp âm thanh nào.
 */
export type Voice = 'keys' | 'bass' | 'kick' | 'snare' | 'hat' | 'lead';

export interface LofiNote {
  voice: Voice;
  /** Vị trí trong ô nhịp và độ dài, tính bằng phách (mỗi ô 4 phách). */
  at: number;
  dur: number;
  /** Tần số (Hz); trống thì bỏ qua. */
  freq: number;
  /** Độ mạnh, 0 – 1. */
  vel: number;
}

interface Chord {
  /** Nốt gốc so với chủ âm (nửa cung) và các quãng của hợp âm. */
  root: number;
  tones: readonly number[];
}

export interface LofiTrack {
  name: string;
  bpm: number;
  /** Chủ âm, số nốt MIDI. */
  key: number;
  chords: readonly Chord[];
  seed: number;
}

export const BEATS = 4;
/** Mỗi bản dài chừng này giây rồi chuyển bản khác. */
export const TRACK_SECONDS = 240;
/** Giai điệu lặp lại sau bấy nhiêu ô nhịp. */
const LOOP_BARS = 8;
/** Móc đơn lệch nhịp trễ đi chừng này phách cho có độ "đung đưa". */
const SWING = 0.14;

export const TRACK_NAMES = ['Mưa đầu ngõ', 'Trà đá vỉa hè', 'Gác trọ nửa đêm', 'Hồ Tây sau mưa', 'Đèn vàng phố cũ', 'Tan ca', 'Mèo nằm bậu cửa', 'Chuyến xe buýt cuối'];

const MAJ9 = [0, 4, 7, 11, 14];
const MIN9 = [0, 3, 7, 10, 14];
const DOM9 = [0, 4, 7, 10, 14];
/** Hợp âm bảy trên từng bậc của giọng trưởng. */
const DEGREE: Record<number, Chord> = {
  1: { root: 0, tones: MAJ9 },
  2: { root: 2, tones: MIN9 },
  3: { root: 4, tones: MIN9 },
  4: { root: 5, tones: MAJ9 },
  5: { root: 7, tones: DOM9 },
  6: { root: 9, tones: MIN9 },
};
const PROGRESSIONS = [
  [2, 5, 1, 6],
  [1, 6, 2, 5],
  [4, 3, 2, 1],
  [6, 2, 5, 1],
  [4, 5, 3, 6],
];
/** Các giọng dùng được: Đô, Rê, Mi giáng, Fa, Son, La giáng, Si giáng. */
const KEYS = [48, 50, 51, 53, 55, 56, 58];
const PENTATONIC = [0, 2, 4, 7, 9];

export const midiHz = (note: number): number => 440 * 2 ** ((note - 69) / 12);

/** Đưa một nốt về trong khoảng [lo, lo + 12). */
const fold = (note: number, lo: number): number => lo + ((((note - lo) % 12) + 12) % 12);

/** Bản nhạc đang phát tại thời điểm `ms`. Hai bản liền nhau không bao giờ trùng tên. */
export function trackAt(ms: number): LofiTrack {
  const slot = Math.floor(ms / (TRACK_SECONDS * 1000));
  // Bước 5 nguyên tố cùng nhau với 8 tên: đi hết lượt mới lặp lại, không bao giờ phát liền hai lần một bản.
  const n = TRACK_NAMES.length;
  const name = TRACK_NAMES[(((slot * 5) % n) + n) % n];
  return {
    name,
    bpm: 68 + Math.floor(hash2(slot, 705) * 5) * 3,
    key: KEYS[Math.floor(hash2(slot, 707) * KEYS.length)],
    chords: PROGRESSIONS[Math.floor(hash2(slot, 709) * PROGRESSIONS.length)].map((d) => DEGREE[d]),
    seed: slot,
  };
}

/** Độ dài một ô nhịp (giây). */
export const barSeconds = (track: LofiTrack): number => (BEATS * 60) / track.bpm;

/** Các nốt của ô nhịp thứ `bar` (đếm từ 0). Cùng bản, cùng ô thì luôn ra đúng những nốt ấy. */
export function barNotes(track: LofiTrack, bar: number): LofiNote[] {
  const at8 = ((bar % LOOP_BARS) + LOOP_BARS) % LOOP_BARS;
  const rng = mulberry32(track.seed * 131 + at8 * 17 + 7);
  const chord = track.chords[at8 % track.chords.length];
  const out: LofiNote[] = [];
  const add = (voice: Voice, at: number, dur: number, note: number, vel: number) => out.push({ voice, at, dur, freq: note ? midiHz(note) : 0, vel });

  // Đàn phím: rải hợp âm (bỏ nốt gốc cho bass) ở đầu ô, thỉnh thoảng đánh lại nhẹ ở nửa sau.
  const voicing = chord.tones.slice(1).map((iv) => fold(track.key + chord.root + iv, 55));
  voicing.forEach((note, i) => add('keys', i * 0.035, 3.5, note, 0.5));
  if (rng() < 0.55) voicing.slice(1).forEach((note, i) => add('keys', 2.5 + i * 0.03, 1.3, note, 0.3));

  // Bass: nốt gốc ở phách 1 và trước phách 4, đôi khi chêm quãng năm.
  const low = fold(track.key + chord.root, 33);
  add('bass', 0, 1.6, low, 0.9);
  add('bass', 2.5, 1.1, low, 0.7);
  if (rng() < 0.4) add('bass', 3.5, 0.45, fold(low + 7, 33), 0.55);

  // Trống: kick 1 và "và của 3", snare 2 và 4, hi-hat móc đơn đung đưa.
  add('kick', 0, 0.3, 0, 1);
  add('kick', 2.5, 0.3, 0, 0.85);
  if (rng() < 0.3) add('kick', 1.75, 0.3, 0, 0.6);
  add('snare', 1, 0.3, 0, 0.8);
  add('snare', 3, 0.3, 0, 0.9);
  for (let k = 0; k < 8; k++) {
    if (rng() < 0.15) continue;
    add('hat', k * 0.5 + (k % 2 ? SWING : 0), 0.1, 0, k % 2 ? 0.4 : 0.6);
  }

  // Giai điệu: nửa sau của vòng lặp mới cất lên, đi từng bậc trên thang năm cung.
  if (at8 >= 4 || rng() < 0.25) {
    let step = Math.floor(rng() * PENTATONIC.length);
    let octave = 0;
    const count = 2 + Math.floor(rng() * 3);
    let at = rng() < 0.5 ? 0.5 : 1;
    for (let i = 0; i < count && at < BEATS - 0.25; i++) {
      step += Math.round(rng() * 4 - 2);
      if (step < 0) {
        step += PENTATONIC.length;
        octave = Math.max(0, octave - 1);
      } else if (step >= PENTATONIC.length) {
        step -= PENTATONIC.length;
        octave = Math.min(1, octave + 1);
      }
      const dur = rng() < 0.4 ? 1 : 0.5;
      // Quá cao thì chói: gập xuống một quãng tám.
      const note = track.key + 12 + octave * 12 + PENTATONIC[step];
      add('lead', at + (Math.round(at * 2) % 2 ? SWING : 0), dur * 1.4, note > 84 ? note - 12 : note, 0.5 + rng() * 0.3);
      at += dur + (rng() < 0.3 ? 0.5 : 0);
    }
  }
  return out;
}
