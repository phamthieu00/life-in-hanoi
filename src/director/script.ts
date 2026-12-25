import type { Mood, PropName } from '../character/Character';
import type { PoseName } from '../character/poses';
import { ME } from '../config/me';
import type { Dish, GymFocus } from '../config/routine';
import type { Scene, Spot } from '../config/schedule';
import { hash2 } from '../core/rng';
import { isHotpot, morningChores, type Chore } from '../core/routine';
import { isNewYearEve, newYearKind, tripOf } from '../core/que';
import type { Resolved } from '../core/schedule';
import { activeSeason, fireworksAt, nightShow, type Season } from '../core/season';
import type { QueMode } from '../core/stage';
import type { Ctx } from '../terminal/scripts';
import { PLACES } from '../world/roadGraph';

export interface Flags {
  asleep: boolean;
  petting: boolean;
  cooking: boolean;
  eating: boolean;
  lounging: boolean;
  tea: boolean;
  /** Món nước / mì: bày tô thay vì mâm cơm. */
  noodles: boolean;
  /** Đang xếp cơm hộp trên bếp. */
  packing: boolean;
  /** Ăn trưa ở văn phòng với đồng nghiệp. */
  bento: boolean;
  /** Có bạn ngồi cùng ở quán cà phê. */
  friend: boolean;
  /** Cả nhà ở quê đang làm gì. */
  que: QueMode;
  /** Trận cầu lông đang diễn ra (nếu không thì cả nhóm nghỉ). */
  rally: boolean;
  /** Cả bàn đang nâng cốc. */
  toast: boolean;
}

export const NO_FLAGS: Flags = {
  asleep: false,
  petting: false,
  cooking: false,
  eating: false,
  lounging: false,
  tea: false,
  noodles: false,
  packing: false,
  bento: false,
  friend: false,
  que: '',
  rally: false,
  toast: false,
};

/** Nhân vật đang làm gì, ở đâu, trong dáng nào. Suy ra hoàn toàn từ lịch và giờ. */
export interface Beat {
  scene: Scene;
  /** Tên chỗ đứng/ngồi trong cảnh (xem *_SPOTS của từng cảnh). */
  spot: string;
  pose: PoseName;
  prop: PropName;
  mood: Mood;
  /** Terminal đang dùng, nếu có. */
  term: Ctx | null;
  headphones: boolean;
  /** Dòng trạng thái hiện trên giao diện. */
  status: string;
  bubbles: string[];
  flags: Partial<Flags>;
}

const base = (scene: Scene, spot: string, pose: PoseName, status: string, extra: Partial<Beat> = {}): Beat => ({
  scene,
  spot,
  pose,
  prop: 'none',
  mood: 'normal',
  term: null,
  headphones: false,
  status,
  bubbles: [],
  flags: {},
  ...extra,
});

/** Từ giờ này trở đi mà còn ngồi làm thì gọi là tăng ca. */
const OVERTIME_FROM = 18.9 * 3600;

const SPOT_PLACE: Record<Spot, () => string> = {
  home: () => PLACES[ME.home]?.name ?? 'nhà',
  office: () => PLACES[ME.office]?.name ?? 'văn phòng',
  cafe: () => PLACES[ME.cafe]?.name ?? 'quán cà phê',
  gym: () => 'phòng gym',
  que: () => ME.que,
  court: () => 'sân cầu lông',
  lake: () => 'Hồ Gươm',
  beer: () => 'quán bia',
};

function atComputer(r: Resolved, scene: Scene, spot: string, term: Ctx, typingStatus: string, bubbles: string[], headphones: boolean): Beat {
  const slot = Math.floor(r.time.secOfDay / 25);
  const h = hash2(r.time.dayIndex * 4000 + slot, 3);
  if (h < 0.72) return base(scene, spot, 'type', typingStatus, { term, mood: 'focus', bubbles, headphones });
  if (h < 0.86) return base(scene, spot, 'think', 'Đang nghĩ xem lỗi nằm ở đâu', { term, bubbles: ['Hmm…', 'Sao lại 502 nhỉ?', 'Hôm qua vẫn chạy mà…'], headphones });
  return base(scene, spot, 'drinkSit', 'Nhấp một ngụm cà phê', { term, prop: 'cup', mood: 'happy', bubbles: ['☕'], headphones });
}

type Step = [until: number, beat: Beat];

/** Bước đang diễn ra trong một chuỗi việc nối tiếp nhau. */
const during = (steps: Step[], p: number): Beat => (steps.find(([until]) => p < until) ?? steps[steps.length - 1])[1];

const weights = (status: string, spot: string, pose: PoseName, bubbles: string[]) =>
  base('gym', spot, pose, status, { prop: pose === 'crunch' ? 'none' : 'dumbbell', mood: 'focus', headphones: pose !== 'press' && pose !== 'crunch', bubbles });
const warmUp = (status: string) => base('gym', 'treadmill', 'walk', status, { mood: 'happy', headphones: true, bubbles: ['🎧', 'Nóng người đã'] });

