/**
 * Khung lịch theo giờ Hà Nội (UTC+7). Mỗi dòng: [bắt đầu, kết thúc, hoạt động, (từ, đến)].
 * Các dòng của một ngày phải nối tiếp nhau và phủ kín 00:00 – 24:00.
 * Mỗi ngày thật được suy ra từ khung này trong src/core/schedule.ts: giờ xê dịch vài phút,
 * bữa trưa và buổi tối thay đổi theo src/config/routine.ts.
 */
export type Activity =
  | 'sleep'
  | 'morning'
  | 'gym'
  | 'ride'
  | 'walk'
  | 'work'
  | 'lunch'
  | 'bento'
  | 'dinnerout'
  | 'cook'
  | 'homecode'
  | 'read'
  | 'movie'
  | 'cafe'
  | 'relax'
  | 'roadtrip'
  | 'banhchung'
  | 'quemeal'
  | 'chuctet'
  | 'quetea'
  | 'giaothua'
  | 'badminton'
  | 'lakewalk'
  | 'beer';

export type Spot = 'home' | 'office' | 'cafe' | 'gym' | 'que' | 'court' | 'lake' | 'beer';
export type Row = [start: string, end: string, activity: Activity, from?: Spot, to?: Spot];

/** Thứ Hai – thứ Sáu. Đi bộ ra phòng gym, tập 06:45 – 07:30, giờ làm 09:30 – 18:45, mỗi chiều đi xe 20 phút. */
export const WEEKDAY: Row[] = [
  ['00:00', '06:30', 'sleep'],
  ['06:30', '06:40', 'morning'],
  ['06:40', '06:45', 'walk', 'home', 'gym'],
  ['06:45', '07:30', 'gym'],
  ['07:30', '07:35', 'walk', 'gym', 'home'],
  ['07:35', '09:10', 'morning'],
  ['09:10', '09:30', 'ride', 'home', 'office'],
  ['09:30', '12:00', 'work'],
  ['12:00', '13:30', 'lunch'],
  ['13:30', '18:45', 'work'],
  ['18:45', '19:05', 'ride', 'office', 'home'],
  ['19:05', '20:00', 'cook'],
  ['20:00', '23:00', 'homecode'],
  ['23:00', '23:30', 'movie'],
  ['23:30', '24:00', 'sleep'],
];

/** Cuối tuần ở nhà. */
export const WEEKEND_HOME: Row[] = [
  ['00:00', '08:30', 'sleep'],
  ['08:30', '10:00', 'morning'],
  ['10:00', '12:00', 'relax'],
  ['12:00', '13:00', 'cook'],
  ['13:00', '18:30', 'relax'],
  ['18:30', '19:30', 'cook'],
  ['19:30', '23:00', 'homecode'],
  ['23:00', '23:30', 'movie'],
  ['23:30', '24:00', 'sleep'],
];

/** Cuối tuần đi cà phê buổi sáng. */
export const WEEKEND_CAFE_AM: Row[] = [
  ['00:00', '08:00', 'sleep'],
  ['08:00', '09:20', 'morning'],
  ['09:20', '09:30', 'ride', 'home', 'cafe'],
  ['09:30', '12:00', 'cafe'],
  ['12:00', '12:10', 'ride', 'cafe', 'home'],
  ['12:10', '13:00', 'cook'],
  ['13:00', '18:30', 'relax'],
  ['18:30', '19:30', 'cook'],
  ['19:30', '23:00', 'homecode'],
  ['23:00', '23:30', 'movie'],
  ['23:30', '24:00', 'sleep'],
];

/** Cuối tuần đi cà phê buổi chiều. */
export const WEEKEND_CAFE_PM: Row[] = [
  ['00:00', '08:30', 'sleep'],
  ['08:30', '10:00', 'morning'],
  ['10:00', '12:00', 'relax'],
  ['12:00', '13:00', 'cook'],
  ['13:00', '14:20', 'relax'],
  ['14:20', '14:30', 'ride', 'home', 'cafe'],
  ['14:30', '17:30', 'cafe'],
  ['17:30', '17:40', 'ride', 'cafe', 'home'],
  ['17:40', '18:30', 'relax'],
  ['18:30', '19:30', 'cook'],
  ['19:30', '23:00', 'homecode'],
  ['23:00', '23:30', 'movie'],
  ['23:30', '24:00', 'sleep'],
];

