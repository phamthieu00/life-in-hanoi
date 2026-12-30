import type { Activity } from '../config/schedule';
import { hash2 } from './rng';
import type { Segment } from './schedule';

/** Mơ thấy gì sau một ngày có hoạt động đó. */
const FROM_DAY: Partial<Record<Activity, readonly string[]>> = {
  work: ['🐛', '🚀'],
  homecode: ['💻'],
  lunch: ['🍜'],
  dinnerout: ['🍜'],
  bento: ['🍱'],
  gym: ['🏋️'],
  badminton: ['🏸'],
  beer: ['🍻'],
  cafe: ['☕'],
  lakewalk: ['🍦'],
  roadtrip: ['🛣️'],
  banhchung: ['🌿'],
  chuctet: ['🧧'],
  giaothua: ['🎆'],
  read: ['📖'],
  movie: ['🎬'],
};

/** Những giấc mơ quanh năm: con mèo, bãi biển, lương về. */
const ALWAYS = ['🐱', '🏖️', '💸'];

/** Các giấc mơ của một đêm, suy ra từ lịch của ngày vừa qua. Không trùng nhau. */
export function dreamsOf(plan: readonly Segment[]): string[] {
  const out: string[] = [];
  for (const s of plan) for (const d of FROM_DAY[s.activity] ?? []) if (!out.includes(d)) out.push(d);
  for (const d of ALWAYS) if (!out.includes(d)) out.push(d);
  return out;
}

/** Giấc mơ thứ `slot` của đêm `night`: trộn thứ tự theo đêm, không lặp lại hai lần liền nhau. */
export function dreamAt(dreams: readonly string[], night: number, slot: number): string {
  if (dreams.length === 0) return '💤';
  const offset = Math.floor(hash2(night, 601) * dreams.length);
  const stride = dreams.length > 2 && dreams.length % 2 === 0 ? dreams.length - 1 : dreams.length > 2 ? 2 : 1;
  return dreams[(((offset + slot * stride) % dreams.length) + dreams.length) % dreams.length];
}
