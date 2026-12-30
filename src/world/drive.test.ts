import { describe, expect, it } from 'vitest';
import { ME } from '../config/me';
import { mulberry32 } from '../core/rng';
import { CHECKPOINTS, CHECK_RADIUS, MAX_SPEED, ROAD_RECTS, bearing, cameraSpot, checkpointAt, clampToRoads, districtAt, fmtDist, fromEastWest, junctionAt, kmhOf, nearestOpen, startPose, stepDrive, type DriveState } from './drive';
import { EDGES, XS, ZS, nodePos, placeNode } from './roadGraph';

const onRoad = (x: number, z: number) => ROAD_RECTS.some((r) => x >= r.x0 - 1e-6 && x <= r.x1 + 1e-6 && z >= r.z0 - 1e-6 && z <= r.z1 + 1e-6);
const run = (s: DriveState, input: { throttle: number; steer: number }, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) stepDrive(s, input, 1 / 60);
  return s;
};
/** Giữa một đoạn phố dài chạy theo hướng bắc – nam, quay mũi về phía nam. */
const midBlock = (): DriveState => ({ x: XS[6], z: (ZS[5] + ZS[6]) / 2 - 30, yaw: 0, speed: 0 });

describe('lòng đường', () => {
  it('giữ nguyên điểm đang ở trên đường', () => {
    for (const e of EDGES) {
      const c = clampToRoads((e.ax + e.bx) / 2, (e.az + e.bz) / 2);
      expect(c.off).toBe(0);
    }
  });

  it('kéo điểm ở giữa ô phố về mép đường gần nhất', () => {
    const x = (XS[0] + XS[1]) / 2;
    const z = ZS[5] + 20;
    const c = clampToRoads(x, z);
    expect(c.off).toBeGreaterThan(10);
    expect(onRoad(c.x, c.z)).toBe(true);
    expect(c.x).toBe(x);
  });
});

describe('lái xe', () => {
  it('vặn ga thì tăng tốc tới tối đa rồi giữ nguyên', () => {
    const s = run(midBlock(), { throttle: 1, steer: 0 }, 3);
    expect(s.speed).toBeCloseTo(MAX_SPEED, 5);
    expect(s.z).toBeGreaterThan(midBlock().z + 8);
    expect(s.x).toBe(XS[6]);
  });

  it('ga nửa chừng thì chỉ chạy nửa tốc độ', () => {
    expect(run(midBlock(), { throttle: 0.5, steer: 0 }, 3).speed).toBeCloseTo(MAX_SPEED / 2, 5);
  });

  it('phanh thì dừng hẳn rồi mới lùi', () => {
    const s = run(midBlock(), { throttle: 1, steer: 0 }, 2);
    run(s, { throttle: -1, steer: 0 }, 0.3);
    expect(s.speed).toBeGreaterThanOrEqual(0);
    expect(s.speed).toBeLessThan(MAX_SPEED - 3);
    run(s, { throttle: -1, steer: 0 }, 2);
    expect(s.speed).toBeLessThan(0);
    expect(s.speed).toBeGreaterThanOrEqual(-2.4);
  });

  it('nhả ga thì xe trôi rồi đứng lại', () => {
    const s = run(midBlock(), { throttle: 1, steer: 0 }, 1);
    expect(run(s, { throttle: 0, steer: 0 }, 5).speed).toBe(0);
  });

  it('đứng yên thì bẻ lái không quay được xe', () => {
    expect(run(midBlock(), { throttle: 0, steer: 1 }, 1).yaw).toBe(0);
  });

  it('bẻ lái phải thì rẽ phải, lùi thì ngược lại', () => {
    const s = midBlock();
    s.speed = 3;
    stepDrive(s, { throttle: 0.5, steer: 1 }, 0.1);
    // Quay mũi về nam thì tay phải là hướng tây (x giảm).
    expect(s.yaw).toBeLessThan(0);
    const back = midBlock();
    back.speed = -2;
    stepDrive(back, { throttle: -1, steer: 1 }, 0.1);
    expect(back.yaw).toBeGreaterThan(0);
  });

  it('đâm thẳng vào vỉa hè thì gần như dừng lại, vẫn nằm trong lòng đường', () => {
    const s = midBlock();
    s.yaw = Math.PI / 2;
    run(s, { throttle: 1, steer: 0 }, 4);
    expect(onRoad(s.x, s.z)).toBe(true);
    expect(s.speed).toBeLessThan(1.5);
    expect(s.x - XS[6]).toBeLessThan(4.5);
  });

  it('chạm chéo thì trượt dọc theo mép đường và tự nắn hướng', () => {
    const s = midBlock();
    s.yaw = 0.5;
    run(s, { throttle: 1, steer: 0 }, 4);
    expect(Math.abs(s.yaw)).toBeLessThan(0.1);
    expect(s.speed).toBeGreaterThan(MAX_SPEED - 1.5);
  });

  it('lái lung tung thế nào cũng không ra khỏi đường', () => {
    const rnd = mulberry32(7);
    const s = startPose(ME.home);
    let steer = 0;
    for (let i = 0; i < 60 * 240; i++) {
      if (i % 40 === 0) steer = rnd() * 2 - 1;
      stepDrive(s, { throttle: rnd() < 0.05 ? -1 : 1, steer }, 1 / 60);
      if (!onRoad(s.x, s.z)) throw new Error(`ra khỏi đường ở (${s.x}, ${s.z})`);
    }
    expect(Math.hypot(s.x - startPose(ME.home).x, s.z - startPose(ME.home).z)).toBeGreaterThan(1);
  });
});

