import { describe, expect, it } from 'vitest';
import { HIT_S, NET_Y, player, shot, shuttle } from './rally';

const dist = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));

describe('trận cầu lông', () => {
  it('quả cầu bay liền mạch, không nhảy chỗ giữa hai cú đánh', () => {
    for (let t = 0; t < 400; t += 0.01) expect(dist(shuttle(t), shuttle(t + 0.01)), `${t}`).toBeLessThan(0.2);
  });

  it('hai bên đánh luân phiên và cầu luôn qua trên lưới', () => {
    for (let k = 0; k < 300; k++) {
      expect(shot(k).who < 2).not.toBe(shot(k + 1).who < 2);
      for (let u = 0; u < 1; u += 0.02) {
        const [x, y] = shuttle((k + u) * HIT_S);
        if (Math.abs(x) < 0.2) expect(y).toBeGreaterThan(NET_Y);
      }
    }
  });

  it('người đánh có mặt đúng chỗ, đúng lúc và đang vung vợt', () => {
    for (let k = 20; k < 300; k++) {
      const { who, p } = shot(k);
      const s = player(who, k * HIT_S);
      expect(Math.hypot(s.x - p[0], s.z - p[2])).toBeLessThan(0.5);
      expect(Math.abs(s.swing ?? 9)).toBeLessThan(0.3);
    }
  });

  it('người chơi chạy chứ không dịch chuyển, và không sang sân bên kia', () => {
    for (let who = 0; who < 4; who++) {
      for (let t = 5; t < 300; t += 0.02) {
        const a = player(who, t);
        const b = player(who, t + 0.02);
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.14);
        expect(a.x < 0).toBe(who < 2);
      }
    }
  });

  it('ai cũng được đánh', () => {
    const hits = [0, 0, 0, 0];
    for (let k = 0; k < 120; k++) hits[shot(k).who]++;
    for (const n of hits) expect(n).toBeGreaterThan(20);
  });
});
