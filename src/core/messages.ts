import { lunarToSolar, solarToLunar } from './holidays';
import { newYearKind } from './que';
import { hash2, pick } from './rng';
import { dowOf, isHotpot, isWorkday, routineOf } from './routine';
import { planDay, type Segment, type WeekendMode } from './schedule';
import { nightShow } from './season';
import { hm } from './time';

/**
 * Tin nhắn tới điện thoại của nhân vật trong ngày: mẹ hỏi thăm, sếp nhờ việc, bạn rủ đi chơi, shipper gọi…
 * Suy ra từ lịch của chính ngày đó nên luôn khớp với những gì sắp diễn ra (bạn rủ bia thì lát nữa đi bia thật).
 * Hàm thuần: tua lại ngày cũ sẽ thấy đúng những tin cũ. Đổi tên người gửi ở `CONTACTS`.
 */
export const CONTACTS = {
  mom: { name: 'Mẹ', avatar: '👩', color: '#ffb4a2' },
  boss: { name: 'Sếp', avatar: '🧑‍💼', color: '#a0c4ff' },
  team: { name: 'Nhóm Dev', avatar: '👥', color: '#b9fbc0' },
  friend: { name: 'Tuấn', avatar: '🧑', color: '#ffd166' },
  shipper: { name: 'Shipper', avatar: '📦', color: '#e9c46a' },
  bank: { name: 'Ngân hàng', avatar: '🏦', color: '#cdb4db' },
  landlord: { name: 'Cô chủ nhà', avatar: '🏠', color: '#f4a261' },
} as const;

export type Who = keyof typeof CONTACTS;

export interface Message {
  /** Giây trong ngày. */
  at: number;
  who: Who;
  text: string;
}

const MIN = 60;
const DAY_MS = 86_400_000;
/** Lương về ngày này hằng tháng; rơi vào ngày nghỉ thì dời sang ngày đi làm kế tiếp. */
const PAYDAY = 5;
/** Ngày cô chủ nhà nhắn tiền phòng. */
const RENT_DAY = 28;

const MOM_EVENING = ['Ăn cơm chưa con?', 'Hôm nay đi làm có mệt không con?', 'Thức khuya ít thôi, đi ngủ sớm đi con nhé', 'Con mèo dạo này có béo không? Chụp ảnh mẹ xem nào'];
const MOM_DAY_OFF = ['Ở trên đấy nhớ nấu cơm mà ăn, đừng ăn mì mãi nhé con', 'Cuối tuần có về không con?', 'Mẹ gửi ít rau với trứng gà lên, để ý điện thoại nhà xe gọi nhé'];
const BOSS_ASKS = ['Em review giúp anh cái PR chiều nay nhé', 'Tí nữa họp nhanh 15 phút về đợt release nhé em', 'Dashboard hôm qua em làm ổn đấy 👍', 'Em xem giúp anh sao staging chạy chậm thế'];
const TEAM_STANDUP = ['Standup 10h nha mọi người', '10h họp nhanh nhé, ai vướng gì thì chuẩn bị nói luôn', 'Standup hôm nay ngắn thôi, mọi người vào đúng giờ nhé'];

function isPayday(day: number, dom: number): boolean {
  if (!isWorkday(day) || dom < PAYDAY) return false;
  // Từ mùng 5 tới hôm qua chưa có ngày đi làm nào thì hôm nay là ngày lương về.
  for (let d = day - (dom - PAYDAY); d < day; d++) if (isWorkday(d)) return false;
  return true;
}

