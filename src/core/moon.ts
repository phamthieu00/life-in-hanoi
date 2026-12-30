/** Chu kỳ trăng trung bình (ngày) và một lần trăng non đã biết: 06/01/2000 18:14 UTC. */
const SYNODIC_DAYS = 29.530588853;
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);

/** Tuần trăng tại thời điểm `ms`: 0 trăng non, 0.25 thượng huyền, 0.5 trăng tròn, 0.75 hạ huyền. Sai số dưới nửa ngày. */
export function moonPhase(ms: number): number {
  const cycles = (ms - NEW_MOON_MS) / 86400_000 / SYNODIC_DAYS;
  return cycles - Math.floor(cycles);
}

/** Phần đĩa trăng được chiếu sáng, 0 – 1. */
export const moonLit = (phase: number): number => (1 - Math.cos(2 * Math.PI * phase)) / 2;

const NAMES: readonly (readonly [emoji: string, name: string])[] = [
  ['🌑', 'Trăng non'],
  ['🌒', 'Trăng lưỡi liềm đầu tháng'],
  ['🌓', 'Trăng thượng huyền'],
  ['🌔', 'Trăng sắp tròn'],
  ['🌕', 'Trăng tròn'],
  ['🌖', 'Trăng vừa qua rằm'],
  ['🌗', 'Trăng hạ huyền'],
  ['🌘', 'Trăng lưỡi liềm cuối tháng'],
];

/** Biểu tượng và tên gọi của tuần trăng, chia tám khoảng đều quanh các mốc chính. */
export function moonName(phase: number): { emoji: string; name: string } {
  const [emoji, name] = NAMES[Math.floor(phase * 8 + 0.5) % 8];
  return { emoji, name };
}
