import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Group } from 'three';
import { Character, makeCtl } from '../character/Character';
import { BIKE_RIDER_Z, BIKE_SEAT, Motorbike, type BikeCtl } from '../character/Motorbike';
import { ME } from '../config/me';
import type { Scene, Spot } from '../config/schedule';
import { isLive, simNow, useApp } from '../core/clock';
import { env, updateEnv } from '../core/env';
import { hash2 } from '../core/rng';
import { resolve, type Resolved } from '../core/schedule';
import { activeSeason } from '../core/season';
import { stage } from '../core/stage';
import { weatherAt } from '../core/weather';
import { CAFE_CAM, CAFE_SPOTS, CafeSet } from '../sets/CafeSet';
import type { CamDef, SpotDef } from '../sets/common';
import { GYM_CAM, GYM_SPOTS, GymSet } from '../sets/GymSet';
import { LUNCH_CAM, LUNCH_SPOTS, LunchSet } from '../sets/LunchSet';
import { OFFICE_CAM, OFFICE_SPOTS, OfficeSet } from '../sets/OfficeSet';
import { ROOM_CAM, ROOM_SPOTS, RoomSet } from '../sets/RoomSet';
import { terms } from '../terminal/engine';
import { City, SITES } from '../world/City';
import { buildRoute, planRide, rideAt, routeNodes, sampleRoute, type RidePlan, type Route } from '../world/roadGraph';
import { heroSignal, override } from '../world/signals';
import { Sky } from '../world/Sky';
import { TrafficLights } from '../world/TrafficLights';
import { Traffic } from '../world/Traffic';
import { planWalk, walkRoute } from '../world/walk';
import { Rain } from '../world/Weather';
import { htmlPortal } from '../ui/portal';
import { NO_FLAGS, beatFor } from './script';

const SPOTS: Record<Scene, Record<string, SpotDef>> = {
  room: ROOM_SPOTS,
  office: OFFICE_SPOTS,
  cafe: CAFE_SPOTS,
  lunch: LUNCH_SPOTS,
  gym: GYM_SPOTS,
  city: {},
};

const CAMS: Record<Exclude<Scene, 'city'>, CamDef> = {
  room: ROOM_CAM,
  office: OFFICE_CAM,
  cafe: CAFE_CAM,
  lunch: LUNCH_CAM,
  gym: GYM_CAM,
};

const SEATED = new Set(['sit', 'type', 'think', 'drinkSit', 'panic', 'cheer', 'eat', 'pet', 'lounge', 'phone', 'talk']);
const SCENE_SITE: Record<Scene, Spot | null> = { room: 'home', office: 'office', lunch: 'office', cafe: 'cafe', gym: 'gym', city: null };

const walks = new Map<string, Route>();
function walkFor(from: Spot, to: Spot): Route {
  const key = `${from}>${to}`;
  let route = walks.get(key);
  if (!route) walks.set(key, (route = walkRoute(ME[from], ME[to])));
  return route;
}

