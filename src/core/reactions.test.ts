import { describe, expect, it } from 'vitest';
import { ACT_META, type Activity } from '../config/schedule';
import { HERO_LINES, heroReply, isTap, pick } from './reactions';

describe('bấm vào nhân vật', () => {
  const at = (activity: Activity, extra = {}) => heroReply({ activity, driving: false, incident: false, ...extra }, 0);

  it('hoạt động nào cũng có câu trả lời', () => {
    for (const a of Object.keys(ACT_META) as Activity[]) expect(HERO_LINES[a].length, a).toBeGreaterThan(0);
  });

  it('đang ngủ chỉ suỵt, không vẫy tay', () => {
    expect(at('sleep')).toEqual({ text: '🤫 Suỵt…', wave: false, horn: false });
  });

  it('đang lái xe chỉ bấm còi, xuống xe nghỉ thì chào được', () => {
    expect(at('ride', { driving: true })).toMatchObject({ wave: false, horn: true });
    expect(at('roadtrip', { driving: true })).toMatchObject({ wave: false, horn: true });
    expect(at('roadtrip')).toMatchObject({ wave: true, horn: false });
  });

  it('đang có sự cố thì không bị ngắt', () => {
    expect(at('work', { incident: true })).toBeNull();
    expect(at('work')).toMatchObject({ wave: true });
  });

  it('bấm liên tiếp đổi câu; kéo camera không tính là bấm', () => {
    expect(pick(['a', 'b'], 0)).not.toBe(pick(['a', 'b'], 1));
    expect(pick(['a', 'b'], 2)).toBe('a');
    expect(isTap(0)).toBe(true);
    expect(isTap(5)).toBe(true);
    expect(isTap(20)).toBe(false);
  });
});
