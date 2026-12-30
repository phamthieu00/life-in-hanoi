import { audio } from '../audio/engine';
import { useApp } from '../core/clock';
import { CHECKPOINTS, angleDiff, checkpointAt, districtAt, fmtKm, fromEastWest, junctionAt, kmOf, stepDrive, visited, type DriveState } from './drive';
import { STOP_RADIUS, STOP_SPEED, TIP, makeFare, type Fare } from './fares';
import { signalColor } from './signals';

/** Tay lái của người xem: bàn phím ghi vào các cờ, cần điều khiển trên màn hình cảm ứng ghi vào `stick`. */
export const driveInput = { up: false, down: false, left: false, right: false, stickX: 0, stickY: 0 };

export function clearInput(): void {
  driveInput.up = driveInput.down = driveInput.left = driveInput.right = false;
  driveInput.stickX = driveInput.stickY = 0;
}

export interface DriveToast {
  seq: number;
  kind: 'checkin' | 'done' | 'red' | 'fare' | 'cash';
  emoji: string;
  title: string;
  note: string;
}

function savedKm(): number {
  try {
    const km = Number(window.localStorage.getItem('driveKm'));
    return Number.isFinite(km) && km > 0 ? km : 0;
  } catch {
    return 0;
  }
}

/** Tiền chạy xe ôm (nghìn đồng) và số cuốc đã chở, cộng dồn qua các lần mở trang. */
function savedCash(): { cash: number; trips: number } {
  try {
    const raw = JSON.parse(window.localStorage.getItem('driveCash') ?? '{}') as { cash?: unknown; trips?: unknown };
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
    return { cash: num(raw.cash), trips: num(raw.trips) };
  } catch {
    return { cash: 0, trips: 0 };
  }
}

/** Sau khi cầm lái hoặc trả khách chừng này giây thì có cuốc mới. */
const FARE_FIRST = 9;
const FARE_NEXT = 7;

/** Trạng thái chuyến tự lái, đổi mỗi khung hình nên là đối tượng thường. Director cho chạy, giao diện chỉ đọc. */
export const driveRun = {
  s: { x: 0, z: 0, yaw: 0, speed: 0 } as DriveState,
  /** Tay lái đã làm mượt. */
  steer: 0,
  /** Xe đang quay nhanh cỡ nào (rad/s), để nghiêng xe theo. */
  yawRate: 0,
  /** Ngã tư đang đứng trong (-1 nếu không), để chỉ xét đèn lúc vừa vào. */
  node: -1,
  district: '',
  /** Tổng quãng đường đã tự lái (km), cộng dồn qua các lần mở trang. */
  km: savedKm(),
  /** Số lần vượt đèn đỏ trong lần mở trang này. */
  reds: 0,
  toast: null as DriveToast | null,
  bubble: '',
  bubbleUntil: 0,
  bumpAt: 0,
  savedKm: 0,
  /** Số lần va vỉa hè trong lần mở trang này. */
  bumps: 0,
  /** Cuốc xe ôm đang chạy: `pickup` là đang tới đón, `ride` là đang chở khách. */
  fare: null as Fare | null,
  phase: 'idle' as 'idle' | 'pickup' | 'ride',
  nextFareAt: 0,
  /** Tổng số lỗi (đèn đỏ, va vỉa hè) lúc đón khách, để biết cả cuốc có lái êm không. */
  foulsAtPickup: 0,
  ...savedCash(),
};

const clock = () => performance.now() / 1000;
let seq = 0;

function toast(t: Omit<DriveToast, 'seq'>): void {
  driveRun.toast = { ...t, seq: ++seq };
}

/** Nhân vật thốt lên một câu trong `seconds` giây. */
export function driveSay(text: string, seconds = 3): void {
  driveRun.bubble = text;
  driveRun.bubbleUntil = clock() + seconds;
}

function saveKm(): void {
  driveRun.savedKm = driveRun.km;
  try {
    window.localStorage.setItem('driveKm', driveRun.km.toFixed(2));
  } catch {
    // Không lưu được thì thôi, lần sau đếm lại từ số cũ.
  }
}

/** Bắt đầu lái từ một chỗ. */
export function startDrive(pose: DriveState): void {
  const run = driveRun;
  Object.assign(run.s, pose);
  run.steer = 0;
  run.yawRate = 0;
  run.node = junctionAt(pose.x, pose.z);
  run.district = districtAt(pose.x, pose.z);
  run.savedKm = run.km;
  run.fare = null;
  run.phase = 'idle';
  run.nextFareAt = clock() + FARE_FIRST;
  const left = CHECKPOINTS.length - visited(useApp.getState().checkins);
  driveSay(left > 0 ? `Cầm lái nào! Còn ${left} điểm chưa ghé` : 'Dạo một vòng cho mát nào!', 5);
}

/** Thôi lái: nhả tay lái và ghi lại quãng đường. */
export function stopDrive(): void {
  clearInput();
  driveRun.toast = null;
  driveRun.bubbleUntil = 0;
  // Bỏ dở cuốc đang chạy: khách tự bắt xe khác.
  driveRun.fare = null;
  driveRun.phase = 'idle';
  if (driveRun.km !== driveRun.savedKm) saveKm();
}