const routes = new Map<string, Route>();
function routeFor(from: Spot, to: Spot): Route {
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

/** Giờ cao điểm sáng và chiều; đi chơi tối hoặc về muộn thì đường thoáng. */
const isRushHour = (sec: number) => (sec > 7 * 3600 && sec < 10 * 3600) || (sec > 16.5 * 3600 && sec < 19.4 * 3600);

let planKey = '';
let planCache: RidePlan | null = null;
function ridePlan(r: Resolved, route: Route): RidePlan {
  const key = `${r.seg.from}>${r.seg.to}|${r.time.dayIndex}|${r.seg.start}`;
  if (key !== planKey || !planCache) {
    planKey = key;
    const duration = r.seg.end - r.seg.start;
    const seed = r.time.dayIndex * 31 + r.seg.start;
    planCache = r.seg.activity === 'walk' ? planWalk(route, duration, seed) : planRide(route, duration, seed, !r.weekend && isRushHour(r.seg.start));
  }
  return planCache;
}

function Bubble() {
  const [text, setText] = useState('');
  useEffect(() => {
    const id = window.setInterval(() => setText(stage.bubble), 200);
    return () => window.clearInterval(id);
  }, []);
  if (!text) return null;
  return <div className={`bubble ${text.length <= 3 ? 'bubble-emoji' : ''}`}>{text}</div>;
}

const pt = { x: 0, z: 0, dx: 0, dz: 1 };
/** Số radian của nhịp bước trên mỗi mét, ứng với sải chân của nhân vật. */
const STEP_PER_UNIT = 5.3;

/** Ghép lịch → cảnh, nhân vật, camera. Mọi thứ suy ra từ giờ mô phỏng hiện tại. */
export function Director() {
  const overview = useApp((s) => s.overview);
  const initial = useMemo(() => beatFor(resolve(simNow(), useApp.getState().weekend)).scene, []);
  const [scene, setScene] = useState<Scene>(initial);
  const shown = useRef<Scene>(initial);
  const fade = useRef({ phase: 'idle' as 'idle' | 'out' | 'in', t: 0, next: initial });
  const heroCtl = useMemo(() => makeCtl(), []);
  const bikeCtl = useMemo<BikeCtl>(() => ({ speed: 0, lean: 0, light: false }), []);
  const hero = useRef<Group>(null);
  const heroInner = useRef<Group>(null);
  const bike = useRef<Group>(null);
  const bubble = useRef<Group>(null);
  const here = useRef<Group>(null);
  const yaw = useRef(0);
  const typing = useRef(0);
  const fadeEl = useRef<HTMLElement | null>(null);

  useEffect(() => {
    stage.scene = initial;
    stage.camSnap = true;
    fadeEl.current = document.getElementById('fade');
  }, [initial]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const app = useApp.getState();
    const ms = simNow();
    const r = resolve(ms, app.weekend);
    updateEnv(r.time.secOfDay, r.time.doy, dt);
    const weather = weatherAt(ms, isLive());
    env.rainTarget = weather.rain;
    env.temp = weather.temp;

    const beat = beatFor(r);

    // Chuyển cảnh mờ dần.
    const f = fade.current;
    if (f.phase === 'idle' && beat.scene !== shown.current) {
      f.phase = 'out';
      f.t = 0;
      f.next = beat.scene;
    }
    if (f.phase === 'out') {
      f.t += dt / 0.3;
      if (f.t >= 1) {
        shown.current = f.next;
        stage.scene = f.next;
        stage.camSnap = true;
        setScene(f.next);
        f.phase = 'in';
        f.t = -0.25;
      }
    } else if (f.phase === 'in') {
      f.t += dt / 0.45;
      if (f.t >= 1) f.phase = 'idle';
    }
    if (fadeEl.current) {
      const o = f.phase === 'out' ? Math.min(1, f.t) : f.phase === 'in' ? 1 - Math.max(0, Math.min(1, f.t)) : 0;
      fadeEl.current.style.opacity = String(o);
    }

    const now = shown.current;
    const term = beat.term ? terms[beat.term] : null;
    stage.term = term;
    if (term) {
      term.allowIncidents = r.seg.activity === 'work' || r.seg.activity === 'homecode';
      term.friday = r.time.dow === 5 && r.time.secOfDay > 14 * 3600;
      term.update(dt);
    }

    const g = hero.current!;
    if (beat.scene === now) {
      Object.assign(stage.flags, NO_FLAGS, beat.flags);
      heroCtl.pose = beat.pose;
      heroCtl.mood = beat.mood;
      heroCtl.prop = beat.prop;
      heroCtl.headphones = beat.headphones;
      heroCtl.helmet = false;
      heroCtl.raincoat = false;
      heroCtl.backpack = false;
      // Mùa Noel đội mũ ông già Noel (nhân vật tự ẩn mũ khi đội mũ bảo hiểm); lúc nằm thì bỏ ra.
      heroCtl.santaHat = activeSeason(ms) === 'noel' && !SPOTS[now][beat.spot]?.lie;
      stage.status = beat.status;
      stage.heroSpot = beat.spot;

      if (now === 'city') {
        const walk = r.seg.activity === 'walk' ? walkFor(r.seg.from ?? 'home', r.seg.to ?? 'gym') : null;
        const route = walk ?? routeFor(r.seg.from ?? 'home', r.seg.to ?? 'office');
        const plan = ridePlan(r, route);
        const ride = rideAt(plan, r.progress);
        sampleRoute(route, ride.s, pt);
        override.current = heroSignal(route, plan, ride.s, r.progress * plan.duration);
        g.position.set(pt.x, 0.06, pt.z);
        const target = Math.atan2(pt.dx, pt.dz);
        let d = target - yaw.current;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const k = stage.camSnap ? 1 : 1 - Math.exp(-dt * 7);
        yaw.current += d * k;
        g.rotation.y = yaw.current;
        const stopped = ride.speed < (walk ? 0.12 : 0.25);
        bikeCtl.speed = ride.speed;
        bikeCtl.lean = Math.max(-0.32, Math.min(0.32, d * 1.6 * Math.min(1, ride.speed / 2)));
        bikeCtl.light = env.night > 0.3;
        if (walk) heroCtl.pose = stopped ? 'stand' : 'walk';
        else heroCtl.pose = stopped ? 'rideStop' : 'ride';
        // Bước chân khớp với quãng đường để không bị trượt; tua nhanh thì bước đều cho đỡ rối mắt.
        heroCtl.step = walk && app.speed <= 2 ? ride.s * STEP_PER_UNIT : null;
        heroCtl.seat = BIKE_SEAT;
        heroCtl.helmet = !walk;
        heroCtl.backpack = true;
        heroCtl.raincoat = env.rain > 0.15;
        heroCtl.mood = ride.kind === 'jam' ? 'focus' : 'happy';
        heroInner.current!.position.z = walk ? 0 : BIKE_RIDER_Z;
        heroInner.current!.rotation.x = 0;
        bike.current!.visible = !walk;
        stage.ride = {
          mode: walk ? 'walk' : 'bike',
          from: r.seg.from ?? 'home',
          to: r.seg.to ?? 'office',
          s: ride.s,
          total: route.length,
          speed: ride.speed,
          stopped,
          reason: ride.kind === 'light' ? 'light' : ride.kind === 'jam' ? 'jam' : '',
        };
        if (ride.kind === 'light') stage.status = `${beat.status} · ${walk ? 'chờ đèn để qua đường' : 'đang chờ đèn đỏ'}`;
        else if (ride.kind === 'jam') stage.status = `${beat.status} · tắc đường, nhích từng chút`;

        const sx = Math.sin(yaw.current);
        const sz = Math.cos(yaw.current);
        if (walk) {
          // Đi bộ: camera thấp, ngay sau lưng trên vỉa hè để thân cây và cột đèn không chắn giữa.
          stage.focus.set(pt.x + sx * 3, 1.15, pt.z + sz * 3);
          stage.camPos.set(pt.x - sx * 7.5, 2.5, pt.z - sz * 7.5);
        }
        // Camera bám phía sau, lệch về giữa đường để hàng cây bên vỉa hè không che mất nhân vật.
        else {
          stage.focus.set(pt.x + sx * 5, 1.4, pt.z + sz * 5);
          stage.camPos.set(pt.x - sx * 10.5 + sz * 3.2, 5.6, pt.z - sz * 10.5 - sx * 3.2);
        }
      } else {
        stage.ride = null;
        heroCtl.step = null;
        override.current = null;
        bike.current!.visible = false;
        const spot = SPOTS[now][beat.spot];
        let spotYaw = spot?.ry ?? 0;
        heroCtl.seat = spot?.seat ?? 0.55;
        typing.current += ((term ? term.keyActivity : 0) - typing.current) * Math.min(1, dt * 12);
        heroCtl.typing = Math.max(0.15, typing.current);

        if (term?.editor && beat.pose === 'type') stage.status = term.editor.activity;

        // Sự cố trong terminal: hoảng hốt → cắm mặt sửa → ăn mừng.
        if (term && term.mood !== 'normal') {
          if (term.mood === 'panic') {
            heroCtl.pose = 'panic';
            heroCtl.mood = 'panic';
            heroCtl.prop = 'none';
            spotYaw = spot?.alt ?? spotYaw;
            stage.status = 'Có sự cố trên production!';
          } else if (term.mood === 'fix') {
            heroCtl.pose = 'type';
            heroCtl.mood = 'focus';
            heroCtl.prop = 'none';
            heroCtl.typing = 1;
            stage.status = 'Đang xử lý sự cố, đừng ai hỏi gì';
          } else {
            heroCtl.pose = 'cheer';
            heroCtl.mood = 'happy';
            heroCtl.prop = 'none';
            spotYaw = spot?.alt ?? spotYaw;
            stage.status = 'Sửa xong rồi! Mọi thứ lại xanh';
          }
        }

        if (spot) g.position.set(...spot.p);
        let d = spotYaw - yaw.current;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        yaw.current += d * (stage.camSnap ? 1 : Math.min(1, dt * 7));
        g.rotation.y = yaw.current;
        heroInner.current!.position.z = 0;
        heroInner.current!.rotation.x = spot?.lie ? -Math.PI / 2 : 0;

        const cam = CAMS[now];
        const t = state.clock.elapsedTime;
        // Góc máy của cảnh, nghiêng nhẹ về phía chỗ nhân vật đang đứng/ngồi.
        const bx = (g.position.x - cam.focus[0]) * 0.4;
        const bz = (g.position.z - cam.focus[2]) * 0.4;
        stage.focus.set(cam.focus[0] + bx, cam.focus[1], cam.focus[2] + bz);
        stage.camPos.set(cam.pos[0] + bx * 0.7 + Math.sin(t * 0.13) * 0.5, cam.pos[1] + Math.sin(t * 0.09) * 0.2, cam.pos[2] + bz * 0.7 + Math.cos(t * 0.11) * 0.4);
      }
    }
    stage.heroPos.copy(g.position);
    stage.heroYaw = yaw.current;

    // Bong bóng suy nghĩ.
    const t = state.clock.elapsedTime;
    if (term?.mood === 'panic') stage.bubble = term.bubble;
    else if (term?.mood === 'cheer') stage.bubble = '🎉 Lại xanh rồi!';
    else if (stage.flags.asleep) stage.bubble = '💤';
    else {
      const slot = Math.floor(t / 13);
      const bubbles = term?.editor && beat.pose === 'type' ? term.editor.bubbles : beat.bubbles;
      const show = t - slot * 13 < 5.5 && bubbles.length > 0 && beat.scene === now;
      stage.bubble = show ? bubbles[Math.floor(hash2(slot, 5) * bubbles.length)] : '';
    }
    const spotNow = SPOTS[now][stage.heroSpot];
    const lift = now === 'city' ? 2.45 : SEATED.has(heroCtl.pose) ? heroCtl.seat + 1.55 : 2.35;
    if (spotNow?.bubble) bubble.current!.position.set(g.position.x + spotNow.bubble[0], g.position.y + spotNow.bubble[1], g.position.z + spotNow.bubble[2]);
    else bubble.current!.position.set(g.position.x, g.position.y + lift, g.position.z);

    // Chế độ toàn cảnh.
    g.visible = !app.overview || now === 'city';
    bubble.current!.visible = !app.overview;
    if (app.overview) {
      stage.focus.set(80, 0, 0);
      stage.camPos.set(80, 1150, 1000);
      const site = SITES.find((s) => s.kind === SCENE_SITE[now]);
      if (site) here.current!.position.set(site.x, 60, site.z);
      else here.current!.position.set(g.position.x, 26, g.position.z);
    }
  }, -10);

  return (
    <>
      <Sky />
      <Rain />
      {!overview && scene === 'room' && <RoomSet />}
      {!overview && scene === 'office' && <OfficeSet />}
      {!overview && scene === 'cafe' && <CafeSet />}
      {!overview && scene === 'lunch' && <LunchSet />}
      {!overview && scene === 'gym' && <GymSet />}
      <City visible={overview || scene === 'city'} />
      <Traffic visible={overview || scene === 'city'} />
      <TrafficLights visible={overview || scene === 'city'} />

      <group ref={hero}>
        <group ref={bike} visible={false}>
          <Motorbike color={ME.bike.color} plate={ME.bike.plate} ctl={bikeCtl} />
        </group>
        <group ref={heroInner}>
          <Character look={ME.look} ctl={heroCtl} />
        </group>
      </group>
      <group ref={bubble}>
        <Html portal={htmlPortal} center zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
          <Bubble />
        </Html>
      </group>
      <group ref={here}>
        {overview && (
          <Html portal={htmlPortal} center zIndexRange={[40, 0]} style={{ pointerEvents: 'none' }}>
            <div className="map-label map-label-me">📍 {ME.name} đang ở đây</div>
          </Html>
        )}
      </group>
    </>
  );
}