/** Buổi sáng đi đánh cầu lông: thay cho phần trước 12:00 của ngày nghỉ. */
export const MORNING_COURT: Row[] = [
  ['00:00', '06:50', 'sleep'],
  ['06:50', '07:24', 'morning'],
  ['07:24', '07:30', 'ride', 'home', 'court'],
  ['07:30', '09:30', 'badminton'],
  ['09:30', '09:36', 'ride', 'court', 'home'],
  ['09:36', '10:30', 'morning'],
  ['10:30', '12:00', 'relax'],
];

/** Tối ngày nghỉ ra ngoài: số phút đi một chiều và khoảng thời gian ở lại (ít nhất, nhiều nhất). */
export const NIGHT_OUT = {
  /** Phố đi bộ Hồ Gươm: ăn tối ở phòng xong rồi đi xe máy. */
  lake: { hop: 12, stay: [80, 100] },
  /** Bia hơi hoặc lẩu với bạn, thay bữa tối. Quán gần phòng, đi bộ cả hai chiều vì có uống bia. */
  beer: { hop: 4, stay: [110, 140] },
} as const;

/**
 * Về quê dịp Tết Dương lịch và Tết Nguyên đán: đi sáng ngày nghỉ đầu, lên lại chiều ngày nghỉ cuối.
 * Đặt `enabled: false` nếu không muốn trang cho biết phòng trọ đang vắng người.
 */
export const QUE = {
  enabled: true,
  /** Giờ rời phòng trọ, giờ rời quê, và giờ rời quê khi đợt nghỉ chỉ có một ngày. */
  go: '07:50',
  back: '14:30',
  backSameDay: '16:30',
  /** Số giờ chạy xe mỗi chiều. */
  hours: 2.5,
};

/** Khung một ngày trọn vẹn ở quê. Ngày đi và ngày về được cắt ra từ các khung này (xem src/core/que.ts). */
export const QUE_DAYS = {
  /** Từ khi về tới 29 Tết: gói bánh ban ngày, tối canh nồi. */
  beforeTet: [
    ['00:00', '07:00', 'sleep'],
    ['07:00', '08:15', 'quetea'],
    ['08:15', '11:15', 'banhchung'],
    ['11:15', '12:40', 'quemeal'],
    ['12:40', '14:30', 'quetea'],
    ['14:30', '17:30', 'banhchung'],
    ['17:30', '19:00', 'quemeal'],
    ['19:00', '22:45', 'banhchung'],
    ['22:45', '24:00', 'sleep'],
  ],
  /** Ngày cuối năm: vớt bánh, cơm tất niên, chờ giao thừa. */
  tetEve: [
    ['00:00', '07:00', 'sleep'],
    ['07:00', '08:15', 'quetea'],
    ['08:15', '10:30', 'banhchung'],
    ['10:30', '11:40', 'quetea'],
    ['11:40', '12:50', 'quemeal'],
    ['12:50', '17:00', 'quetea'],
    ['17:00', '19:30', 'quemeal'],
    ['19:30', '22:30', 'quetea'],
    ['22:30', '24:00', 'giaothua'],
  ],
  /** Mùng 1 – mùng 3. */
  newYear: [
    ['00:00', '07:30', 'sleep'],
    ['07:30', '08:30', 'quetea'],
    ['08:30', '11:00', 'chuctet'],
    ['11:00', '12:45', 'quemeal'],
    ['12:45', '15:00', 'quetea'],
    ['15:00', '17:20', 'chuctet'],
    ['17:20', '19:00', 'quemeal'],
    ['19:00', '22:45', 'quetea'],
    ['22:45', '24:00', 'sleep'],
  ],
  /** Từ mùng 4 trở đi, và cả đợt nghỉ Tết Dương lịch. */
  quiet: [
    ['00:00', '07:30', 'sleep'],
    ['07:30', '11:00', 'quetea'],
    ['11:00', '12:30', 'quemeal'],
    ['12:30', '17:30', 'quetea'],
    ['17:30', '19:00', 'quemeal'],
    ['19:00', '22:45', 'quetea'],
    ['22:45', '24:00', 'sleep'],
  ],
  /** Tối 31/12 ở quê. */
  quietEve: [
    ['00:00', '07:30', 'sleep'],
    ['07:30', '11:00', 'quetea'],
    ['11:00', '12:30', 'quemeal'],
    ['12:30', '17:30', 'quetea'],
    ['17:30', '19:00', 'quemeal'],
    ['19:00', '22:40', 'quetea'],
    ['22:40', '24:00', 'giaothua'],
  ],
} satisfies Record<string, Row[]>;