/** Bài tập chính của từng buổi, nằm giữa phần khởi động và phần giãn cơ. */
const GYM_MAIN: Record<GymFocus, { name: string; steps: Step[] }> = {
  push: {
    name: 'ngực và tay sau',
    steps: [
      [0.42, weights('Nằm đẩy tạ, ngày tập ngực', 'bench', 'press', ['Lên nào!', 'Thêm một cái nữa'])],
      [0.62, weights('Đẩy tạ qua đầu cho tay sau', 'dumbbell', 'overhead', ['💪', 'Khoá khuỷu, siết tay sau'])],
      [0.84, weights('Quay lại ghế, hiệp đẩy ngực cuối', 'bench', 'press', ['Hiệp cuối rồi!'])],
    ],
  },
  pull: {
    name: 'lưng và tay trước',
    steps: [
      [0.42, weights('Gập người kéo tạ, ngày tập lưng', 'squat', 'row', ['Kéo bằng lưng, đừng kéo bằng tay'])],
      [0.64, weights('Cuốn tạ tay trước gương', 'dumbbell', 'curl', ['Thêm một hiệp nữa', '💪'])],
      [0.84, weights('Kéo tạ hiệp cuối', 'squat', 'row', ['Lưng mỏi nhừ', 'Hiệp cuối rồi!'])],
    ],
  },
  legs: {
    name: 'chân',
    steps: [
      [0.46, weights('Squat với tạ, ngày tập chân', 'squat', 'squat', ['8… 9… 10!', 'Chân run rồi'])],
      [0.54, base('gym', 'cooler', 'drinkStand', 'Nghỉ giữa hiệp', { prop: 'glass', bubbles: ['Phù…', 'Mai đi cầu thang kiểu gì đây'] })],
      [0.84, weights('Squat hiệp nặng nhất', 'squat', 'squat', ['Xuống sâu nữa nào', '🥵'])],
    ],
  },
  shoulders: {
    name: 'vai',
    steps: [
      [0.42, weights('Đẩy tạ qua đầu, ngày tập vai', 'dumbbell', 'overhead', ['Lên!', 'Vai nóng ran rồi'])],
      [0.6, weights('Cuốn tạ xen kẽ cho đỡ mỏi vai', 'dumbbell', 'curl', ['💪'])],
      [0.74, weights('Đẩy vai hiệp cuối', 'dumbbell', 'overhead', ['Hiệp cuối rồi!'])],
      [0.84, weights('Gập bụng trên thảm', 'matLie', 'crunch', ['18… 19… 20!'])],
    ],
  },
  cardio: {
    name: 'cardio và bụng',
    steps: [
      [0.5, base('gym', 'treadmill', 'run', 'Chạy bộ trên máy, ngày cardio', { mood: 'focus', headphones: true, bubbles: ['🏃', 'Thêm một cây số nữa', '🎧'] })],
      [0.68, weights('Gập bụng trên thảm', 'matLie', 'crunch', ['18… 19… 20!', 'Bụng ơi cố lên'])],
      [0.84, base('gym', 'treadmill', 'run', 'Chạy thêm một đoạn nữa', { mood: 'focus', headphones: true, bubbles: ['Sắp cuối tuần rồi', '🏃'] })],
    ],
  },
};

function gymBeat(r: Resolved): Beat {
  const { name, steps } = GYM_MAIN[r.routine.gym];
  return during(
    [
      [0.16, warmUp(`Khởi động trên máy chạy, hôm nay tập ${name}`)],
      ...steps,
      [0.92, base('gym', 'cooler', 'drinkStand', 'Nghỉ uống nước', { prop: 'glass', mood: 'happy', bubbles: ['💧', 'Phù…'] })],
      [1, base('gym', 'mat', 'stretch', 'Giãn cơ trước khi về', { mood: 'happy', bubbles: ['Xong! Về tắm rồi đi làm'] })],
    ],
    r.progress,
  );
}

const readBook = (spot: 'floorTable' | 'bedLounge', status: string, bubbles: string[]) => base('room', spot, 'read', status, { prop: 'book', mood: 'happy', bubbles });

function choreBeat(chore: Chore, r: Resolved): Beat {
  switch (chore) {
    case 'coffee':
      return base('room', 'kitchen', 'drinkStand', 'Pha cốc cà phê sáng', { prop: 'cup', mood: 'happy', bubbles: ['☕ Chưa cà phê chưa nói chuyện', 'Thơm quá'] });
    case 'water':
      return base('room', 'plant', 'water', 'Tưới cây', { prop: 'can', bubbles: ['🌱 Lớn nhanh nhé'] });
    case 'cat':
      return base('room', 'cat', 'pet', 'Chơi với mèo', { mood: 'happy', flags: { petting: true }, bubbles: r.weekend ? ['🐱 Meo', 'Hôm nay ở nhà với mày'] : ['🐱 Meo', 'Ở nhà ngoan nha'] });
    case 'read':
      return readBook('floorTable', 'Đọc vài trang sách buổi sáng', ['📖', 'Đọc nốt chương này']);
    case 'news':
      return r.weekend
        ? base('room', 'desk', 'phone', 'Lướt tin tức, ngày nghỉ không vội', { prop: 'phone', bubbles: ['Hôm nay làm gì nhỉ?', '📱'] })
        : base('room', 'desk', 'phone', 'Lướt tin tức trước khi đi làm', { prop: 'phone', bubbles: ['Hôm nay có họp không nhỉ?', '📱'] });
    case 'pack':
      return base('room', 'stove', 'cook', `Xếp cơm hộp mang đi làm: ${r.routine.bento}`, { prop: 'chopsticks', flags: { packing: true }, bubbles: ['🍱', 'Trưa nay khỏi nghĩ ăn gì'] });
  }
}

