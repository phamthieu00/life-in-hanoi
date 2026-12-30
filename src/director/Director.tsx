import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Group } from 'three';
import { audio } from '../audio/engine';
import { Character, makeCtl } from '../character/Character';
import { Luggage } from '../character/Luggage';
import { BIKE_RIDER_Z, BIKE_SEAT, Motorbike, type BikeCtl } from '../character/Motorbike';
import { ME } from '../config/me';
import type { Activity, Scene, Spot } from '../config/schedule';
import { isLive, simNow, useApp } from '../core/clock';
import { env, setFlash, updateEnv } from '../core/env';
import { fireClock, glowAt } from '../core/fireworks';
import { dreamAt, dreamsOf } from '../core/dreams';
import { tripOf } from '../core/que';
import { SAY_S, heroReply, heroSay, reactions, realNow } from '../core/reactions';
import { hash2 } from '../core/rng';
import { planDay, resolve, type Resolved } from '../core/schedule';
import { activeSeason, fireworksAt } from '../core/season';
import { isStudio, stage } from '../core/stage';
import { aqiAt, hazeOf } from '../core/air';
import { dragonfliesLow, rainbowAfter } from '../core/ambient';
import { outfitFor } from '../core/outfit';
import { rainJustNow, rainSoon, weatherAt } from '../core/weather';
import { lightningAt } from '../core/lightning';
import { BEER_CAM, BEER_SPOTS, BeerSet } from '../sets/BeerSet';
import { CAFE_CAM, CAFE_SPOTS, CafeSet } from '../sets/CafeSet';
import type { CamDef, SpotDef } from '../sets/common';
import { COURT_CAM, COURT_SPOTS, CourtSet } from '../sets/CourtSet';
import { GYM_CAM, GYM_SPOTS, GymSet } from '../sets/GymSet';
import { LAKE_CAM, LAKE_SPOTS, LakeSet } from '../sets/LakeSet';
import { LUNCH_CAM, LUNCH_SPOTS, LunchSet } from '../sets/LunchSet';
import { OFFICE_CAM, OFFICE_SPOTS, OfficeSet } from '../sets/OfficeSet';
import { QUE_CAM, QUE_SPOTS, QueSet } from '../sets/QueSet';
import { SaidBubble } from '../sets/Said';
import { Tap } from '../sets/Tap';
import { RoadSet } from '../sets/RoadSet';
import { ROOM_CAM, ROOM_SPOTS, RoomSet } from '../sets/RoomSet';
import { terms } from '../terminal/engine';
import { Ambient } from '../world/Ambient';
import { Particles } from '../world/Particles';
import { Backdrop } from '../world/Backdrop';
import { City, SITES } from '../world/City';
import { cameraSpot, kmhOf, startPose } from '../world/drive';
import { DriveFare } from '../world/DriveFare';
import { DriveMarkers } from '../world/DriveMarkers';
import { driveFrame, driveRun, startDrive, stopDrive } from '../world/driveRun';
import { TRIP_KM, laneX, planHighway, type Highway } from '../world/highway';
import { nodePos, placeNode, planRide, rideAt, sampleRoute, type RidePlan, type Route } from '../world/roadGraph';
import { heroSignal, override } from '../world/signals';
import { Sky } from '../world/Sky';
import { TrafficLights } from '../world/TrafficLights';
import { Traffic } from '../world/Traffic';
import { MAP_SCALE, routeFor, walkFor } from '../world/trips';
import { planWalk } from '../world/walk';
import { Vendors } from '../world/Vendors';
import { Rain } from '../world/Weather';
import { htmlPortal } from '../ui/portal';
import { NO_FLAGS, beatFor } from './script';

/** Những cảnh ở ngoài trời (để chọn áo khoác, khẩu trang). */
const OUTDOORS = new Set<Scene>(['city', 'road', 'lunch', 'beer', 'lake', 'que']);
/** Lúc ngủ và lúc vận động thì không khoác thêm gì. */
const BARE = new Set<Activity>(['sleep', 'gym', 'badminton']);

const SPOTS: Record<Scene, Record<string, SpotDef>> = {
  room: ROOM_SPOTS,
  office: OFFICE_SPOTS,
  cafe: CAFE_SPOTS,
  lunch: LUNCH_SPOTS,
  gym: GYM_SPOTS,
  city: {},
  road: {},
  que: QUE_SPOTS,
  court: COURT_SPOTS,
  lake: LAKE_SPOTS,
  beer: BEER_SPOTS,
};

