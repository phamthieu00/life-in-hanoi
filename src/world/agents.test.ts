import { describe, expect, it } from 'vitest';
import { STOP_LINE, advance, spawn, stopAt, trackAt, type Agent, type Body } from './agents';
import { EDGES } from './roadGraph';
import { cycleColor, isSignalised } from './signals';

const SCOOTER: Body = { len: 1.7, width: 0.6 };
const CAR: Body = { len: 4.8, width: 2.1 };
const BUS: Body = { len: 10.4, width: 2.8 };

function city(): Agent[] {
  const all: Agent[] = [];
  for (let i = 0; i < 300; i++) all.push(spawn([1.8, 4.2], [1.0, 3.6], SCOOTER, all));
  for (let i = 0; i < 44; i++) all.push(spawn([2.4, 4.4], [2.0, 3.0], CAR, all));
  for (let i = 0; i < 8; i++) all.push(spawn([2.2, 3.4], [2.4, 2.8], BUS, all));
  return all;
}

describe('xe trên phố', () => {
  it('10 phút: không xe nào vượt đèn đỏ hay đèn vàng, không kẹt cứng', () => {
    const all = city();
    const passed = { green: 0, yellow: 0, red: 0 };
    const idle = all.map(() => 0);
    let longest = 0;
    let overlaps = 0;
    const dt = 1 / 30;
    for (let f = 0; f < 30 * 600; f++) {
      const now = f * dt;
      const before = all.map((a) => ({ edge: a.edge, fwd: a.fwd, t: a.t }));
      advance(all, dt, (node, horiz) => cycleColor(node, horiz, now));
      all.forEach((a, i) => {
        const b = before[i];
        const e = EDGES[b.edge];
        const node = b.fwd ? e.b : e.a;
        // Đầu xe vừa cắt qua vạch dừng.
        const front = a.body.len / 2;
        const line = e.len - STOP_LINE;
        if (isSignalised(node) && a.edge === b.edge) {
          const color = cycleColor(node, e.horiz, now);
          if (b.t + front <= line && a.t + front > line && color !== 'yellow') passed[color]++;
          // Đèn vàng: xe chưa tới điểm dừng thì phải dừng, xe đã tới sát vạch thì được đi nốt.
          if (b.t <= stopAt(a) && a.t > stopAt(a) && color === 'yellow') passed.yellow++;
        }
        idle[i] = a.edge === b.edge && a.t === b.t ? idle[i] + dt : 0;
        longest = Math.max(longest, idle[i]);
      });
      if (f % 300 === 0) {
        for (let i = 0; i < all.length; i++) {
          for (let j = i + 1; j < all.length; j++) {
            const p = all[i];
            const q = all[j];
            if (p.edge !== q.edge || p.fwd !== q.fwd || Math.abs(p.lane - q.lane) >= (p.body.width + q.body.width) / 2) continue;
            // Bỏ qua lúc nhập làn ngay giữa ngã tư.
            if (Math.min(p.t, q.t) < 8) continue;
            if (Math.abs(p.t - q.t) < (p.body.len + q.body.len) / 2) overlaps++;
          }
        }
      }
    }
    expect(passed.green).toBeGreaterThan(2000);
    expect(passed.red).toBe(0);
    expect(passed.yellow).toBe(0);
    expect(overlaps).toBe(0);
    expect(longest).toBeLessThan(120);
  });

  it('xe đi sau dừng sau nhân vật đang chờ đèn', () => {
    const a = spawn([4, 4], [2.3, 2.3], CAR);
    Object.assign(a, { edge: 0, fwd: true, t: 10 });
    const obstacle = { edge: 0, fwd: true, t: 80, lane: 2.3, tailSmall: 10, tailBig: 10, width: 4 };
    for (let f = 0; f < 3000; f++) advance([a], 1 / 30, () => 'green', obstacle);
    expect(a.t + a.body.len / 2).toBeCloseTo(70, 1);
  });

  it('tìm đúng đoạn đường của nhân vật', () => {
    const e = EDGES[0];
    const yaw = Math.atan2(e.bx - e.ax, e.bz - e.az);
    expect(trackAt(e.ax + 30, e.az + 2.3, yaw)).toMatchObject({ edge: 0, fwd: true });
  });
});