function morningBeat(r: Resolved): Beat {
  const p = r.progress;
  // Trước buổi tập: chỉ kịp dậy, đánh răng, uống nước rồi đi.
  if (r.next.to === 'gym') {
    if (p < 0.25) return base('room', 'bedside', 'stretch', 'Dậy sớm đi tập, vươn vai một cái', { mood: 'happy', bubbles: ['Oáp…', 'Đã hẹn với bản thân rồi'] });
    if (p < 0.6) return base('room', 'sink', 'brush', 'Đánh răng rửa mặt', { prop: 'brush', bubbles: ['🪥'] });
    return base('room', 'kitchen', 'drinkStand', 'Uống cốc nước, thay đồ tập', { prop: 'glass', bubbles: ['💪 Đi thôi'] });
  }
  const prev = r.plan[r.index - 1];
  const afterGym = prev?.from === 'gym' || prev?.from === 'court';
  const wash = afterGym
    ? base('room', 'sink', 'brush', 'Rửa mặt cho tỉnh sau buổi tập', { prop: 'brush', mood: 'happy', bubbles: ['Tập xong khoẻ cả người'] })
    : base('room', 'sink', 'brush', 'Đánh răng rửa mặt', { prop: 'brush', bubbles: ['🪥'] });
  // Về rửa mặt rồi nấu cơm ngay.
  if (r.next.activity === 'cook' && afterGym) return wash;

  const steps: Step[] = [];
  let from = 0;
  if (prev?.activity === 'sleep') {
    steps.push([0.08, base('room', 'bedside', 'stretch', 'Vừa ngủ dậy, vươn vai một cái', { mood: 'happy', bubbles: ['Oáp…', 'Thêm 5 phút nữa được không?'] })]);
    steps.push([(from = 0.24), wash]);
  } else if (afterGym) steps.push([(from = 0.14), wash]);
  const chores = morningChores(r.time.dayIndex, !r.weekend && !r.routine.lunchOut);
  chores.forEach((chore, i) => steps.push([from + ((1 - from) * (i + 1)) / chores.length, choreBeat(chore, r)]));
  return during(steps, p);
}

/** Bữa đang nấu ở nhà: buổi sáng, buổi trưa ngày nghỉ hoặc buổi tối. */
function cookBeat(r: Resolved): Beat {
  const hour = r.time.secOfDay / 3600;
  const dish: Dish = r.seg.start < 16 * 3600 ? r.routine.dayMeal : r.routine.dinner;
  if (r.progress < 0.6) {
    const early = !r.weekend && hour < 11;
    return base('room', 'stove', 'cook', early ? `${dish.cook}, nấu luôn phần cơm trưa` : dish.cook, { prop: 'ladle', flags: { cooking: true }, bubbles: ['🍳', dish.bubble] });
  }
  return base('room', 'floorTable', 'eat', dish.bowl || dish.name.startsWith('cơm') ? `Ăn ${dish.name}` : `Ăn cơm với ${dish.name}`, {
    prop: 'chopsticks',
    mood: 'yum',
    flags: { cooking: true, eating: true, noodles: dish.bowl ?? false },
    bubbles: [dish.bowl ? '🍜' : '🍚', 'Tự nấu vẫn là nhất'],
  });
}

const teaPose = (r: Resolved): PoseName => (Math.floor(r.time.secOfDay / 40) % 2 ? 'drinkSit' : 'talk');