const CAMS: Record<Exclude<Scene, 'city' | 'road'>, CamDef> = {
  room: ROOM_CAM,
  office: OFFICE_CAM,
  cafe: CAFE_CAM,
  lunch: LUNCH_CAM,
  gym: GYM_CAM,
  que: QUE_CAM,
  court: COURT_CAM,
  lake: LAKE_CAM,
  beer: BEER_CAM,
};

const SEATED = new Set(['sit', 'type', 'think', 'drinkSit', 'panic', 'cheer', 'eat', 'pet', 'lounge', 'phone', 'talk', 'wrap', 'toast']);
const SCENE_SITE: Record<Scene, Spot | null> = { room: 'home', office: 'office', lunch: 'office', cafe: 'cafe', gym: 'gym', city: null, road: null, que: null, court: 'court', lake: 'lake', beer: 'beer' };
/** Quê và quốc lộ nằm ngoài bản đồ: ghim đặt ở mép nam, phía đường về Ninh Bình. */
const SOUTH_EDGE = { x: -20, z: 455 };
const HERE: Partial<Record<Scene, string>> = { road: 'đang trên đường đi Ninh Bình', que: `đang ở quê, ${ME.que}` };

/** Phố đi bộ không phải một toà nhà: ghim đặt ngay góc hồ. */
const LAKE_POS = nodePos(placeNode(ME.lake));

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

/** Mức "sắp mưa" chỉ đổi theo từng phút mô phỏng, nên không cần tính lại mỗi khung hình. */
let soonKey = '';
let soonCache = 0;
function soonAt(ms: number, live: boolean): number {
  const key = `${Math.floor(ms / 30_000)}|${live}`;
  if (key !== soonKey) {
    soonKey = key;
    soonCache = rainSoon(ms, live);
  }
  return soonCache;
}

let highwayKey = '';
let highwayCache: Highway | null = null;
function highwayFor(r: Resolved): Highway {
  const key = `${r.time.dayIndex}|${r.seg.start}|${r.seg.to}`;
  if (key !== highwayKey || !highwayCache) {
    highwayKey = key;
    highwayCache = planHighway(r.seg.end - r.seg.start, r.time.dayIndex, r.seg.to === 'que');
  }
  return highwayCache;
}


function Bubble() {
  const [text, setText] = useState('');
  const [dream, setDream] = useState(false);
  useEffect(() => {
    const id = window.setInterval(() => {
      setText(stage.bubble);
      setDream(stage.dream);
    }, 80);
    return () => window.clearInterval(id);
  }, []);
  if (!text) return null;
  // Giấc mơ: đám mây suy nghĩ, mỗi giấc hiện lại từ đầu.
  if (dream) return <div className="bubble bubble-emoji bubble-dream" key={text}>{text}</div>;
  return <div className={`bubble ${text.length <= 3 ? 'bubble-emoji' : ''}`}>{text}</div>;
}

/** Mỗi nhịp ngủ dài chừng này giây: nửa đầu chỉ 💤, nửa sau mơ một giấc. */
const DREAM_EVERY = 8;
const DREAM_FROM = 3.4;

let dreamKey = '';
let dreamList: string[] = [];
/** Các giấc mơ của đêm nay, suy ra từ ngày vừa qua: ngủ sau nửa đêm thì mơ về hôm qua. */
function dreamsFor(r: Resolved, mode: Parameters<typeof planDay>[1]): string[] {
  const day = r.time.secOfDay < 12 * 3600 ? r.time.dayIndex - 1 : r.time.dayIndex;
  const key = `${day}|${mode}`;
  if (key !== dreamKey) {
    dreamKey = key;
    dreamList = dreamsOf(planDay(day, mode));
  }
  return dreamList;
}

const pt = { x: 0, z: 0, dx: 0, dz: 1 };
const camAt = { x: 0, z: 0, off: 0 };
/** Lúc tự lái, thỉnh thoảng nhân vật buột miệng vài câu. */
const DRIVE_BUBBLES = ['Gió mát quá!', 'Trốn việc đi dạo một vòng 😎', 'Ra Hồ Tây ngắm hoàng hôn không?', 'Đường này quen quen…', 'Đi đâu tiếp bây giờ nhỉ?', 'Nhớ dừng đèn đỏ nha'];
/** Số radian của nhịp bước trên mỗi mét, ứng với sải chân của nhân vật. */
const STEP_PER_UNIT = 5.3;

