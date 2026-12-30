import { ME } from '../config/me';
import type { Spot } from '../config/schedule';
import { TRIP_KM } from './highway';
import { buildRoute, routeNodes, type Route } from './roadGraph';
import { walkRoute } from './walk';

/** Bản đồ Hà Nội được thu nhỏ khoảng 1:3 so với thực tế, nên tốc độ và quãng đường hiển thị nhân lên cho giống thật. */
export const MAP_SCALE = 3;

const walks = new Map<string, Route>();
/** Đường đi bộ giữa hai địa điểm (trên vỉa hè). */
export function walkFor(from: Spot, to: Spot): Route {
  const key = `${from}>${to}`;
  let route = walks.get(key);
  if (!route) walks.set(key, (route = walkRoute(ME[from], ME[to])));
  return route;
}

const routes = new Map<string, Route>();
/** Đường đi xe máy giữa hai địa điểm; đi làm và đi cà phê thì vòng qua các điểm trong `ME`. */
export function routeFor(from: Spot, to: Spot): Route {
  const key = `${from}>${to}`;
  let route = routes.get(key);
  if (!route) {
    let nodes: number[];
    if (from === 'home' && to === 'office') nodes = routeNodes(ME.home, ME.office, ME.commuteVia);
    else if (from === 'office' && to === 'home') nodes = routeNodes(ME.home, ME.office, ME.commuteVia).reverse();
    else if (from === 'home' && to === 'cafe') nodes = routeNodes(ME.home, ME.cafe, ME.cafeVia);
    else if (from === 'cafe' && to === 'home') nodes = routeNodes(ME.home, ME.cafe, ME.cafeVia).reverse();
    else nodes = routeNodes(ME[from], ME[to]);
    route = buildRoute(nodes);
    routes.set(key, route);
  }
  return route;
}

/** Quãng đường của một chặng trong lịch, tính bằng km như ngoài đời. Không phải chặng đi lại thì bằng 0. */
export function tripKm(seg: { activity: string; from?: Spot; to?: Spot }): number {
  if (seg.activity === 'roadtrip') return TRIP_KM;
  if (!seg.from || !seg.to) return 0;
  if (seg.activity === 'ride') return (routeFor(seg.from, seg.to).length * MAP_SCALE) / 1000;
  if (seg.activity === 'walk') return walkFor(seg.from, seg.to).length / 1000;
  return 0;
}
