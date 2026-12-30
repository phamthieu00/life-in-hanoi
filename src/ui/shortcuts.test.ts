import { describe, expect, it } from 'vitest';
import { WEEKEND_MODES, resolve } from '../core/schedule';
import { parseHanoi } from '../core/time';
import { actionFor, neighbourStart } from './shortcuts';

const at = (s: string) => parseHanoi(s, 0)!;

describe('phím tắt', () => {
  it('đổi phím thành hành động, chữ hoa chữ thường như nhau', () => {
    expect(actionFor({ key: 'ArrowRight' })).toBe('next');
    expect(actionFor({ key: 'M' })).toBe('map');
    expect(actionFor({ key: 'm' })).toBe('map');
    expect(actionFor({ key: '3' })).toEqual({ speed: 5 });
    expect(actionFor({ key: '?' })).toBe('help');
    expect(actionFor({ key: 'b' })).toBe('stamps');
    expect(actionFor({ key: 'D' })).toBe('lapse');
    expect(actionFor({ key: 'r' })).toBe('radio');
    expect(actionFor({ key: 'y' })).toBe('year');
    expect(actionFor({ key: 'G' })).toBe('drive');
    expect(actionFor({ key: '7' })).toBeNull();
    expect(actionFor({ key: 'q' })).toBeNull();
  });

  it('nhường phím cho trình duyệt khi có Ctrl, Cmd, Alt', () => {
    for (const mod of ['ctrlKey', 'metaKey', 'altKey']) expect(actionFor({ key: 's', [mod]: true }), mod).toBeNull();
  });

  it('tới rồi lui về đúng hoạt động cũ, không kẹt ở nửa đêm', () => {
    for (const mode of WEEKEND_MODES) {
      let ms = at('2027-02-02T10:00');
      for (let i = 0; i < 150; i++) {
        const here = resolve(ms, mode);
        const next = neighbourStart(ms, mode, 1);
        expect(next, `${mode} ${i}`).toBeGreaterThan(ms);
        const there = resolve(next, mode);
        expect(`${there.seg.activity}${there.seg.scene}${there.seg.from}`).not.toBe(`${here.seg.activity}${here.seg.scene}${here.seg.from}`);
        expect(there.elapsed).toBeLessThan(3);
        const back = neighbourStart(next, mode, -1);
        expect(back).toBeLessThan(next);
        expect(resolve(back, mode).seg.activity).toBe(here.seg.activity);
        ms = next;
      }
    }
  });
});