/** Ghép lịch → cảnh, nhân vật, camera. Mọi thứ suy ra từ giờ mô phỏng hiện tại. */
export function Director() {
  const overview = useApp((s) => s.overview);
  const drive = useApp((s) => s.drive);
  /** Người xem đang thật sự cầm lái (đổi ở giữa lúc màn hình mờ, chậm hơn `drive` một nhịp). */
  const driving = useRef(false);
  const initial = useMemo(() => beatFor(resolve(simNow(), useApp.getState().weekend)).scene, []);
  const [scene, setScene] = useState<Scene>(initial);
  const shown = useRef<Scene>(initial);
  const fade = useRef({ phase: 'idle' as 'idle' | 'out' | 'in', t: 0, next: initial, drive: false });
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
    env.fogTarget = weather.fog;
    env.stormTarget = weather.storm;
    env.omenTarget = dragonfliesLow(soonAt(ms, isLive()), r.time.month, env.night);
    env.temp = weather.temp;
    env.aqi = aqiAt(ms, isLive());
    env.hazeTarget = hazeOf(env.aqi);
    env.rainbowTarget = rainbowAfter(rainJustNow(ms, isLive()), weather.rain, env.alt, weather.fog);
    env.fireworks = fireworksAt(ms) !== null;
    const glow = env.fireworks ? glowAt(fireClock()) : null;
    const bolt = env.storm > 0.5 ? lightningAt(fireClock())?.k : 0;
    setFlash(glow?.k ?? 0, glow?.color ?? '#ffffff', bolt);

    const beat = beatFor(r);
    const g = hero.current!;

    // Chuyển cảnh mờ dần. Tự lái thì cảnh luôn là phố Hà Nội, bất kể lịch đang tới đâu.
    const want: Scene = app.drive ? 'city' : beat.scene;
    const f = fade.current;
    if (f.phase === 'idle' && (want !== shown.current || app.drive !== driving.current)) {
      if (app.drive && shown.current === 'city' && stage.ride?.mode === 'bike') {
        // Đang đi xe máy trên phố sẵn: cầm lái luôn từ chỗ xe đang chạy, không cần chuyển cảnh.
        startDrive({ x: g.position.x, z: g.position.z, yaw: yaw.current, speed: stage.ride.speed });
        driving.current = true;
      } else {
        f.phase = 'out';
        f.t = 0;
        f.next = want;
        f.drive = app.drive;
      }
    }
    if (f.phase === 'out') {
      f.t += dt / 0.3;
      if (f.t >= 1) {
        // Bắt đầu lái từ chỗ nhân vật đang ở; đang ở quê hoặc trên quốc lộ thì xuất phát từ phòng trọ.
        if (f.drive && !driving.current) startDrive(startPose(ME[SCENE_SITE[shown.current] ?? 'home']));
        else if (!f.drive && driving.current) stopDrive();
        driving.current = f.drive;
        shown.current = f.next;
        stage.scene = f.next;
        stage.camSnap = true;
        // Người vừa nói đã khuất khỏi cảnh.
        reactions.said = reactions.hero = null;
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
    const driven = driving.current;
    const term = !driven && beat.term ? terms[beat.term] : null;
    stage.term = term;
    if (term) {
      term.allowIncidents = r.seg.activity === 'work' || r.seg.activity === 'homecode';
      term.friday = r.time.dow === 5 && r.time.secOfDay > 14 * 3600;
      term.update(dt);
    }

    if (driven) {
      // Người xem cầm lái: xe chạy theo tay lái, lịch trong ngày tạm gác lại.
      driveFrame(dt);
      const s = driveRun.s;
      Object.assign(stage.flags, NO_FLAGS);
      const stopped = Math.abs(s.speed) < 0.25;
      heroCtl.pose = stopped ? 'rideStop' : 'ride';
      heroCtl.mood = 'happy';
      heroCtl.prop = 'none';
      heroCtl.headphones = false;
      heroCtl.helmet = true;
      heroCtl.santaHat = false;
      // Chở khách thì đeo ba lô ra trước cho khỏi vướng (ẩn đi cho gọn).
      heroCtl.backpack = driveRun.phase !== 'ride';
      heroCtl.raincoat = env.rain > 0.15;
      heroCtl.step = null;
      heroCtl.swing = null;
      heroCtl.pace = 0;
      heroCtl.seat = BIKE_SEAT;
      const outfit = outfitFor({ temp: env.temp, outdoors: true, street: true, riding: true, heat: env.heat, aqi: env.aqi, bare: false });
      heroCtl.jacket = outfit.jacket;
      heroCtl.scarf = outfit.scarf;
      heroCtl.mask = outfit.mask;
      g.position.set(s.x, 0.06, s.z);
      yaw.current = s.yaw;
      g.rotation.y = s.yaw;
      bikeCtl.speed = s.speed;
      bikeCtl.lean = Math.max(-0.32, Math.min(0.32, driveRun.yawRate * 0.22));
      bikeCtl.light = env.night > 0.3;
      bike.current!.visible = true;
      heroInner.current!.position.set(0, 0, BIKE_RIDER_Z);
      heroInner.current!.rotation.set(0, 0, 0);
      stage.road = null;
      override.current = null;
      stage.heroSpot = '';
      stage.status = `Tự lái · ${driveRun.district}`;
      stage.ride = { mode: 'bike', from: 'home', to: 'home', s: 0, total: 1, speed: Math.abs(s.speed), stopped, kmh: kmhOf(s.speed), reason: '' };
      // Máy quay bám sau lưng nhưng luôn ở sát tim đường, nhìn về phía trước xe.
      const sx = Math.sin(s.yaw);
      const sz = Math.cos(s.yaw);
      const cam = cameraSpot(s.x - sx * 9.5, s.z - sz * 9.5, camAt);
      stage.focus.set(s.x + sx * 4.5, 1.7, s.z + sz * 4.5);
      stage.camPos.set(cam.x, 5, cam.z);
    } else if (beat.scene === now) {
      Object.assign(stage.flags, NO_FLAGS, beat.flags);
      // Ngồi máy ở nhà hoặc đọc sách thì mở radio.
      stage.flags.radio = now === 'room' && (beat.pose === 'read' || beat.term === 'home');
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

      if (now === 'road') {
        const toQue = r.seg.to === 'que';
        const { plan, length, rest } = highwayFor(r);
        const ride = rideAt(plan, r.progress);
        const x = laneX(ride.s, rest);
        const resting = ride.kind === 'rest';
        stage.road = { s: ride.s, length, rest, toQue, load: !toQue ? 'gifts' : tripOf(r.time.dayIndex)?.kind === 'am' ? 'tet' : 'bag' };
        override.current = null;
        g.position.set(x, 0.03, 0);
        yaw.current = Math.atan2(laneX(ride.s + 1, rest) - laneX(ride.s - 1, rest), 2);
        g.rotation.y = yaw.current;
        const stopped = ride.speed < 0.25;
        bikeCtl.speed = ride.speed;
        bikeCtl.lean = 0;
        bikeCtl.light = env.night > 0.3;
        bike.current!.visible = true;
        heroCtl.step = null;
        heroCtl.seat = BIKE_SEAT;
        heroCtl.pose = resting ? 'drinkStand' : stopped ? 'rideStop' : 'ride';
        heroCtl.prop = resting ? 'glass' : 'none';
        heroCtl.helmet = !resting;
        heroCtl.santaHat = false;
        heroCtl.backpack = true;
        heroCtl.raincoat = env.rain > 0.15;
        // Nghỉ chân: xuống xe, đứng cạnh xe uống nước, quay mặt ra đường.
        heroInner.current!.position.set(resting ? -1.15 : 0, 0, resting ? 0.35 : BIKE_RIDER_Z);
        heroInner.current!.rotation.set(0, resting ? 0.9 : 0, 0);
        stage.ride = {
          mode: 'bike',
          from: r.seg.from ?? 'home',
          to: r.seg.to ?? 'que',
          s: ride.s,
          total: length,
          speed: ride.speed,
          stopped,
          kmh: (ride.speed / length) * TRIP_KM * 3600,
          reason: ride.kind === 'light' ? 'light' : resting ? 'rest' : '',
        };
        if (ride.kind === 'light') stage.status = `${beat.status} · đang chờ đèn đỏ`;
        else if (resting) stage.status = `${beat.status} · dừng uống cốc nước mía`;
        else stage.status = `${beat.status} · còn ${Math.max(1, Math.round((1 - ride.s / length) * TRIP_KM))} km`;
        if (resting) {
          stage.focus.set(x - 1.8, 1.25, 0.6);
          stage.camPos.set(x + 6.2, 3.1, -6.6);
        } else {
          stage.focus.set(x + 0.2, 1.75, 6);
          stage.camPos.set(x + 2.3, 3.9, -10);
        }
      } else if (now === 'city') {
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
        heroInner.current!.position.set(0, 0, walk ? 0 : BIKE_RIDER_Z);
        heroInner.current!.rotation.set(0, 0, 0);
        stage.road = null;
        bike.current!.visible = !walk;
        stage.ride = {
          mode: walk ? 'walk' : 'bike',
          from: r.seg.from ?? 'home',
          to: r.seg.to ?? 'office',
          s: ride.s,
          total: route.length,
          speed: ride.speed,
          stopped,
          kmh: ride.speed * 3.6 * (walk ? 1 : MAP_SCALE),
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
        stage.road = null;
        override.current = null;
        bike.current!.visible = false;
        const spot = SPOTS[now][beat.spot];
        // Vị trí và tay vợt lấy cùng một đồng hồ với các bạn trong cảnh.
        const move = spot?.move?.(state.clock.elapsedTime);
        heroCtl.step = move?.step ?? null;
        heroCtl.swing = move?.swing ?? null;
        heroCtl.pace = move?.pace ?? 0;
        let spotYaw = move?.ry ?? spot?.ry ?? 0;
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

        if (spot) g.position.set(...(move?.p ?? spot.p));
        let d = spotYaw - yaw.current;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        yaw.current += d * (stage.camSnap ? 1 : Math.min(1, dt * 7));
        g.rotation.y = yaw.current;
        heroInner.current!.position.set(0, 0, 0);
        heroInner.current!.rotation.set(spot?.lie ? -Math.PI / 2 : 0, 0, 0);

        const cam = spot?.cam ?? CAMS[now];
        const t = state.clock.elapsedTime;
        // Góc máy của cảnh, nghiêng nhẹ về phía chỗ nhân vật đang đứng/ngồi.
        const follow = cam.follow ?? 0.4;
        const bx = (g.position.x - cam.focus[0]) * follow;
        const bz = (g.position.z - cam.focus[2]) * follow;
        stage.focus.set(cam.focus[0] + bx, cam.focus[1], cam.focus[2] + bz);
        stage.camPos.set(cam.pos[0] + bx * 0.7 + Math.sin(t * 0.13) * 0.5, cam.pos[1] + Math.sin(t * 0.09) * 0.2, cam.pos[2] + bz * 0.7 + Math.cos(t * 0.11) * 0.4);
      }

      // Mặc theo thời tiết: áo khoác, khăn, khẩu trang.
      const riding = heroCtl.pose === 'ride' || heroCtl.pose === 'rideStop';
      const outfit = outfitFor({
        temp: env.temp,
        outdoors: OUTDOORS.has(now),
        // Đang cầm đồ ăn, cốc nước thì bỏ khẩu trang ra.
        street: (now === 'city' || now === 'road' || r.seg.activity === 'lakewalk') && heroCtl.prop === 'none',
        riding,
        heat: env.heat,
        aqi: env.aqi,
        bare: BARE.has(r.seg.activity) || !!SPOTS[now][beat.spot]?.lie,
      });
      heroCtl.jacket = outfit.jacket;
      heroCtl.scarf = outfit.scarf;
      heroCtl.mask = outfit.mask;
    }
    stage.heroPos.copy(g.position);
    stage.heroYaw = yaw.current;

    // Bong bóng suy nghĩ. Câu trả lời người xem vừa bấm thì ưu tiên, trừ khi đang có sự cố.
    const t = state.clock.elapsedTime;
    const reply = reactions.hero && realNow() < reactions.hero.until ? reactions.hero.text : '';
    if (term?.mood === 'panic') stage.bubble = term.bubble;
    else if (term?.mood === 'cheer') stage.bubble = '🎉 Lại xanh rồi!';
    else if (reply) stage.bubble = reply;
    else if (driven && realNow() < driveRun.bubbleUntil) stage.bubble = driveRun.bubble;
    else if (stage.flags.asleep) {
      const slot = Math.floor(t / DREAM_EVERY);
      const dreaming = t - slot * DREAM_EVERY > DREAM_FROM;
      stage.bubble = dreaming ? dreamAt(dreamsFor(r, app.weekend), r.time.dayIndex, slot) : '💤';
      stage.dream = dreaming;
    } else {
      const slot = Math.floor(t / 13);
      const bubbles = driven ? DRIVE_BUBBLES : term?.editor && beat.pose === 'type' ? term.editor.bubbles : beat.bubbles;
      const show = t - slot * 13 < 5.5 && bubbles.length > 0 && (driven || beat.scene === now);
      // Ngoài trời lúc sắp mưa: cứ hai lượt thì một lượt để ý tới đàn chuồn chuồn.
      const omen = env.omen > 0.3 && !isStudio(now) && now !== 'road' && slot % 2 === 0;
      stage.bubble = !show ? '' : omen ? 'Chuồn chuồn bay thấp… sắp mưa rồi' : bubbles[Math.floor(hash2(slot, 5) * bubbles.length)];
    }
    if (!stage.flags.asleep || reply) stage.dream = false;
    const spotNow = SPOTS[now][stage.heroSpot];
    const lift = now === 'city' || now === 'road' ? 2.45 : SEATED.has(heroCtl.pose) ? heroCtl.seat + 1.55 : 2.35;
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
      else if (now === 'lake') here.current!.position.set(LAKE_POS[0], 26, LAKE_POS[1]);
      else if (HERE[now]) here.current!.position.set(SOUTH_EDGE.x, 26, SOUTH_EDGE.z);
      else here.current!.position.set(g.position.x, 26, g.position.z);
    }
  }, -10);

  const tapHero = (_: Group, n: number) => {
    const r = resolve(simNow(), useApp.getState().weekend);
    const driving = heroCtl.pose === 'ride' || heroCtl.pose === 'rideStop';
    const reply = heroReply({ activity: r.seg.activity, driving, incident: stage.term !== null && stage.term.mood !== 'normal' }, n);
    if (!reply) return;
    heroSay(reply.text);
    if (reply.wave) heroCtl.waveUntil = realNow() + SAY_S * 0.8;
    if (reply.horn) audio.play('beep');
  };

  return (
    <>
      <Sky />
      <Backdrop />
      <Ambient />
      <Particles />
      <Rain />
      {!overview && scene === 'room' && <RoomSet />}
      {!overview && scene === 'office' && <OfficeSet />}
      {!overview && scene === 'cafe' && <CafeSet />}
      {!overview && scene === 'lunch' && <LunchSet />}
      {!overview && scene === 'gym' && <GymSet />}
      {!overview && scene === 'road' && <RoadSet />}
      {!overview && scene === 'que' && <QueSet />}
      {!overview && scene === 'court' && <CourtSet />}
      {!overview && scene === 'lake' && <LakeSet />}
      {!overview && scene === 'beer' && <BeerSet />}
      <City visible={overview || scene === 'city'} />
      <Traffic visible={overview || scene === 'city'} />
      <Vendors visible={overview || scene === 'city'} />
      <TrafficLights visible={overview || scene === 'city'} />
      {drive && !overview && scene === 'city' && <DriveMarkers />}
      {drive && !overview && scene === 'city' && <DriveFare />}

      <group ref={hero}>
        <group ref={bike} visible={false}>
          <Motorbike color={ME.bike.color} plate={ME.bike.plate} ctl={bikeCtl}>
            <Luggage />
          </Motorbike>
        </group>
        <group ref={heroInner}>
          <Tap onTap={tapHero}>
            <Character look={ME.look} ctl={heroCtl} />
          </Tap>
        </group>
      </group>
      <group ref={bubble}>
        <Html portal={htmlPortal} center zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
          <Bubble />
        </Html>
      </group>
      <SaidBubble />
      <group ref={here}>
        {overview && (
          <Html portal={htmlPortal} center zIndexRange={[40, 0]} style={{ pointerEvents: 'none' }}>
            <div className="map-label map-label-me">📍 {ME.name} {HERE[scene] ?? 'đang ở đây'}</div>
          </Html>
        )}
      </group>
    </>
  );
}
