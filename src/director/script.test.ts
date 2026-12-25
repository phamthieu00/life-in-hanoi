import { describe, expect, it, vi } from 'vitest';
import { resolve } from '../core/schedule';
import { hanoiMs } from '../core/time';
import { BEER_SPOTS } from '../sets/BeerSet';
import { CAFE_SPOTS } from '../sets/CafeSet';
import { COURT_SPOTS } from '../sets/CourtSet';
import { GYM_SPOTS } from '../sets/GymSet';
import { LAKE_SPOTS } from '../sets/LakeSet';
import { LUNCH_SPOTS } from '../sets/LunchSet';
import { OFFICE_SPOTS } from '../sets/OfficeSet';
import { QUE_SPOTS } from '../sets/QueSet';
import { ROOM_SPOTS } from '../sets/RoomSet';
import { beatFor } from './script';

// Các cảnh kéo theo phần giao diện cần trình duyệt; ở đây chỉ cần bảng chỗ đứng.
vi.mock('../ui/portal', () => ({ htmlPortal: { current: null } }));

const SPOTS = { room: ROOM_SPOTS, office: OFFICE_SPOTS, cafe: CAFE_SPOTS, lunch: LUNCH_SPOTS, gym: GYM_SPOTS, que: QUE_SPOTS, court: COURT_SPOTS, lake: LAKE_SPOTS, beer: BEER_SPOTS };
const START = hanoiMs(2026, 12, 21);
const at = (day: number, h: number, m: number) => resolve(hanoiMs(2026, 12, day, h, m));

describe('kịch bản trong ngày', () => {
  it('60 ngày, mỗi 2 phút: luôn có việc để làm, đúng cảnh, chỗ đứng có thật', () => {
    for (let ms = START; ms < START + 60 * 86400_000; ms += 120_000) {
      const r = resolve(ms);
      const beat = beatFor(r);
      expect(beat.scene).toBe(r.seg.scene);
      expect(beat.status).toBeTruthy();
      if (beat.scene !== 'city' && beat.scene !== 'road') expect(SPOTS[beat.scene][beat.spot], `${beat.scene}/${beat.spot}`).toBeDefined();
    }
  });

  it('ngày nghỉ không nói chuyện đi làm', () => {
    for (let ms = START; ms < START + 60 * 86400_000; ms += 120_000) {
      const r = resolve(ms);
      if (r.weekend) expect(beatFor(r).status).not.toMatch(/đi làm|cơm trưa/);
    }
  });

  it('mỗi thứ một bài tập', () => {
    const main = [21, 22, 23, 24, 25].map((day) => beatFor(at(day, 7, 0)).status);
    expect(new Set(main).size).toBe(5);
    expect(main[2]).toContain('chân');
  });

  it('gọi nhiều lần không làm câu thoại dài thêm', () => {
    const r = at(24, 7, 0);
    const first = beatFor(r).bubbles.length;
    for (let i = 0; i < 50; i++) beatFor(r);
    expect(beatFor(r).bubbles.length).toBe(first);
  });
});
