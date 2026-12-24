import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mulberry32 } from '../core/rng';
import { Term } from './engine';
import type { Ctx } from './scripts';

/** Chạy terminal tới khi `done` đúng, trả về số giây đã trôi qua. */
function until(term: Term, done: () => boolean, limit: number): number {
  let t = 0;
  while (!done()) {
    term.update(0.05);
    t += 0.05;
    if (t > limit) throw new Error(`quá ${limit} giây`);
  }
  return t;
}

/** Kịch bản gõ dùng Math.random: cố định hạt giống để lần nào chạy cũng như nhau. */
beforeEach(() => {
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(20261225));
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('terminal', () => {
  it.each<Ctx>(['office', 'home', 'cafe'])('ngồi vào máy ở %s là mở neovim, code xong thì về dòng lệnh', (ctx) => {
    const term = new Term(ctx);
    until(term, () => term.editor !== null, 15);
    expect(term.title).toContain('nvim ~/');
    const before = { ...term.taps };
    until(term, () => term.editor === null, 300);
    expect(term.taps.key).toBeGreaterThan(before.key + 50);
    expect(term.taps.enter).toBeGreaterThan(before.enter);
    expect(term.title).not.toContain('nvim');
  });

  it('sự cố cắt ngang neovim, và các lệnh sửa vẫn in đủ kết quả', () => {
    const term = new Term('office');
    term.allowIncidents = true;
    until(term, () => term.editor !== null, 15);
    for (let i = 0; i < 100; i++) term.update(0.05);
    term.triggerIncident();
    expect(until(term, () => term.mood === 'panic', 5)).toBeLessThan(4);
    expect(term.editor).toBeNull();
    const at = term.lines.length;
    until(term, () => term.mood === 'cheer', 120);
    const fix = term.lines.slice(at);
    expect(fix.filter((l) => l.cmd).length).toBeGreaterThan(1);
    expect(fix.filter((l) => !l.cmd).length).toBeGreaterThan(2);
  });

  it('chạy 40 phút liền không lỗi, và khoảng một nửa thời gian là code', () => {
    for (const ctx of ['office', 'home', 'cafe'] as const) {
      const term = new Term(ctx);
      term.allowIncidents = ctx !== 'cafe';
      let coding = 0;
      for (let i = 0; i < 40 * 600; i++) {
        term.update(0.1);
        if (term.editor) coding++;
      }
      // Đo 450 lượt ngẫu nhiên: trung bình khoảng 55%, thấp nhất 46%.
      expect(coding / (40 * 600), ctx).toBeGreaterThan(0.4);
    }
  });
});