export function honk(): void {
  audio.play('beep');
  driveSay('Bíp bíp!', 1.2);
}

/** Một khung hình tự lái: đọc tay lái, cho xe chạy, xét đèn đỏ và điểm check-in. */
export function driveFrame(dt: number): void {
  const run = driveRun;
  const s = run.s;
  const i = driveInput;
  const steer = Math.max(-1, Math.min(1, (i.right ? 1 : 0) - (i.left ? 1 : 0) + i.stickX));
  const throttle = Math.max(-1, Math.min(1, (i.up ? 1 : 0) - (i.down ? 1 : 0) + i.stickY));
  run.steer += (steer - run.steer) * Math.min(1, dt * 9);

  const before = { x: s.x, z: s.z, yaw: s.yaw, speed: s.speed };
  const hit = stepDrive(s, { throttle, steer: run.steer }, dt);
  run.yawRate = dt > 0 ? angleDiff(s.yaw, before.yaw) / dt : 0;
  run.km += kmOf(Math.hypot(s.x - before.x, s.z - before.z));
  if (run.km - run.savedKm > 0.25) saveKm();
  run.district = districtAt(s.x, s.z);

  const now = clock();
  if (hit > 0.6 && Math.abs(before.speed) > 3.5 && now > run.bumpAt + 2) {
    run.bumpAt = now;
    run.bumps++;
    audio.play('hit');
    driveSay('Ối! Suýt leo lên vỉa hè', 2.2);
  }

  // Đèn chỉ xét lúc vừa lăn bánh vào ngã tư: đang đỏ mà vẫn chạy vào là vượt đèn.
  const node = junctionAt(s.x, s.z);
  if (node !== run.node) {
    if (node >= 0 && s.speed > 1.2 && signalColor(node, fromEastWest(node, s.x, s.z), now) === 'red') {
      run.reds++;
      toast({ kind: 'red', emoji: '🚨', title: 'Vượt đèn đỏ!', note: run.reds === 1 ? 'Lần sau nhớ dừng trước vạch nhé' : `Lần thứ ${run.reds} rồi đấy` });
      audio.play('horn');
      driveSay('Chết, vượt đèn đỏ mất rồi…', 2.6);
    }
    run.node = node;
  }

  const cp = checkpointAt(s.x, s.z);
  const app = useApp.getState();
  if (cp && app.checkIn(cp.id)) {
    const n = visited(useApp.getState().checkins);
    const all = n >= CHECKPOINTS.length;
    toast({ kind: all ? 'done' : 'checkin', emoji: all ? '🏆' : cp.emoji, title: all ? 'Đủ cả 12 điểm · Thổ địa Hà Nội!' : cp.name, note: all ? `Điểm cuối cùng: ${cp.name}` : `Check-in ${n}/${CHECKPOINTS.length}` });
    audio.play('jingle');
    driveSay(all ? 'Đi hết Hà Nội rồi! 🎉' : `Tới ${cp.name} rồi!`, 2.8);
  }

  fareFrame(now);
}

/** Xe ôm: tới giờ thì có khách đặt xe; dừng cạnh khách để đón, dừng ở điểm đến để trả khách và nhận tiền. */
function fareFrame(now: number): void {
  const run = driveRun;
  const s = run.s;
  const f = run.fare;
  if (!f) {
    if (now < run.nextFareAt) return;
    const fare = makeFare(s.x, s.z, Math.random, ++seq);
    run.fare = fare;
    run.phase = 'pickup';
    toast({ kind: 'fare', emoji: '📱', title: `Có khách ở ${fare.from.district}!`, note: `Đón ${fare.rider.name} đi ${fare.to.district} · ${fmtKm(fare.km)} · ${fare.price}k` });
    audio.play('pluck');
    return;
  }
  const stop = run.phase === 'pickup' ? f.from : f.to;
  if (Math.abs(s.speed) > STOP_SPEED || Math.hypot(stop.x - s.x, stop.z - s.z) > STOP_RADIUS) return;
  if (run.phase === 'pickup') {
    run.phase = 'ride';
    run.foulsAtPickup = run.reds + run.bumps;
    toast({ kind: 'fare', emoji: '🙋', title: `Đón ${f.rider.name} rồi`, note: `Chở tới ${f.to.district} · ${fmtKm(f.km)}` });
    audio.play('pluck');
    driveSay(`Mời ${f.rider.name} lên xe!`, 2.6);
    return;
  }
  const smooth = run.reds + run.bumps === run.foulsAtPickup;
  const earned = f.price + (smooth ? TIP : 0);
  run.cash += earned;
  run.trips++;
  run.fare = null;
  run.phase = 'idle';
  run.nextFareAt = now + FARE_NEXT;
  try {
    window.localStorage.setItem('driveCash', JSON.stringify({ cash: run.cash, trips: run.trips }));
  } catch {
    // Không lưu được thì tiền vẫn tính trong phiên này.
  }
  toast({ kind: 'cash', emoji: '💰', title: `+${earned}k · cuốc thứ ${run.trips}`, note: smooth ? `${f.rider.name} thưởng thêm ${TIP}k vì lái êm` : `${f.rider.name} cảm ơn nhé` });
  audio.play('jingle');
  driveSay('Cảm ơn quý khách, 5 sao nha! 🌟', 3);
}
