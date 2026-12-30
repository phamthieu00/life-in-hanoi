import { describe, expect, it } from 'vitest';
import { BEATS, TRACK_NAMES, TRACK_SECONDS, barNotes, barSeconds, midiHz, trackAt, type Voice } from './lofi';

const SLOT = TRACK_SECONDS * 1000;
const T0 = Date.UTC(2026, 11, 30, 13);

describe('radio lo-fi', () => {
  it('đổi nốt MIDI ra tần số', () => {
    expect(midiHz(69)).toBe(440);
    expect(midiHz(57)).toBeCloseTo(220);
  });

  it('trong một bản thì tên, nhịp và hợp âm giữ nguyên', () => {
    const a = trackAt(T0 - (T0 % SLOT) + 1000);
    const b = trackAt(T0 - (T0 % SLOT) + SLOT - 1000);
    expect(b).toEqual(a);
    expect(a.bpm).toBeGreaterThanOrEqual(68);
    expect(a.bpm).toBeLessThanOrEqual(80);
    expect(a.chords).toHaveLength(4);
    expect(barSeconds(a)).toBeCloseTo(240 / a.bpm);
  });

  it('hai bản liền nhau không trùng tên, và tên nào cũng có lúc được phát', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const here = trackAt(T0 + i * SLOT).name;
      expect(here).not.toBe(trackAt(T0 + (i + 1) * SLOT).name);
      seen.add(here);
    }
    expect(seen.size).toBe(TRACK_NAMES.length);
  });

  it('cùng bản cùng ô nhịp thì ra đúng những nốt ấy, và lặp lại sau tám ô', () => {
    const track = trackAt(T0);
    expect(barNotes(track, 3)).toEqual(barNotes(track, 3));
    expect(barNotes(track, 11)).toEqual(barNotes(track, 3));
  });

  it('mọi nốt nằm trong ô nhịp, đúng quãng của nhạc cụ', () => {
    for (let s = 0; s < 40; s++) {
      const track = trackAt(T0 + s * SLOT);
      const voices = new Set<Voice>();
      for (let bar = 0; bar < 8; bar++) {
        const notes = barNotes(track, bar);
        expect(notes.filter((n) => n.voice === 'kick').length).toBeGreaterThanOrEqual(2);
        expect(notes.filter((n) => n.voice === 'snare')).toHaveLength(2);
        for (const n of notes) {
          voices.add(n.voice);
          expect(n.at).toBeGreaterThanOrEqual(0);
          expect(n.at).toBeLessThan(BEATS);
          expect(n.dur).toBeGreaterThan(0);
          expect(n.vel).toBeGreaterThan(0);
          expect(n.vel).toBeLessThanOrEqual(1);
          if (n.voice === 'bass') expect(n.freq).toBeLessThan(midiHz(46));
          if (n.voice === 'keys') {
            expect(n.freq).toBeGreaterThanOrEqual(midiHz(55));
            expect(n.freq).toBeLessThan(midiHz(67));
          }
          if (n.voice === 'lead') {
            expect(n.freq).toBeGreaterThanOrEqual(midiHz(60));
            expect(n.freq).toBeLessThanOrEqual(midiHz(84));
          }
        }
      }
      expect([...voices].sort()).toEqual(['bass', 'hat', 'keys', 'kick', 'lead', 'snare']);
    }
  });
});