/** Câu thoại theo mùa: vài câu chung và vài câu riêng cho từng hoạt động. */
const SEASON_BUBBLES: Record<Season, { any: string[]; by: Partial<Record<Resolved['seg']['activity'], string[]>> }> = {
  noel: {
    any: ['🎄 Giáng sinh an lành', '🎅 Ho ho ho', '🎁 Năm nay có quà không ta?'],
    by: {
      morning: ['🎄 Sáng Noel se lạnh ghê'],
      ride: ['🎄 Phố lên đèn đẹp ghê', 'Lạnh thế này phải mặc thêm áo'],
      work: ['Đừng ai deploy đêm Noel nhé', '🎁 Sếp ơi quà Noel đâu?'],
      lunch: ['Tối Noel đi đâu chơi đây?'],
      cafe: ['☕ Thêm ly cacao nóng mùa Noel'],
      cook: ['🎄 Bữa cơm Noel tự nấu'],
      homecode: ['🎄 Treo thêm dây đèn cho cái rack'],
      movie: ['🎬 Noel phải xem Ở nhà một mình'],
      relax: ['🎄 Ngắm cây thông cũng thấy vui'],
    },
  },
  tet: {
    any: ['🧧 Chúc mừng năm mới', '🌸 Tết đến rồi', 'Năm mới vạn sự như ý'],
    by: {
      morning: ['🌸 Sáng mùng mấy rồi nhỉ?'],
      ride: ['Đường Tết vắng ghê', '🚩 Cờ đỏ rợp phố'],
      work: ['Ai deploy ngày Tết vậy trời', '🧧 Lì xì đầu năm chưa nhỉ?'],
      lunch: ['Bánh chưng mãi cũng ngán, ăn phở thôi'],
      cafe: ['☕ Cà phê đầu năm lấy may'],
      cook: ['Rán bánh chưng thôi nào'],
      homecode: ['Khai bút đầu năm: git commit'],
      movie: ['🎬 Tết phải xem Táo quân'],
      relax: ['🌸 Ngắm cành đào cho thư thả'],
      roadtrip: ['🚩 Cờ đỏ dọc đường đẹp ghê'],
      quetea: ['🌸 Sân nhà có cành đào vẫn hơn'],
    },
  },
  trungthu: {
    any: ['🏮 Trung Thu vui vẻ', '🥮 Bánh nướng hay bánh dẻo?', '🌕 Trăng sáng ghê'],
    by: {
      morning: ['🥮 Sáng ra làm miếng bánh nướng'],
      ride: ['🏮 Phố treo đầy đèn ông sao', 'Hàng Mã tối nay chắc tắc cứng'],
      work: ['🥮 Công ty phát bánh Trung Thu rồi', 'Ai đổi nhân thập cẩm lấy đậu xanh không?'],
      lunch: ['Tráng miệng bằng bánh dẻo nhé'],
      cafe: ['☕ Bánh nướng hợp với cà phê phết'],
      homecode: ['🌕 Ngắm trăng qua cửa sổ terminal'],
      relax: ['🏮 Tự làm đèn ông sao khó phết'],
      lakewalk: ['🏮 Bọn trẻ rước đèn vui quá', '🥁 Nghe thấy tiếng múa lân kìa'],
      beer: ['🥮 Bia với bánh nướng, cũng lạ'],
    },
  },
  cohoa: {
    any: ['🚩 Phố treo cờ đẹp ghê', '🎉 Nghỉ lễ rồi!'],
    by: {
      morning: ['🚩 Sáng ngày lễ yên bình ghê'],
      ride: ['🚩 Cờ đỏ rợp phố'],
      work: ['Trước lễ đừng ai deploy nhé'],
      lunch: ['Lễ mà quán vẫn đông'],
      cafe: ['☕ Ngồi ngắm phố treo cờ'],
      homecode: ['Nghỉ lễ thì code cho vui thôi'],
      relax: ['🎉 Ngày lễ nằm nhà cũng thích'],
      lakewalk: ['🎆 Tối nay có bắn pháo hoa không nhỉ?', '🚩 Bờ hồ hôm nay đẹp quá'],
      beer: ['🍻 Mừng ngày lễ nào!'],
    },
  },
};

/** Trộn một hai câu theo mùa vào các câu sẵn có của hoạt động (không sửa vào `beat`). */
function withSeason(r: Resolved, beat: Beat): Beat {
  const season = activeSeason(r.time.ms);
  if (!season || beat.bubbles.length === 0 || beat.flags.asleep) return beat;
  // Bong bóng chỉ có biểu tượng (ví dụ lúc đánh răng) thì giữ nguyên cho gọn.
  if (beat.bubbles.every((b) => b.length <= 3)) return beat;
  const set = SEASON_BUBBLES[season];
  const day = r.time.dayIndex;
  const general = set.any[Math.floor(hash2(day, 41) * set.any.length)];
  const own = set.by[r.seg.activity];
  const extra = own ? [general, own[Math.floor(hash2(day, 43) * own.length)]] : [general];
  // Tạo bản mới: có những beat là hằng số dùng chung (bài tập gym), sửa trực tiếp sẽ cộng dồn mỗi khung hình.
  return { ...beat, bubbles: [...beat.bubbles, ...extra] };
}

// ───────────────────────────── Về quê ─────────────────────────────

const atQue = (spot: string, pose: PoseName, que: QueMode, status: string, extra: Partial<Beat> = {}): Beat => base('que', spot, pose, status, { mood: 'happy', ...extra, flags: { ...extra.flags, que } });

/** Đêm nay là giao thừa Tết Nguyên đán (cơm tất niên, vớt bánh). */
const isTetEve = (day: number) => newYearKind(day + 1) === 'am';

function wrapBeat(r: Resolved): Beat {
  const day = r.time.dayIndex;
  const boil = (status: string, bubbles: string[]): Beat => {
    const pose: PoseName = Math.floor(r.time.secOfDay / 90) % 3 === 0 ? 'drinkSit' : 'talk';
    return atQue('fire', pose, 'boil', status, { prop: pose === 'drinkSit' ? 'cup' : 'none', bubbles });
  };
  if (isTetEve(day)) return boil('Vớt bánh chưng, treo lên cho ráo nước', ['Bánh năm nay vuông phết', '🌿 Thơm mùi lá dong']);
  if (r.seg.start > 17 * 3600) return boil('Ngồi canh nồi bánh chưng', ['🔥 Thêm củi nào', 'Canh tới khuya đây', 'Khoai nướng chín chưa nhỉ?', 'Ấm thật']);
  if (r.seg.start > 13 * 3600 && r.progress > 0.72) return boil('Xếp bánh vào nồi, nhóm lửa luộc', ['🔥 Lửa đều là được', 'Luộc mười tiếng cơ à']);
  return atQue('mat', 'wrap', 'wrap', 'Gói bánh chưng với cả nhà', { mood: 'focus', bubbles: ['🌿 Gói cho vuông nào', 'Lạt buộc chặt tay chút', 'Cái này méo mất rồi', 'Thêm miếng thịt nữa nhé?'] });
}

