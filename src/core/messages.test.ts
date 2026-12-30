import { describe, expect, it } from 'vitest';
import { agoLabel, arrived, messagesOf } from './messages';
import { isWorkday } from './routine';
import { WEEKEND_MODES, planDay } from './schedule';
import { TET_DATES } from './season';
import { hm } from './time';

const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86400_000;

describe('messagesOf', () => {
  it('xếp theo giờ, không tới lúc đang ngủ, tua lại vẫn y nguyên', () => {
    for (const mode of WEEKEND_MODES) {
      for (let d = day(2026, 12, 1); d < day(2027, 3, 15); d++) {
        const list = messagesOf(d, mode);
        const plan = planDay(d, mode);
        expect(messagesOf(d, mode)).toEqual(list);
        list.forEach((m, i) => {
          if (i > 0) expect(m.at, `${mode} ${d}`).toBeGreaterThanOrEqual(list[i - 1].at);
          const seg = plan.find((p) => m.at >= p.start && m.at < p.end);
          expect(seg?.activity, `${mode} ${d} ${m.text}`).not.toBe('sleep');
          expect(m.text.length).toBeGreaterThan(0);
        });
      }
    }
  });

  it('ngày đi làm nào cũng có tin, trung bình vài tin một ngày', () => {
    let total = 0;
    let days = 0;
    for (let d = day(2027, 3, 1); d < day(2027, 6, 1); d++) {
      if (!isWorkday(d)) continue;
      days++;
      total += messagesOf(d).length;
    }
    expect(total / days).toBeGreaterThan(2);
    expect(total / days).toBeLessThan(7);
  });

  it('bạn rủ đi bia trước lúc ra quán', () => {
    const d = day(2027, 3, 13);
    const list = messagesOf(d, 'beer');
    const go = planDay(d, 'beer').find((s) => s.to === 'beer')!;
    const invite = list.find((m) => m.who === 'friend' && /lẩu|bia/.test(m.text))!;
    expect(invite.at).toBeLessThan(go.start);
    expect(go.start - invite.at).toBeLessThanOrEqual(75 * 60);
  });

  it('mùng 1 Tết có lời chúc, hôm về quê mẹ dặn đi đường', () => {
    const [y, m, d] = TET_DATES[2];
    const tet = messagesOf(day(y, m, d));
    expect(tet.some((x) => x.who === 'friend' && x.text.includes('Chúc mừng năm mới'))).toBe(true);
    expect(tet.some((x) => x.who === 'boss')).toBe(true);
    // Ngày đầu chuyến về quê: tìm lùi từ mùng 1.
    let go = day(y, m, d);
    while (!planDay(go).some((s) => s.activity === 'roadtrip' && s.to === 'que')) go--;
    expect(messagesOf(go).some((x) => x.who === 'mom' && x.text.includes('Đi đường cẩn thận'))).toBe(true);
  });

  it('lương về đúng một lần mỗi tháng, vào ngày đi làm', () => {
    for (let month = 1; month <= 12; month++) {
      const paid: number[] = [];
      for (let dom = 1; dom <= 28; dom++) if (messagesOf(day(2027, month, dom)).some((x) => x.who === 'bank')) paid.push(dom);
      expect(paid, `tháng ${month}`).toHaveLength(1);
      expect(paid[0]).toBeGreaterThanOrEqual(5);
      expect(isWorkday(day(2027, month, paid[0]))).toBe(true);
    }
  });
});

describe('tiện ích', () => {
  it('arrived chỉ lấy tin đã tới', () => {
    const list = [
      { at: hm('09:00'), who: 'mom' as const, text: 'a' },
      { at: hm('12:00'), who: 'boss' as const, text: 'b' },
    ];
    expect(arrived(list, hm('08:59'))).toHaveLength(0);
    expect(arrived(list, hm('09:00'))).toHaveLength(1);
    expect(arrived(list, hm('23:00'))).toHaveLength(2);
  });

  it('agoLabel', () => {
    expect(agoLabel(20)).toBe('vừa xong');
    expect(agoLabel(5 * 60)).toBe('5 phút trước');
    expect(agoLabel(2.5 * 3600)).toBe('2 giờ trước');
  });
});