describe('ngã tư', () => {
  it('nhận ra ngã tư có đèn và chiều đi vào', () => {
    const node = placeNode('dong_da');
    const [x, z] = nodePos(node);
    expect(junctionAt(x, z)).toBe(node);
    expect(junctionAt(x + 5, z)).toBe(node);
    expect(junctionAt(x + 40, z)).toBe(-1);
    expect(fromEastWest(node, x + 5.4, z + 1)).toBe(true);
    expect(fromEastWest(node, x - 1, z - 5.4)).toBe(false);
  });
});

describe('điểm check-in', () => {
  it('có 12 điểm khác nhau, nằm trên đường và không chồng lên nhau', () => {
    expect(CHECKPOINTS).toHaveLength(12);
    expect(new Set(CHECKPOINTS.map((c) => c.id)).size).toBe(12);
    for (const c of CHECKPOINTS) {
      expect(clampToRoads(c.x, c.z).off).toBe(0);
      expect(checkpointAt(c.x, c.z)).toBe(c);
      for (const o of CHECKPOINTS) if (o !== c) expect(Math.hypot(o.x - c.x, o.z - c.z)).toBeGreaterThan(CHECK_RADIUS * 2);
    }
  });

  it('xuất phát ở đâu thì check-in luôn điểm đó', () => {
    for (const place of [ME.home, ME.office, ME.cafe, ME.gym, ME.court, ME.beer]) {
      const s = startPose(place);
      expect(clampToRoads(s.x, s.z).off).toBe(0);
      expect(checkpointAt(s.x, s.z)).not.toBeNull();
      // Không đứng trong ngã tư, và trước mặt còn đường để chạy.
      expect(junctionAt(s.x, s.z)).toBe(-1);
      expect(clampToRoads(s.x + Math.sin(s.yaw) * 30, s.z + Math.cos(s.yaw) * 30).off).toBe(0);
    }
  });

  it('chỉ tới điểm chưa ghé gần nhất', () => {
    const home = CHECKPOINTS[0];
    expect(nearestOpen(home.x, home.z, {})?.cp).toBe(home);
    const next = nearestOpen(home.x, home.z, { home: 1 });
    expect(next?.cp.id).not.toBe('home');
    expect(next?.dist).toBeGreaterThan(CHECK_RADIUS);
    expect(nearestOpen(0, 0, Object.fromEntries(CHECKPOINTS.map((c) => [c.id, 1])))).toBeNull();
  });

  it('mũi tên chỉ đúng phía', () => {
    const s: DriveState = { x: 0, z: 0, yaw: 0, speed: 0 };
    expect(bearing(s, 0, 50)).toBeCloseTo(0);
    expect(bearing(s, -50, 0)).toBeCloseTo(Math.PI / 2);
    expect(bearing(s, 50, 0)).toBeCloseTo(-Math.PI / 2);
    expect(Math.abs(bearing(s, 0, -50))).toBeCloseTo(Math.PI);
  });
});

describe('hiển thị', () => {
  it('gọi tên quận và cây cầu', () => {
    const [x, z] = nodePos(placeNode('hoan_kiem'));
    expect(districtAt(x + 10, z - 10)).toBe('Hoàn Kiếm');
    const bridge = CHECKPOINTS.find((c) => c.id === 'cau')!;
    expect(districtAt(bridge.x, bridge.z)).toBe('Cầu Long Biên');
  });

  it('đổi tốc độ và quãng đường sang số dễ đọc', () => {
    expect(Math.round(kmhOf(MAX_SPEED))).toBe(78);
    expect(fmtDist(100)).toBe('300 m');
    expect(fmtDist(1)).toBe('10 m');
    expect(fmtDist(400)).toBe('1,2 km');
  });
});

describe('máy quay', () => {
  it('đứng sát tim đường dù xe chạy sát vỉa hè', () => {
    const x = XS[6] - 3.8;
    const z = (ZS[5] + ZS[6]) / 2;
    const cam = cameraSpot(x, z - 9.5);
    expect(Math.abs(cam.x - XS[6])).toBeCloseTo(1.6);
    expect(cam.z).toBe(z - 9.5);
  });

  it('ở giữa ô phố thì dời ra đường gần nhất', () => {
    const cam = cameraSpot(XS[6] + 30, (ZS[5] + ZS[6]) / 2);
    expect(cam.x - XS[6]).toBeCloseTo(1.6);
  });
});