function queMealBeat(r: Resolved): Beat {
  const evening = r.seg.start > 15 * 3600;
  const tatNien = evening && isTetEve(r.time.dayIndex);
  const status = tatNien ? 'Ăn cơm tất niên' : 'Ăn cơm cùng gia đình';
  if (r.progress < 0.62) return atQue('mat', 'eat', 'feast', status, { prop: 'chopsticks', mood: 'yum', bubbles: tatNien ? ['Năm nay đủ cả nhà rồi', '🥢 Nem rán bà làm là nhất'] : ['🍚 Cơm nhà là nhất', 'Con no rồi ạ', 'Gà nhà nuôi ngọt thịt ghê'] });
  return atQue('mat', 'talk', 'feast', `${status}, ngồi nói chuyện`, { bubbles: ['Công việc con vẫn ổn ạ', '😂', 'Bao giờ có người yêu à? Dạ…'] });
}

function chucTetBeat(r: Resolved): Beat {
  const morning = r.seg.start < 12 * 3600;
  if (morning && r.progress < 0.2) return atQue('altar', 'offer', 'greet', 'Thắp hương cho ông bà tổ tiên', { mood: 'normal', bubbles: ['🙏'] });
  if (morning && r.progress < 0.5) return atQue('greet', 'offer', 'greet', 'Chúc Tết và lì xì cả nhà', { prop: 'lixi', bubbles: ['🧧 Hay ăn chóng lớn nhé', 'Chúc ông bà mạnh khoẻ ạ'] });
  const pose: PoseName = Math.floor(r.time.secOfDay / 70) % 2 ? 'drinkSit' : 'talk';
  return atQue('tea', pose, 'greet', 'Tiếp họ hàng sang chúc Tết', { prop: pose === 'drinkSit' ? 'cup' : 'none', bubbles: ['Chúc mừng năm mới cả nhà', '🍬 Ăn miếng mứt đi', 'Năm nay lại thêm tuổi mới'] });
}

function queTeaBeat(r: Resolved): Beat {
  const hour = r.time.secOfDay / 3600;
  const slot = Math.floor(r.time.secOfDay / 900);
  const h = hash2(r.time.dayIndex * 89 + slot, 19);
  const festive = newYearKind(r.time.dayIndex) !== null;
  if (h < 0.16) return atQue('dog', 'pet', 'tea', 'Chơi với con Vàng', { flags: { petting: true }, bubbles: ['🐶 Gâu', 'Nhớ tao không?'] });
  if (h < 0.3 && hour > 6 && hour < 18) return atQue('gate', 'stand', 'tea', 'Đứng ngắm đồng và núi đá vôi', { bubbles: ['⛰️ Núi vẫn thế', 'Không khí khác hẳn trên phố', '🌾 Mùi lúa'] });
  // Ở quê mấy ngày thì thể nào cũng có lúc mở máy.
  if (h > 0.9 && !festive && hour > 8) return atComputer(r, 'que', 'tea', 'home', 'Mở laptop ngó hệ thống một chút', ['Ngó tí thôi', 'Wifi nhà hàng xóm khoẻ ghê', 'Vẫn chạy, đóng máy'], false);
  const pose: PoseName = Math.floor(r.time.secOfDay / 60) % 3 === 0 ? 'talk' : 'drinkSit';
  const status = hour < 9 ? 'Uống trà sáng ngoài sân' : hour > 18.5 ? 'Uống trà buổi tối, nghe chuyện làng' : 'Ngồi sân uống trà';
  return atQue('tea', pose, 'tea', status, { prop: pose === 'drinkSit' ? 'cup' : 'none', bubbles: hour > 18.5 ? ['🍵', '✨ Ở quê nhiều sao thật', 'Tiếng dế nghe rõ ghê'] : ['🍵 Trà mạn đặc ghê', 'Không phải nghĩ gì cả', 'Yên bình thật'] });
}

function newYearBeat(r: Resolved): Beat {
  const after = newYearKind(r.time.dayIndex) !== null && r.time.secOfDay < 3600;
  if (after) return atQue('watch', 'watch', 'watch', 'Đứng sân xem pháo hoa cùng cả nhà', { bubbles: ['🎆 Chúc mừng năm mới!', 'Đẹp quá!', '✨'] });
  if (r.remaining < 12 * 60) return atQue('watch', 'watch', 'watch', 'Ra sân chờ giao thừa', { bubbles: ['Sắp sang năm mới rồi', 'Đếm ngược thôi nào'] });
  const pose: PoseName = Math.floor(r.time.secOfDay / 60) % 2 ? 'talk' : 'drinkSit';
  return atQue('tea', pose, 'tea', isTetEve(r.time.dayIndex) ? 'Cúng giao thừa xong, ngồi chờ sang năm mới' : 'Ngồi chờ sang năm mới', { prop: pose === 'drinkSit' ? 'cup' : 'none', bubbles: ['Một năm nhanh thật', '🍵', 'Năm nay làm được bao nhiêu việc'] });
}

