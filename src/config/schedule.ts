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
  | 'relax';

export type Spot = 'home' | 'office' | 'cafe' | 'gym';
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

export type Scene = 'room' | 'office' | 'cafe' | 'lunch' | 'gym' | 'city';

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
};