export function messagesOf(day: number, mode: WeekendMode = 'auto'): Message[] {
  const plan = planDay(day, mode);
  const routine = routineOf(day);
  const work = isWorkday(day);
  const date = new Date(day * DAY_MS);
  const month = date.getUTCMonth() + 1;
  const dom = date.getUTCDate();
  const dow = dowOf(day);
  const lunar = solarToLunar(day);
  const out: Message[] = [];

  const segAt = (at: number) => plan.find((p) => at >= p.start && at < p.end);
  /** Máy để chế độ không làm phiền lúc ngủ: tin rơi vào giấc ngủ thì bỏ. */
  const add = (at: number, who: Who, text: string) => {
    const t = Math.round(at / MIN) * MIN;
    const seg = segAt(t);
    if (seg && seg.activity !== 'sleep') out.push({ at: t, who, text });
  };
  const chance = (salt: number, p: number) => hash2(day, salt) < p;
  const jitter = (salt: number, span: number) => Math.floor(hash2(day, salt) * span) * MIN;
  const find = (test: (s: Segment) => boolean) => plan.find(test);

  const atQue = plan.some((p) => p.scene === 'que');
  const newYear = newYearKind(day);
  const show = nightShow(day);
  const nextTet = lunarToSolar(1, 1, lunar.month >= 11 ? lunar.year + 1 : lunar.year) - day;
  const tetSoon = nextTet >= 6 && nextTet <= 20;
  const cold = month >= 11 || month <= 2;
  const hot = month >= 5 && month <= 8;

  // Chúc mừng năm mới, ở đâu cũng nhận được.
  if (newYear === 'am') {
    add(hm('08:20'), 'friend', 'Chúc mừng năm mới! 🧧 Năm nay lương gấp đôi, bug giảm một nửa nhé');
    add(hm('09:40'), 'boss', 'Chúc em và gia đình năm mới an khang, vạn sự như ý!');
    add(hm('10:15'), 'team', 'Chúc cả nhà năm mới deploy đâu xanh đấy 🎉');
  } else if (newYear === 'duong') {
    add(hm('00:04'), 'friend', 'Happy New Year! 🎆');
    add(hm('09:00'), 'team', 'Chúc mừng năm mới cả nhà! Nghỉ lễ vui nhé');
  }

  if (atQue) {
    const go = find((s) => s.activity === 'roadtrip' && s.to === 'que');
    const back = find((s) => s.activity === 'roadtrip' && s.to === 'home');
    if (go) add(go.start - 30 * MIN, 'mom', 'Đi đường cẩn thận nhé con, cả nhà đợi cơm');
    if (back) add(back.end + 15 * MIN, 'mom', 'Lên tới nơi chưa con? Đồ mẹ gói nhớ cất tủ lạnh nhé');
    if (!go && !back && !newYear && chance(401, 0.5)) add(hm('16:00') + jitter(403, 40), 'friend', 'Bao giờ lên Hà Nội? Lên thì cà phê nhé');
  } else if (work) {
    const leave = find((s) => s.to === 'office');
    if (leave && chance(405, 0.4)) {
      const text = cold ? 'Trời rét đấy, mặc ấm vào rồi hẵng đi làm nhé con' : hot ? 'Nắng lắm, đi đường nhớ mặc áo chống nắng nhé con' : 'Dậy chưa con? Nhớ ăn sáng rồi hẵng đi làm nhé';
      add(leave.start - 45 * MIN - jitter(407, 20), 'mom', text);
    }
    const desk = find((s) => s.activity === 'work');
    if (desk && chance(409, 0.65)) add(desk.start + 12 * MIN, 'team', dow === 1 ? 'Đầu tuần họp planning lúc 10h nhé mọi người' : pick(TEAM_STANDUP, hash2(day, 411)));
    const lunch = find((s) => s.activity === 'lunch' || s.activity === 'bento');
    if (lunch && chance(413, 0.7)) add(lunch.start - 8 * MIN, 'team', lunch.activity === 'lunch' ? `Trưa nay ${routine.street} không? Xuống luôn kẻo hết chỗ` : 'Trưa ăn gì đây? À quên, có người mang cơm nhà 😅');
    if (isPayday(day, dom)) add(hm('10:20'), 'bank', `💰 TK ••••686 +••.•••.000đ. ND: LUONG T${month === 1 ? 12 : month - 1}`);
    if (chance(415, 0.2)) add(hm('14:10') + jitter(417, 40), 'shipper', 'Anh ơi có đơn hàng, em gửi ở lễ tân nhé 📦');
    if (chance(419, 0.45)) add(hm('15:00') + jitter(421, 50), 'boss', pick(BOSS_ASKS, hash2(day, 423)));
    if (dow === 5) add(hm('16:20'), 'team', 'Thứ Sáu rồi, không ai deploy nữa nhé 🙅');
    if (routine.overtime) add(hm('18:32'), 'boss', 'Em ở lại xử lý nốt cái này giúp anh nhé 🙏');
    if (routine.eveningOut === 'cafe') add(hm('17:30'), 'friend', 'Tối cà phê không? Quán cũ nhé ☕');
    else if (routine.eveningOut === 'dinner') add(hm('17:40'), 'team', `Tan làm đi ăn ${routine.street} không? Đói rồi`);
    if (show) add(hm('17:50'), 'friend', 'Tối nay bắn pháo hoa đấy, ra Hồ Gươm xem không? 🎆');
    if (tetSoon) add(hm('20:30') + jitter(425, 40), 'mom', 'Bao giờ được nghỉ Tết hả con? Ở nhà mẹ chuẩn bị gói bánh rồi');
    else if (chance(427, 0.5)) add(hm('20:30') + jitter(425, 40), 'mom', dow >= 4 && chance(429, 0.5) ? 'Cuối tuần này có về không con?' : pick(MOM_EVENING, hash2(day, 431)));
  } else {
    const court = find((s) => s.activity === 'badminton');
    if (court) add(court.start - 35 * MIN, 'friend', 'Dậy chưa? Bảy rưỡi ra sân nhé 🏸');
    const cafe = find((s) => s.to === 'cafe');
    if (cafe) add(cafe.start - 25 * MIN, 'friend', 'Ra quán chưa? Tôi sắp tới rồi ☕');
    const beer = find((s) => s.to === 'beer');
    if (beer) add(beer.start - 70 * MIN, 'friend', isHotpot(month) ? 'Tối nay lẩu không? Rét thế này ngồi nhà phí 🍲' : 'Tối nay bia không? 🍻');
    const lake = find((s) => s.to === 'lake');
    if (lake) add(lake.start - 50 * MIN, 'friend', show ? 'Tối nay bắn pháo hoa đấy, ra Hồ Gươm xem không? 🎆' : 'Tối lên phố đi bộ không? Ăn kem Tràng Tiền 🍦');
    if (tetSoon) add(hm('11:10') + jitter(433, 30), 'mom', 'Bao giờ được nghỉ Tết hả con? Ở nhà mẹ chuẩn bị gói bánh rồi');
    else if (chance(435, 0.6)) add(hm('11:10') + jitter(433, 30), 'mom', pick(MOM_DAY_OFF, hash2(day, 437)));
    if (chance(439, 0.25) && segAt(hm('10:30'))?.scene === 'room') add(hm('10:30'), 'shipper', 'Alo anh ơi, anh xuống nhận hàng giúp em ạ 📦');
    if (dow === 0 && isWorkday(day + 1) && chance(441, 0.5)) add(hm('21:40'), 'friend', 'Mai thứ Hai rồi 😭');
  }

  if (dom === RENT_DAY && !atQue) add(hm('19:45'), 'landlord', 'Cháu ơi, cô gửi hoá đơn tiền phòng tháng này rồi nhé');
  if (lunar.month === 8 && lunar.day === 15 && !lunar.leap) add(hm('19:10'), 'mom', 'Trung thu rồi, ăn miếng bánh nướng chưa con? 🥮');
  if (month === 12 && dom === 24) add(hm('18:10'), 'friend', 'Giáng sinh an lành nhé! 🎄');

  return out.sort((a, b) => a.at - b.at).filter((m, i, all) => i === 0 || m.at - all[i - 1].at >= 2 * MIN || m.who !== all[i - 1].who);
}

/** Những tin đã tới tính đến giây `sec` trong ngày. */
export const arrived = (list: readonly Message[], sec: number): Message[] => list.filter((m) => m.at <= sec);

/** "vừa xong", "5 phút trước", "2 giờ trước". */
export function agoLabel(seconds: number): string {
  const m = Math.floor(Math.max(0, seconds) / MIN);
  if (m < 1) return 'vừa xong';
  if (m < 60) return `${m} phút trước`;
  return `${Math.floor(m / 60)} giờ trước`;
}