function roadBeat(r: Resolved): Beat {
  const trip = tripOf(r.time.dayIndex);
  const tet = trip?.kind === 'am';
  return r.seg.to === 'que'
    ? base('road', '', 'ride', `Về quê: ${SPOT_PLACE.home()} → ${ME.que}`, { mood: 'happy', bubbles: tet ? ['🌸 Cành đào không gãy là được', 'Về nhà ăn Tết thôi!', '🛵 Bíp bíp'] : ['Về nhà thôi!', '🛵 Bíp bíp', 'Sắp thấy núi rồi'] })
    : base('road', '', 'ride', `Lên lại Hà Nội: ${ME.que} → ${SPOT_PLACE.home()}`, { bubbles: tet ? ['Mẹ gói cho cả bao tải đồ', 'Hết Tết thật rồi à', '🛵 Bíp bíp'] : ['Mai lại đi làm rồi', '🛵 Bíp bíp', 'Mẹ gói cho nhiều đồ quá'] });
}

// ───────────────────────────── Cuối tuần ─────────────────────────────

function badmintonBeat(r: Resolved): Beat {
  const play = (status: string, bubbles: string[]) => base('court', 'play', 'racket', status, { prop: 'racket', mood: 'happy', flags: { rally: true }, bubbles });
  const rest = (status: string, bubbles: string[]) => base('court', 'bench', 'drinkSit', status, { prop: 'glass', mood: 'happy', bubbles });
  return during(
    [
      [0.08, base('court', 'warm', 'stretch', 'Khởi động trước khi vào sân', { mood: 'happy', bubbles: ['Xoay cổ tay kỹ vào', 'Hôm nay phải gỡ!'] })],
      [0.36, play('Đánh đôi, séc một', ['🏸 Của tôi!', 'Đẹp!', 'Lùi, lùi, lùi!'])],
      [0.44, rest('Nghỉ giữa séc, uống nước', ['Phù…', 'Thua sát nút thôi'])],
      [0.68, play('Đánh đôi, séc hai', ['Cầu cao này!', '🏸 Đập!', 'Ngoài sân rồi'])],
      [0.76, rest('Nghỉ giữa séc, bàn chiến thuật', ['Đánh vào trái tay ấy', '💧'])],
      [0.94, play('Séc quyết định', ['20 đều!', 'Điểm này quan trọng', '🏸 Lên lưới!'])],
      [1, rest('Đánh xong, ngồi thở đã', ['Tuần sau phục thù', 'Mai đau tay cho xem'])],
    ],
    r.progress,
  );
}

function lakeBeat(r: Resolved): Beat {
  const { ms, dayIndex, secOfDay } = r.time;
  const rail = (status: string, pose: PoseName, bubbles: string[]) => base('lake', 'rail', pose, status, { mood: 'happy', bubbles });
  const now = fireworksAt(ms);
  if (now) return rail('Xem pháo hoa bên Hồ Gươm', 'watch', [`🎆 ${now.greeting}`, 'Đẹp quá!', '✨']);
  const show = nightShow(dayIndex);
  if (show && secOfDay > show.start - 15 * 60 && secOfDay < show.start) return rail('Tìm chỗ đẹp chờ bắn pháo hoa', 'stand', ['Đông thật đấy', 'Sắp bắn rồi!']);
  if (show && secOfDay >= show.start) return base('lake', 'stroll', 'walk', 'Theo dòng người ra về', { mood: 'happy', bubbles: ['Năm nay bắn đẹp thật', 'Đông kín cả phố'] });
  const h = hash2(dayIndex * 101 + Math.floor(secOfDay / 480), 29);
  if (h < 0.42) return base('lake', 'stroll', 'walk', 'Đi dạo quanh Hồ Gươm', { mood: 'happy', bubbles: ['Phố đi bộ đông vui ghê', 'Gió hồ mát thật', '🎈'] });
  if (h < 0.64) return base('lake', 'bench', 'drinkSit', 'Ngồi ghế đá ăn kem', { prop: 'icecream', mood: 'yum', bubbles: ['🍦 Kem cốm là nhất', 'Mùa nào cũng ăn kem được'] });
  if (h < 0.84) return base('lake', 'music', 'stand', 'Đứng nghe nhạc đường phố', { mood: 'happy', bubbles: ['🎵', 'Hát hay phết', 'Bài này quen quá'] });
  return rail('Đứng ngắm Tháp Rùa', 'stand', ['Tháp Rùa lên đèn đẹp thật', 'Cụ rùa đâu rồi nhỉ? 🐢']);
}

function beerBeat(r: Resolved): Beat {
  const hot = isHotpot(r.time.month);
  const what = hot ? 'Ăn lẩu với bạn' : 'Uống bia hơi với bạn';
  if (r.time.secOfDay % 26 < 4 && r.progress < 0.95) return base('beer', 'stool', 'toast', `${what}, cụng ly`, { prop: 'beer', mood: 'happy', flags: { toast: true }, bubbles: ['🍻 Dzô!'] });
  const slot = Math.floor(r.time.secOfDay / 26) % 4;
  if (slot === 0) return base('beer', 'stool', 'drinkSit', what, { prop: 'beer', mood: 'happy', bubbles: ['🍺', 'Mát!'] });
  if (slot === 2) return base('beer', 'stool', 'eat', what, { prop: 'chopsticks', mood: 'yum', bubbles: hot ? ['🍲 Nhúng thêm rau đi', 'Nồi sôi rồi kìa'] : ['🥜 Thêm đĩa lạc nữa', 'Nem chua rán nóng quá'] });
  return base('beer', 'stool', 'talk', what, { mood: 'happy', bubbles: ['Dạo này thế nào?', '😂', 'Hồi sinh viên vui thật', 'Tí nữa đi bộ về thôi'] });
}