/** Giờ giấc xê dịch tối đa bấy nhiêu phút mỗi ngày. Giờ dậy ngày đi làm luôn đúng như trong bảng. */
export const JITTER = {
  gym: 5,
  /** Đi làm sớm hơn (không bao giờ muộn giờ làm) và về muộn hơn chừng này. */
  commute: 8,
  lunch: 5,
  cook: 5,
  /** Đi ngủ sớm hơn, không bao giờ muộn hơn. */
  bed: 8,
  dayOff: 10,
};

/** Xác suất một ngày cuối tuần đi cà phê (khi để chế độ tự động). */
export const CAFE_CHANCE = 0.7;
/** Sáng Chủ nhật đi đánh cầu lông. */
export const BADMINTON_CHANCE = 0.7;
/** Tối ngày nghỉ ra ngoài, mỗi tối nhiều nhất một nơi: Hồ Gươm hoặc quán bia. */
export const LAKE_CHANCE = 0.4;
export const BEER_CHANCE = 0.3;
/** Những tháng này đi ăn lẩu, còn lại uống bia hơi với lạc. */
export const HOTPOT_MONTHS = [11, 12, 1, 2, 3];

export type Scene = 'room' | 'office' | 'cafe' | 'lunch' | 'gym' | 'city' | 'road' | 'que' | 'court' | 'lake' | 'beer';

export const ACT_META: Record<Activity, { label: string; emoji: string; color: string; scene: Scene }> = {
  sleep: { label: 'Đang ngủ', emoji: '😴', color: '#5b6ee1', scene: 'room' },
  morning: { label: 'Sinh hoạt buổi sáng', emoji: '🪥', color: '#ffb86b', scene: 'room' },
  gym: { label: 'Tập ở phòng gym', emoji: '🏋️', color: '#f94f8a', scene: 'gym' },
  ride: { label: 'Đi xe máy', emoji: '🛵', color: '#ff6b6b', scene: 'city' },
  walk: { label: 'Đi bộ', emoji: '🚶', color: '#ff9e80', scene: 'city' },
  work: { label: 'Làm việc ở văn phòng', emoji: '💻', color: '#2ec4b6', scene: 'office' },
  lunch: { label: 'Ăn trưa, trà đá', emoji: '🍜', color: '#ffd166', scene: 'lunch' },
  bento: { label: 'Ăn cơm hộp', emoji: '🍱', color: '#ffd166', scene: 'office' },
  dinnerout: { label: 'Ăn tối ở ngoài', emoji: '🥢', color: '#f4845f', scene: 'lunch' },
  cook: { label: 'Nấu ăn', emoji: '🍳', color: '#f4a261', scene: 'room' },
  homecode: { label: 'Code ở phòng', emoji: '⌨️', color: '#9b5de5', scene: 'room' },
  read: { label: 'Đọc sách', emoji: '📖', color: '#4895ef', scene: 'room' },
  movie: { label: 'Xem phim', emoji: '🎬', color: '#c77dff', scene: 'room' },
  cafe: { label: 'Ngồi cà phê', emoji: '☕', color: '#b08968', scene: 'cafe' },
  relax: { label: 'Thư giãn ở phòng', emoji: '🐱', color: '#57cc99', scene: 'room' },
  roadtrip: { label: 'Chạy xe đường dài', emoji: '🛣️', color: '#ff6b6b', scene: 'road' },
  banhchung: { label: 'Gói và luộc bánh chưng', emoji: '🌿', color: '#4a9a4f', scene: 'que' },
  quemeal: { label: 'Ăn cơm cùng gia đình', emoji: '🍚', color: '#f4a261', scene: 'que' },
  chuctet: { label: 'Chúc Tết', emoji: '🧧', color: '#e63946', scene: 'que' },
  quetea: { label: 'Ngồi sân uống trà', emoji: '🍵', color: '#57cc99', scene: 'que' },
  giaothua: { label: 'Đón giao thừa', emoji: '🎆', color: '#ffb703', scene: 'que' },
  badminton: { label: 'Đánh cầu lông', emoji: '🏸', color: '#2a9d8f', scene: 'court' },
  lakewalk: { label: 'Dạo phố đi bộ', emoji: '🍦', color: '#48bfe3', scene: 'lake' },
  beer: { label: 'Đi nhậu với bạn', emoji: '🍻', color: '#ffb703', scene: 'beer' },
};