export function beatFor(r: Resolved): Beat {
  return withSeason(r, baseBeat(r));
}

function baseBeat(r: Resolved): Beat {
  const p = r.progress;
  switch (r.seg.activity) {
    case 'sleep':
      if (r.seg.scene === 'que') return atQue('bed', 'sleep', 'sleep', 'Ngủ ở nhà ông bà', { mood: 'sleep', flags: { asleep: true }, bubbles: ['💤'] });
      return base('room', 'bed', 'sleep', 'Đang ngủ say', {
        mood: 'sleep',
        flags: { asleep: true },
        bubbles: ['💤'],
      });

    case 'roadtrip':
      return roadBeat(r);

    case 'banhchung':
      return wrapBeat(r);

    case 'quemeal':
      return queMealBeat(r);

    case 'chuctet':
      return chucTetBeat(r);

    case 'quetea':
      return queTeaBeat(r);

    case 'giaothua':
      return newYearBeat(r);

    case 'badminton':
      return badmintonBeat(r);

    case 'lakewalk':
      return lakeBeat(r);

    case 'beer':
      return beerBeat(r);

    case 'morning':
      return morningBeat(r);

    case 'gym':
      return gymBeat(r);

    case 'walk':
      if (r.seg.to === 'beer') return base('city', '', 'walk', 'Đi bộ ra quán bia gặp bạn', { mood: 'happy', bubbles: ['Có bia thì để xe ở nhà', '🍻 Chúng nó tới chưa nhỉ?'] });
      if (r.seg.from === 'beer') return base('city', '', 'walk', 'Uống xong, đi bộ về phòng', { mood: 'happy', bubbles: ['Đi bộ cho tỉnh', 'Vui thật, tuần sau lại đi'] });
      return r.seg.to === 'gym'
        ? base('city', '', 'walk', 'Đi bộ ra phòng gym', { mood: 'happy', bubbles: ['Không khí sáng sớm thích thật', '💪 Đi tập thôi'] })
        : base('city', '', 'walk', 'Tập xong, đi bộ về phòng', { mood: 'happy', bubbles: ['Đói quá', 'Về tắm cái đã'] });

    case 'ride': {
      const from = r.seg.from ?? 'home';
      const to = r.seg.to ?? 'office';
      const label = to === 'office' ? 'Đi làm' : to === 'cafe' ? 'Đi cà phê' : to === 'court' ? 'Đi đánh cầu lông' : to === 'lake' ? 'Đi phố đi bộ' : 'Về phòng';
      const bubbles =
        to === 'office'
          ? ['Hy vọng không tắc đường', 'Hôm nay deploy gì nhỉ?', '🛵 Bíp bíp']
          : to === 'cafe'
            ? r.weekend
              ? ['Được nghỉ rồi!', '☕ Nâu đá thẳng tiến']
              : ['Tối nay đi gặp bạn chút', '🛵 Bíp bíp']
            : to === 'court'
              ? ['🏸 Hôm nay phải thắng', 'Sáng Chủ nhật đường vắng thật']
              : to === 'lake'
                ? [nightShow(r.time.dayIndex) ? '🎆 Đi xem pháo hoa thôi' : '🍦 Làm que kem đã', 'Gửi xe chỗ nào nhỉ?']
                : from === 'court'
                  ? ['Mồ hôi như tắm', 'Về tắm cái đã']
                  : from === 'cafe' || from === 'lake'
              ? ['Về thôi!', 'Phố về đêm mát ghê']
              : ['Về thôi!', r.routine.eveningOut === 'dinner' ? 'No quá rồi' : 'Tối nay ăn gì nhỉ?', 'Mong là không ai gọi on-call'];
      return base('city', '', 'ride', `${label}: ${SPOT_PLACE[from]()} → ${SPOT_PLACE[to]()}`, { bubbles });
    }

    case 'work':
      if (r.routine.overtime && r.time.secOfDay > OVERTIME_FROM) {
        return atComputer(r, 'office', 'desk', 'office', 'Tăng ca, làm nốt cho xong', ['Nốt cái này rồi về', 'Tối nay về muộn rồi', 'Đói quá…'], false);
      }
      return atComputer(r, 'office', 'desk', 'office', 'Đang gõ lệnh trong terminal', ['kubectl get pods…', 'Ai đổi config prod vậy?', 'Chạy trên máy mình bình thường mà', 'Sắp xong rồi… chắc thế'], false);

    case 'lunch':
      if (p < 0.55) return base('lunch', 'stool', 'eat', `Hôm nay đổi gió, ăn ${r.routine.street} vỉa hè`, { prop: 'chopsticks', mood: 'yum', bubbles: ['🍜 Ngon!', 'Lâu lâu mới ăn ngoài'] });
      return base('lunch', 'stool', teaPose(r), 'Uống trà đá, chém gió với đồng nghiệp', {
        prop: 'glass',
        mood: 'happy',
        flags: { tea: true },
        bubbles: ['Trà đá 5 nghìn, vô giá', 'Chiều nay đừng ai deploy nhé', '😂'],
      });

    case 'bento':
      if (p < 0.45) {
        return base('office', 'bento', 'eat', `Ăn cơm hộp mang từ nhà: ${r.routine.bento}`, {
          prop: 'chopsticks',
          mood: 'yum',
          flags: { bento: true },
          bubbles: ['🍱 Cơm nhà là nhất', 'Đổi miếng không?', 'Hôm nay tự nấu đấy'],
        });
      }
      if (p < 0.8) {
        return base('office', 'bento', teaPose(r), 'Uống trà, chém gió với đồng nghiệp', {
          prop: 'cup',
          mood: 'happy',
          flags: { bento: true, tea: true },
          bubbles: ['Chiều nay đừng ai deploy nhé', '😂', '🍵'],
        });
      }
      return base('office', 'desk', 'phone', 'Lướt điện thoại nốt giờ nghỉ trưa', { prop: 'phone', bubbles: ['📱', 'Còn mấy phút nữa thôi'] });

    case 'dinnerout':
      if (p < 0.6) return base('lunch', 'stool', 'eat', `Tan làm đi ăn ${r.routine.street} với đồng nghiệp`, { prop: 'chopsticks', mood: 'yum', bubbles: ['🍜 Ngon!', 'Tối nay khỏi nấu'] });
      return base('lunch', 'stool', teaPose(r), 'Ngồi trà đá buổi tối', {
        prop: 'glass',
        mood: 'happy',
        flags: { tea: true },
        bubbles: ['Phố đêm dễ chịu ghê', '😂', 'Thôi về sớm mai còn đi tập'],
      });

    case 'cook':
      return cookBeat(r);

    case 'homecode':
      return atComputer(r, 'room', 'desk', 'home', 'Vọc homelab và code dự án riêng', ['Thêm một node Pi nữa nhỉ?', 'go test ./...', 'Chỉ sửa một dòng thôi rồi ngủ'], true);

    case 'read': {
      const last = r.next.activity === 'sleep';
      if (last) return readBook('bedLounge', 'Nằm giường đọc sách trước khi ngủ', ['📖', 'Hết chương này thì ngủ']);
      // Đổi chỗ sau mỗi 40 phút cho đỡ mỏi.
      const spot = hash2(r.time.dayIndex * 41 + Math.floor(r.time.secOfDay / 2400), 13) < 0.5 ? 'floorTable' : 'bedLounge';
      return readBook(spot, spot === 'floorTable' ? 'Ngồi bên bàn trà đọc sách' : 'Tựa giường đọc sách', ['📖', 'Đoạn này hay ghê', 'Yên tĩnh thật']);
    }

    case 'movie':
      if (isNewYearEve(r.time.dayIndex)) return base('room', 'bedLounge', 'lounge', 'Xem phim chờ giao thừa', { mood: 'happy', flags: { lounging: true }, bubbles: ['🎬', 'Sắp sang năm mới rồi', 'Hết tập này là vừa'] });
      if (newYearKind(r.time.dayIndex) && r.time.secOfDay < 3600) return base('room', 'window', 'watch', 'Đứng cửa sổ xem pháo hoa', { mood: 'happy', bubbles: ['🎆 Chúc mừng năm mới!', 'Sáng mai về quê thôi', '✨'] });
      return base('room', 'bedLounge', 'lounge', 'Nằm giường xem phim', { mood: 'happy', flags: { lounging: true }, bubbles: ['🎬', 'Một tập nữa thôi'] });

    case 'cafe':
      if (!r.weekend) {
        const talking = Math.floor(r.time.secOfDay / 45) % 3 !== 0;
        return base('cafe', 'seat', talking ? 'talk' : 'drinkSit', 'Ngồi cà phê tối với bạn', {
          prop: talking ? 'none' : 'cup',
          mood: 'happy',
          flags: { friend: true },
          bubbles: ['Lâu lắm mới gặp', '😂', 'Dạo này thế nào rồi?', '☕'],
        });
      }
      return atComputer(r, 'cafe', 'seat', 'cafe', 'Ngồi cà phê viết blog, code linh tinh', ['☕ Nâu đá', 'Quán này wifi mạnh ghê', 'Viết nốt bài blog'], false);

    case 'relax': {
      const slot = Math.floor(r.time.secOfDay / 720);
      const h = hash2(r.time.dayIndex * 97 + slot, 9);
      if (h < 0.16) return readBook('bedLounge', 'Nằm đọc sách ngày nghỉ', ['📖', 'Không phải vội gì cả']);
      if (h < 0.34) return base('room', 'bedLounge', 'lounge', 'Nằm xem video', { mood: 'happy', flags: { lounging: true }, bubbles: ['😌', 'Ngày nghỉ là phải thế'] });
      if (h < 0.5) return base('room', 'cat', 'pet', 'Chơi với mèo', { mood: 'happy', flags: { petting: true }, bubbles: ['🐱 Meo'] });
      if (h < 0.6) return base('room', 'plant', 'water', 'Tưới cây', { prop: 'can', bubbles: ['🌱'] });
      if (h < 0.72) return base('room', 'kitchen', 'drinkStand', 'Uống cà phê, ngắm trời', { prop: 'cup', mood: 'happy', bubbles: ['☕'] });
      return atComputer(r, 'room', 'desk', 'home', 'Vọc homelab cho vui', ['Nâng cấp k3s thôi', 'Cluster ở nhà còn ổn hơn ở công ty'], true);
    }
  }
}
