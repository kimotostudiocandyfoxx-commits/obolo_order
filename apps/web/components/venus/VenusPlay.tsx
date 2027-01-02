'use client';
// My Hall (マイホール) of Venus, lab scene (VENUS-DESIGN-V2): ride the cloud Bati through the sweets town on the shared plaza layer (JUPITER-REFERENCE 3.0), as on Jupiter: hold = ride, let go = stop; tap a record cookie (or a friend who carries one) =
// dash there and its card opens; tap a door = go in; tap the rug or a donut's cloud bed = lie down for Showtime. Nothing else is on the screen. One WebGL canvas + a thin DOM overlay.
// State is pure (lib/venus/*) and advanced by tick(dt); ?manual=1 hands the clock to window.__venus.step (deterministic QA). Closed: only the lab route uses it.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import type { AvatarSpec } from '@/lib/avatar/spec';
import { useSeats } from '@/components/planet/plaza/PlazaShow';
import type { Show, ShowPool } from '@/lib/planet/plaza/show';
import { createPlazaRocket, type PlazaRocket } from '@/components/planet/plaza/rocket';
import { PlanetJump } from '@/components/moon3d/PlanetJump';
import { MeadowFocus, type FocusView } from '@/components/meadow/cutin/MeadowFocus';
import { useKeySteer, type SteerInput } from '@/lib/input/parity';
import { createPress, steerTarget, tapHit, type Box } from '@/lib/planet/plaza/press';
import { usePlazaCard } from '@/lib/planet/plaza/usePlazaCard';
import { PlazaCard } from '@/components/planet/plaza/PlazaCard';
import { PlazaHud, type MapView } from '@/components/planet/plaza/PlazaHud';
import type { PlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import type { WorkReader } from '@/lib/planet/plaza/rules';
import type { RadioOrb, VenusSource } from '@/lib/venus/types';
import { ALL_HALLS, ARRIVE_VIEW, HOUSE, LOOK, MOVE, MY_HALL, OSHI_HALLS, RIDER_H, START, SWEETS_OUT, EDGE, genreOf, hallById, type Hall } from '@/lib/venus/config';
import { groundHeight, groundSlope, houseLift, oshiWallLift } from '@/lib/venus/bowl';
import { createRide, goTo, halt, setTarget, standAtDoor, standUp, stepRide, waitAt } from '@/lib/venus/ride';
import { COOKIES, SKY_COOKIES, atHall, cookieAt, cookieBob, createSeats, seatMore, seatTaken, seated, underCookie, type Seats } from '@/lib/venus/cookies';
import { createCrowd, crowdTaken, walkerPos, type Walker } from '@/lib/venus/crowd';
import { venusTierSettings, venusTier } from '@/lib/venus/tier';
import { reportGlOk } from '@/lib/gl/report';
import { createAnimalFig, HERO_FIG_H } from '@/components/moon3d/animalHero';
import { LANE, VBEND, bendFocus, bendScene, createWorld, venusBendY } from './world';
import { loadCloudBoard } from './board';
import { createCookieField, type CookieItem } from './cookieField';
import { createCrowdField } from './crowdField';
import { VenusShow } from './VenusShow';
import { Cookie, FONT, INK, LINE } from './ui';

export type VenusPlayProps = {
  source: VenusSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; /** My Hall growth stage 0..8 */ stage?: number;
  /** where the visitor is: ride = the start, door = back from the tower, standing at its door; a hall id = back from that favourite's room, in front of its steps */ start?: string;
  /** through the door of a favourite's sweets building */ onOshiHouse?: (hallId: string) => void; /** through the tower's door */ onHouse?: () => void; /** the shared visit (the maker on a card = visit, おうち = home) */ visit?: PlazaVisit; /** the maker's avatar */ face: (userId: string) => AvatarSpec;
  /** lying down for Showtime until standing again: the page hides the followers */ onSeated?: (on: boolean) => void; /** the first picture of the scene is there */ onReady?: () => void; reducedMotion?: boolean; noRider?: boolean; onExit?: () => void;
  /** the rider's screen point for the follower layer */ anchorRef?: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
};
export type VenusApi = {
  step(sec: number, hz?: number): void; state(): Record<string, unknown>; stats(): Record<string, unknown>; parts(): Record<string, number>; go(x: number, z: number): void; tp(x: number, z: number, heading?: number): void; /** lie down in a hall (default My Hall) without riding there */ seat(id?: string): void; door(id?: string): boolean; stand(): void;
  cam(kind: 'follow' | 'sky' | 'bowl' | 'booth'): void; stage(n: number): void;
};
/** how the shared layer reads a Venus programme */
export const readOrb: WorkReader<RadioOrb> = (o) => ({ id: o.workId, title: o.title, cover: '', postedAt: o.postedAt, authorId: o.author.userId, authorName: o.author.displayName });
/** a taste of the programme plays with the card; the 3 s of the shared card start after it */
const SAMPLE_S = 5, ENTER_S = 1.45;

export function VenusPlay(p: VenusPlayProps) {
  const host = useRef<HTMLDivElement>(null), puffEl = useRef<HTMLDivElement>(null), rocketRef = useRef<PlazaRocket | null>(null), taken = useRef(new Set<string>()), onKept = useRef<((id: string) => void) | null>(null);
  const [jump, setJump] = useState(false), [down, setDown] = useState(false), [sitting, setSitting] = useState<ShowPool<RadioOrb> | null>(null), tv = useRef<Show<RadioOrb> | null>(null), seats = useSeats<RadioOrb>(readOrb), seatsRef = useRef(seats); seatsRef.current = seats;
  const keep = (o: RadioOrb) => { taken.current.add(o.workId); void p.source.keep(o.workId); onKept.current?.(o.workId); };
  const card = usePlazaCard<RadioOrb>({ planet: 'venus', read: readOrb, onKeep: keep }), ctl = useRef(card); ctl.current = card;
  const keys = useRef<SteerInput>({ hold: false, dx: 0, dz: 0, amt: 0 }), view = useRef<FocusView | null>(null), api = useRef<{ home(): void; map(): MapView; up(): void } | null>(null); useKeySteer(keys, !sitting);
  const seatedCb = useRef(p.onSeated); seatedCb.current = p.onSeated; useEffect(() => { seatedCb.current?.(down); return () => seatedCb.current?.(false); }, [down]);
  useEffect(() => {
    const el = host.current!; let dead = false, raf = 0; const tierS = venusTierSettings();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tierS.maxDpr)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.prepend(renderer.domElement); const cv = renderer.domElement; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const world = createWorld({ stage: p.stage ?? 8 }), camera = new THREE.PerspectiveCamera(38, 0.46, 0.3, 1800);
    const board = loadCloudBoard(p.avatar.animal, p.avatar.colour, p.avatar.look ?? null, !!p.noRider); world.scene.add(board.root);
    const fig = p.noRider ? null : createAnimalFig({ animal: p.avatar.animal, colour: p.avatar.colour, look: p.avatar.look ?? 'normal' }), holder = new THREE.Group(); holder.rotation.order = 'YXZ'; world.scene.add(holder);
    if (fig) { fig.root.scale.setScalar(RIDER_H / HERO_FIG_H); fig.root.position.y = -0.5 * RIDER_H; holder.add(fig.root); fig.root.visible = false; }
    bendScene(world.scene); const cookies = createCookieField(), crowd = createCrowdField(tierS.crowd); world.scene.add(cookies.mesh, crowd.mesh);
    const ride = createRide(START.x, START.z, START.heading); if (p.start === 'door') standAtDoor(ride); else { const h = hallById(p.start ?? null); if (h) waitAt(ride, h); }
    /* the Moon's rocket lands on free ground in front of MY hall (right of the path) and takes the rider away again (shared layer, rocket.ts) */
    const rocket = createPlazaRocket({ planet: 'venus', scene: world.scene, camera, renderer, figH: RIDER_H, site: { x: 14, z: 17 }, spec: { animal: p.avatar.animal, colour: p.avatar.colour }, reduced: !!p.reducedMotion, ownCover: true, stay: p.manual, place: (x, z) => { ride.x = x; ride.z = z; } }); rocketRef.current = rocket;
    const G = { down: false, rkHid: false, t: 0, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, cam: 'follow' as 'follow' | 'sky' | 'bowl' | 'booth', cx: ride.x, cy: groundHeight(ride.x, ride.z), cz: ride.z, yaw: 0, steering: false, metX: 0, metZ: 0, enter: 0, into: null as Hall | null, sky: null as Seats | null, going: false };
    const SZ = new THREE.Vector2(), HV = new THREE.Vector3(); const stat = { calls: 0, tris: 0 }; let ok = false, waiting: { orb: RadioOrb; who: string | null } | null = null, pool: { hall: Hall; works: ShowPool<RadioOrb> } | null = null, lying = false;
    const resize = () => { const r = el.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);

    // ---- the programmes outside: every hall has its own seats for cookies, filled once from the feed (more when they run low) ----
    const halls = new Map<string, Seats>(), busy = new Set<string>(); let walkers: Walker[] = [];
    const feed = (h: Hall) => { if (busy.has(h.id)) return; let s = halls.get(h.id); if (!s) halls.set(h.id, (s = createSeats())); if (s.queue.length > 3) return; busy.add(h.id); void p.source.next(h.genre, 20).then((os) => { if (dead) return; seatMore(s!, os.filter((o) => !taken.current.has(o.workId)), Date.now()); if (h.kind === 'my' && !walkers.length) { walkers = createCrowd([...seated(s!)].reverse(), tierS.crowd); crowd.set(walkers, (w) => p.face(w.id)); } if (os.length) busy.delete(h.id); }).catch(() => undefined); };
    feed(MY_HALL); onKept.current = (id) => { for (const h of ALL_HALLS) { const s = halls.get(h.id); if (s) { seatTaken(s, id); feed(h); } } const all = halls.get('my'); walkers = crowdTaken(walkers, id, all ? seated(all) : [], (x) => taken.current.has(x)); crowd.set(walkers, (w) => p.face(w.id)); if (G.sky) seatTaken(G.sky, id); };
    const held = () => ctl.current.card(), meetNow = (o: RadioOrb) => { ctl.current.open(o); ctl.current.hold('sound', true); window.setTimeout(() => { if (held()?.id === o.workId) ctl.current.hold('sound', false); }, Math.min(SAMPLE_S, o.durationSec) * 1000); G.metX = ride.x; G.metZ = ride.z; };
    const forget = () => { ctl.current.leave(); waiting = null; pool = null; };
    /** the favourite's hall the visitor is at */ const here = (): Hall | null => OSHI_HALLS.find((h) => atHall(h, ride.x, ride.z)) ?? null;

    const tick = (dt: number) => {
      G.t += dt;
      // one finger or the keys: hold = ride that way (as seen on the screen), let go = stop; lying and the doors take no steering
      const st = keys.current.hold || !press.active() ? keys.current : press.steer(performance.now(), hero());
      if (st.hold && st.amt > 0 && !rocket.busy() && !G.into && (ride.mode === 'ride' || ride.mode === 'stand')) { const c = Math.cos(G.yaw), s = Math.sin(G.yaw), g = steerTarget(ride, { ...st, dx: st.dx * c + st.dz * s, dz: -st.dx * s + st.dz * c }, 9)!; waiting = null; pool = null; if (ride.mode === 'stand') standUp(ride); else { setTarget(ride, g.x, g.z); G.steering = true; } } else if (G.steering) { G.steering = false; halt(ride); }
      if (waiting?.who && ride.mode === 'ride') { const r = crowd.riders().find((x) => x.w.id === waiting!.who); if (r) { const l = Math.hypot(r.x - ride.x, r.z - ride.z); if (l > 5) setTarget(ride, r.x + ((ride.x - r.x) / l) * 3.6, r.z + ((ride.z - r.z) / l) * 3.6, true); } }
      stepRide(ride, dt, { reduced: G.reduced }); const at = here(), lie = ride.lieK, lieT = lie * lie * (3 - 2 * lie); { const f = bendFocus(ride.x, ride.z, ALL_HALLS); VBEND.focus.value.set(f.x, f.z); }
      const gy = groundHeight(ride.x, ride.z) + houseLift(ride.x, ride.z) + (ride.mode === 'lie' ? 0 : oshiWallLift(ride.x, ride.z));
      // arrivals: the card opens when the rider has reached the thing; riding on = it is kept (shared rule)
      if (waiting && ride.mode === 'ride' && !ride.dash) { meetNow(waiting.orb); waiting = null; } if (held()?.phase === 'open' && !waiting && Math.hypot(ride.x - G.metX, ride.z - G.metZ) > 8) ctl.current.leave();
      if (ride.knock) { const h = hallById(ride.knock); ride.knock = null; if (h) { ctl.current.leave(); G.into = h; G.enter = 0; } } if (ride.doorDone && !G.going) { G.going = true; p.onHouse?.(); }
      if (G.into) { G.enter = Math.min(1, G.enter + dt / (G.reduced ? 0.3 : ENTER_S)); if (G.enter >= 1 && !G.going) { G.going = true; p.onOshiHouse?.(G.into.id); } } // the scene stays covered until the room is there
      { const pf = puffEl.current, k = G.into ? Math.max(0, G.enter - 0.45) / 0.55 : ride.mode === 'enter' ? Math.min(1, ride.t / MOVE.enterSec) : 0; if (pf) { pf.style.opacity = String(Math.min(1, k * 1.8)); pf.style.transform = `scale(${G.reduced ? 1.4 : 0.25 + k * 1.3})`; } }
      // lying down is Venus's seat: the shared Showtime starts when the visitor lies
      if (ride.mode === 'lie' && lie >= 0.98 && !lying && pool) { lying = true; const all = [...(pool.works.friends ?? []), ...(pool.works.oshi ?? [])]; G.sky = createSeats(SKY_COOKIES.length); seatMore(G.sky, all, Date.now()); setSitting(pool.works); pool = null; } if (ride.mode === 'ride' && lying) lying = false; if (lie < 0.3) G.sky = null; { const d = lie > 0.15; if (d !== G.down) { G.down = d; setDown(d); } } // from lying down to standing up the screen is only the sky

      // board + rider (on the cloud) or the figure (on foot); the Bati waits beside a visitor on foot and keeps clear of the lying view
      const on = ride.mode === 'ride'; board.setRidden(on, ride.boardK);
      if (on) { board.root.position.set(ride.x, gy, ride.z); board.root.rotation.set(0, ride.heading, 0); board.lean(Math.max(-1, Math.min(1, -ride.yawRate / 0.9)) * 0.12); }
      else { const far = 1 + 2.2 * lie, s = Math.sin(ride.heading), c = Math.cos(ride.heading), bx = ride.x - s * 2.4 * far + c * 1.6 * far, bz = ride.z - c * 2.4 * far - s * 1.6 * far; board.root.position.set(bx, groundHeight(bx, bz) + (G.reduced ? 0 : Math.sin(G.t * 2) * 0.08), bz); board.root.rotation.set(0, ride.heading, 0); board.lean(0); }
      board.update(dt, ride.speed / RIDER_H); const bodyYaw = ride.spot?.bodyYaw ?? ride.heading;
      if (fig) {
        fig.root.visible = !on && fig.loaded();
        if (!on) { const sl = groundSlope(ride.x, ride.z), slope = Math.atan(Math.hypot(sl.sx, sl.sz)), ly = bodyYaw + Math.PI; fig.drive(dt, ride.mode === 'walk' ? MOVE.walk : 0, ride.heading, RIDER_H, { idle: ride.mode !== 'walk' }); holder.position.set(ride.x, gy + 0.5 * RIDER_H * (1 - lie) + 0.34 * lie, ride.z); holder.rotation.y = ride.heading + Math.atan2(Math.sin(ly - ride.heading), Math.cos(ly - ride.heading)) * lie; holder.rotation.x = -lie * (Math.PI / 2) + lie * slope; }
      }
      // ---- camera ----
      const pull = on ? 1 : 1.18; let back = 20 * pull, up = 10 * pull, fov = 42, tx = ride.x, tz = ride.z;
      if (G.cam === 'sky') { back = 70; up = 120; tx = 0; tz = 20; fov = 42; } else if (G.cam === 'bowl') { back = 42; up = 30; tx = 0; tz = 6; fov = 44; } else if (G.cam === 'booth') { back = 25; up = 12; tx = 0; tz = 0; fov = 40; }
      const kk = 1 - Math.exp(-dt * (G.reduced ? 40 : 5)); G.cx += (tx - G.cx) * kk; G.cz += (tz - G.cz) * kk; G.cy += (gy - G.cy) * kk;
      const ap = G.cam === 'follow' && on ? Math.max(0, Math.min(1, (G.cz - 8) / 14)) : 0; // on the approach to My Hall: a raised 3/4 view with the whole stack, booth and tower top in frame
      const tp = new THREE.Vector3(G.cx - 0.3 * ap, G.cy + up + 3 * ap, G.cz + back - 2 * ap), tl = new THREE.Vector3(G.cx + 0.16 * ap, G.cy + 0.8 + 2.6 * ap, G.cz - 2 - 8 * ap); fov += 3.5 * ap;
      // at a favourite's hall the camera swings to the My Hall side and rises, so the whole place is in frame: the donut in front and its sweets building upright behind it
      world.setOshi(G.cam === 'follow' ? at : null);
      if (at && G.cam === 'follow') {
        const d = Math.hypot(ride.x - at.cx, ride.z - at.cz), t = Math.max(0, Math.min(1, (ARRIVE_VIEW - d) / 4)), oa = t * t * (3 - 2 * t), out = Math.hypot(at.cx, at.cz), ux = at.cx / out, uz = at.cz / out, hy = groundHeight(at.cx, at.cz);
        tp.lerp(new THREE.Vector3(at.cx - ux * 44, hy + 14, at.cz - uz * 44), oa); tl.lerp(new THREE.Vector3(at.cx + ux * 2, hy + 1.6, at.cz + uz * 2), oa); fov += 7 * oa;
        if (G.into) { /* in through the door: the view flies over the donut to it, the cream puff covers, then the room */ const dr = doorAt(at), e = G.enter * G.enter * (3 - 2 * G.enter); tp.lerp(new THREE.Vector3(dr.x - ux * 7, dr.y + 1.7, dr.z - uz * 7), e); tp.y += Math.sin(e * Math.PI) * 9; tl.lerp(new THREE.Vector3(dr.x, dr.y, dr.z), e); fov -= 8 * e; }
      }
      const sway = G.reduced ? 0 : Math.sin(G.t * 0.22) * 0.06, lp = LOOK.pitch + (G.reduced ? 0 : Math.sin(G.t * 0.31) * 0.025), ly = bodyYaw + sway, ex = ride.x + Math.sin(bodyYaw) * RIDER_H * 0.38, ez = ride.z + Math.cos(bodyYaw) * RIDER_H * 0.38, eye = new THREE.Vector3(ex, groundHeight(ex, ez) + 0.34 + LOOK.eye, ez), look = new THREE.Vector3(eye.x + Math.sin(ly) * Math.cos(lp) * 10, eye.y + Math.sin(lp) * 10, eye.z + Math.cos(ly) * Math.cos(lp) * 10);
      camera.position.lerpVectors(tp, eye, lieT); camera.lookAt(tl.lerp(look, lieT)); { const f = fov + (LOOK.fov - fov) * lieT; if (Math.abs(camera.fov - f) > 1e-3) { camera.fov = f; camera.updateProjectionMatrix(); } } { const dx = tl.x - camera.position.x, dz = tl.z - camera.position.z; G.yaw = Math.atan2(-dx, -dz); } camera.updateMatrixWorld(); { const db = renderer.getDrawingBufferSize(SZ); HV.set(ride.x, gy + RIDER_H * 0.7, ride.z); const d = HV.distanceTo(camera.position); HV.project(camera); LANE.value.set((HV.x * 0.5 + 0.5) * db.x, (HV.y * 0.5 + 0.5) * db.y, lieT > 0.05 || !!G.into ? 0 : ((RIDER_H * 1.25) / d) * (db.y / 2) / Math.tan((camera.fov * Math.PI) / 360), d - 1.2); }
      world.horizon.visible = G.cam !== 'sky'; world.fog.near = 48 + 90 * lieT; world.fog.far = 170 + 200 * lieT; world.update(G.t, camera); rocket.frame(dt); { const hid = rocket.riderHidden(); if (hid !== G.rkHid) { G.rkHid = hid; board.root.visible = !hid; holder.visible = !hid; } }

      // ---- cookies: round My Hall at all times, round the favourite's hall the visitor is at, over the riders; in the sky during Showtime ----
      const items: CookieItem[] = [], open = held(), gone = (id: string) => taken.current.has(id) || (!!open && open.id === id); if (at && !halls.has(at.id)) feed(at);
      if (lieT < 0.6) for (const h of at ? [at] : [MY_HALL]) halls.get(h.id)?.at.forEach((o, i) => { if (!o || gone(o.workId)) return; const q = cookieAt(h, i); items.push({ id: o.workId, genre: o.genre, x: q.x, y: q.y + cookieBob(i, G.t, G.reduced), z: q.z, size: h.kind === 'my' ? COOKIES.size : COOKIES.oshiSize }); });
      crowd.update(dt, camera, lie < 0.5, waiting?.who ?? (open ? walkers.find((w) => w.orb.workId === open.id)?.id ?? null : null)); for (const r of crowd.riders()) if (!gone(r.w.orb.workId) && !items.some((i) => i.id === r.w.orb.workId)) items.push({ id: r.w.orb.workId, genre: r.w.orb.genre, x: r.x, y: r.y + 0.5 + cookieBob(3, G.t + r.w.a0, G.reduced) * 0.4, z: r.z, size: 1.25 });
      if (G.sky && lieT > 0.5) { const now = tv.current?.now()?.workId, k = (lieT - 0.5) * 2, s = Math.sin(bodyYaw), c = Math.cos(bodyYaw); G.sky.at.forEach((o, i) => { if (!o || o.workId === now) return; const [x, y, z] = SKY_COOKIES[i]; items.push({ id: o.workId, genre: o.genre, x: eye.x - c * x + s * z, y: eye.y + y + cookieBob(i, G.t, G.reduced) * 1.3, z: eye.z + s * x + c * z, size: COOKIES.skySize * k, dumb: true }); }); }
      cookies.fill(items, camera);
      if (!ok && ready()) { ok = true; reportGlOk('venus'); p.onReady?.(); }
    };
    const ready = () => board.kind() !== 'loading' && (!!board.rider || !!p.noRider || board.kind() === 'placeholder');
    const draw = () => { renderer.render(world.scene, camera); const i = renderer.info.render; stat.calls = Math.max(stat.calls, i.calls); stat.tris = Math.max(stat.tris, i.triangles); };

    // ---- one finger, and what a tap hits (the shared order: seat, thing, door) ----
    const press = createPress(), rect = () => el.getBoundingClientRect(), V = new THREE.Vector3();
    const box = (x: number, y: number, z: number, w: number, h: number): Box | null => { const v = rect(); V.set(x, y + venusBendY(x, z), z); const d = V.distanceTo(camera.position), k = v.height / 2 / Math.tan((camera.fov * Math.PI) / 360) / d; V.project(camera); return V.z > 1 || Math.abs(V.x) > 1.1 || Math.abs(V.y) > 1.1 ? null : { x: v.left + (V.x * 0.5 + 0.5) * v.width, y: v.top + (-V.y * 0.5 + 0.5) * v.height, w: w * k, h: h * k, z: d }; };
    const hero = () => { const v = rect(); V.set(ride.x, groundHeight(ride.x, ride.z) + RIDER_H * 0.5, ride.z).project(camera); return { x: v.left + (V.x * 0.5 + 0.5) * v.width, y: v.top + (-V.y * 0.5 + 0.5) * v.height }; };
    const doorAt = (h: Hall) => { if (h.kind === 'my') return { x: HOUSE.door.x, y: MY_HALL.lift + 1.5, z: HOUSE.door.z }; const l = Math.hypot(h.cx, h.cz), x = h.cx * (1 + (SWEETS_OUT - 6.2) / l), z = h.cz * (1 + (SWEETS_OUT - 6.2) / l); return { x, y: groundHeight(x, z) + 1.7, z }; };
    /** the halls whose door and seat can be tapped: the one the visitor is at, else My Hall and the favourites' halls near enough to see them */
    const near = (): Hall[] => { const a = here(); return a ? [a] : ALL_HALLS.filter((h) => h.kind === 'my' || Math.hypot(ride.x - h.cx, ride.z - h.cz) < 44); };
    const doorBoxes = () => near().flatMap((h) => { const d = doorAt(h), b = box(d.x, d.y, d.z, 2.6, 3.4); return b ? [{ id: h.id, ...b }] : []; }), seatBoxes = () => near().flatMap((h) => { const b = h.kind === 'my' ? box(0.4, MY_HALL.lift + 0.7, 5.4, 7.6, 2.6) : box(h.cx, groundHeight(h.cx, h.cz) + 0.9, h.cz, 7.5, 2.6); return b && b.w > 30 ? [{ id: h.id, ...b }] : []; });
    const meet = (id: string) => {
      const all = [...halls.values()].flatMap((s) => s.at), o = all.find((x) => x?.workId === id), a = here(), who = walkers.find((w) => w.orb.workId === id) ?? null, carried = !!who && !(a ? halls.get(a.id) : halls.get('my'))?.at.some((x) => x?.workId === id), orb = o ?? who?.orb; if (!orb) return; const c = held(); if (c?.id === id) { ctl.current.tap(); return; } void p.source.seen(id, 'picked');
      if (ride.mode !== 'ride' || (a && !carried)) { meetNow(orb); return; } forget(); waiting = { orb, who: carried ? who!.id : null }; if (carried) { setTarget(ride, ride.x, ride.z, true); return; }
      const g = underCookie(halls.get('my')!.at.findIndex((x) => x?.workId === id)); setTarget(ride, g.x, g.z, true);
    };
    const knock = (id: string) => { if (G.into) return; forget(); goTo(ride, { kind: 'door', hall: id }, world.stage); };
    const sit = (id: string) => { const h = hallById(id)!, s = halls.get(id); if (!s) feed(h); const go = (w: RadioOrb[]) => { if (dead || ride.mode === 'lie') return; const works: ShowPool<RadioOrb> = h.kind === 'oshi' ? { oshi: w } : { friends: w.filter((o) => o.source === 'friend'), oshi: w.filter((o) => o.source !== 'friend') }; if (!seatsRef.current.sit(works, h.genre ? `${genreOf(h.genre)!.word}のホール` : undefined)) return; forget(); pool = { hall: h, works }; goTo(ride, { kind: 'seat', hall: id }); }; if (s) go(seated(s)); else void p.source.next(h.genre, 12).then(go).catch(() => go([])); };
    const pick = (x: number, y: number) => { if (rocket.busy() || G.into || ride.mode === 'lie' || ride.mode === 'enter') return; const hit = tapHit({ seats: seatBoxes(), things: cookies.boxes(camera, rect()), doors: doorBoxes() }, x, y); if (hit?.kind === 'seat') sit(hit.id); else if (hit?.kind === 'thing') meet(hit.id); else if (hit?.kind === 'door') knock(hit.id); };
    const pd = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('[data-ui]')) press.down(e.pointerId, e.clientX, e.clientY, performance.now()); }, pm = (e: PointerEvent) => press.move(e.pointerId, e.clientX, e.clientY), pu = (e: PointerEvent) => { if (press.up(e.pointerId, e.clientX, e.clientY, performance.now(), e.type !== 'pointerup')) pick(e.clientX, e.clientY); }, no = (e: TouchEvent) => e.preventDefault();
    el.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu); el.addEventListener('touchmove', no, { passive: false }); el.style.overscrollBehavior = 'none';
    // keys: the shared focus ring goes round the cookies and the doors
    view.current = { frames: () => cookies.boxes(camera, rect()).map((b) => ({ id: b.id, x: b.x, y: b.y, d: Math.max(46, b.w) })), doors: () => doorBoxes().map((b) => { const h = hallById(b.id)!; return { uid: h.id, kind: h.kind, x: b.x, y: b.y, w: b.w, h: b.h, dist: Math.hypot(ride.x - h.cx, ride.z - h.cz) }; }) };
    const onFrame = (e: Event) => { const id = (e as CustomEvent<{ id: number | string }>).detail?.id; if (typeof id === 'string') meet(id); }, onDoorKey = (e: Event) => { const id = (e as CustomEvent<{ uid: number | string }>).detail?.uid; if (typeof id === 'string' && hallById(id)) knock(id); }; window.addEventListener('meadow:frameTap', onFrame); window.addEventListener('meadow:doorTap', onDoorKey);
    if (p.anchorRef) p.anchorRef.current = () => { if (lying || ride.lieK > 0.2 || rocket.riderHidden()) return null; const v = rect(), y = groundHeight(ride.x, ride.z), a = new THREE.Vector3(ride.x, y + RIDER_H * 0.7, ride.z).project(camera), h = new THREE.Vector3(ride.x, y + RIDER_H * 1.7, ride.z).project(camera); return { x: v.left + (a.x * 0.5 + 0.5) * v.width, y: v.top + (-a.y * 0.5 + 0.5) * v.height, h: Math.abs(h.y - a.y) * 0.5 * v.height * 1.3 }; };
    const ride0 = (x: number, z: number) => { if (ride.mode === 'ride') setTarget(ride, x, z, true); else standUp(ride, { x, z }); };
    api.current = {
      up: () => { setSitting(null); tv.current = null; standUp(ride); }, home: () => { forget(); ride0(START.x, START.z); },
      map: () => ({ radius: EDGE + 6, me: { x: ride.x, z: ride.z }, places: ALL_HALLS.map((h) => ({ x: h.cx, z: h.cz, colour: genreOf(h.genre ?? '')?.hex ?? '#e98fa8', my: h.kind === 'my' })), things: [...(halls.get('my')?.at ?? []).flatMap((o, i) => (o && !taken.current.has(o.workId) ? [cookieAt(MY_HALL, i)] : [])), ...walkers.map((w) => walkerPos(w, 0))].map((q) => ({ x: q.x, z: q.z, colour: '#a5744f' })) }),
    };

    let prev = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now; tick(dt); draw(); };
    if (!p.manual) raf = requestAnimationFrame(loop); else { tick(1 / 60); draw(); }
    const w = window as unknown as Record<string, unknown>; if (p.manual) { w.__venusScene = world.scene; w.__venusCamera = camera; w.__venusRocket = { busy: () => rocket.busy(), state: () => rocket.state() }; w.__venusShot = (x: number, y: number, z: number, lx: number, ly: number, lz: number, f: number) => { camera.position.set(x, y, z); camera.fov = f; camera.updateProjectionMatrix(); camera.lookAt(lx, ly, lz); draw(); }; }
    const q: VenusApi = {
      step(sec, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n; i++) tick(1 / hz); draw(); },
      state: () => ({ mode: ride.mode, hall: ride.hall, at: here()?.id ?? null, x: ride.x, z: ride.z, heading: ride.heading, speed: ride.speed, moving: !!ride.target || ride.speed > 0.05, boardK: ride.boardK, lieK: ride.lieK, goal: ride.goal, into: G.into?.id ?? null, cookies: cookies.boxes(camera, rect()).map((b) => [b.id, Math.round(b.x), Math.round(b.y), Math.round(b.w)]), doors: doorBoxes().map((b) => [b.id, Math.round(b.x), Math.round(b.y)]), seats: seatBoxes().map((b) => [b.id, Math.round(b.x), Math.round(b.y), Math.round(b.w)]), crowd: crowd.riders().map((r) => { const b = box(r.x, r.y - 2.4, r.z, 3, 3); return [r.w.name, r.w.orb.workId, b && Math.round(b.x), b && Math.round(b.y)]; }), card: held() ? { id: held()!.id, phase: held()!.phase } : null, kept: [...taken.current], riderReady: !!board.rider || !!p.noRider, board: board.kind(), fig: !!fig?.loaded(), tier: venusTier(), stage: world.stage, lying, glasses: board.hasGlasses() }),
      stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, maxCalls: stat.calls, maxTris: stat.tris, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }),
      parts: () => { const o: Record<string, number> = {}; world.scene.traverseVisible((x) => { const m = x as THREE.Mesh; if (!m.isMesh) return; const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3, key = m.name || m.parent?.name || m.type; o[key] = (o[key] ?? 0) + Math.round(n * (m instanceof THREE.InstancedMesh ? m.count : 1)); }); return o; },
      go: (x, z) => setTarget(ride, x, z), tp: (x, z, h) => { Object.assign(ride, createRide(x, z, h ?? ride.heading)); G.cx = x; G.cz = z; G.cy = groundHeight(x, z); }, seat: (id = 'my') => { const h = hallById(id)!; waitAt(ride, h); sit(id); }, door: (id = 'my') => { knock(id); return !!ride.goal; }, stand: () => api.current?.up(), cam: (k) => { G.cam = k; }, stage: (n) => world.setStage(n),
    };
    w.__venus = q;
    return () => { dead = true; api.current = null; view.current = null; onKept.current = null; window.removeEventListener('meadow:frameTap', onFrame); window.removeEventListener('meadow:doorTap', onDoorKey); rocket.dispose(); cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('touchmove', no); el.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu); board.dispose(); fig?.dispose(); cookies.dispose(); crowd.dispose(); world.dispose(); renderer.dispose(); cv.remove(); if (p.anchorRef) p.anchorRef.current = null; if (w.__venus === q) delete w.__venus; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={host} data-testid="venus-play" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', background: '#eedcf3', fontFamily: FONT, userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: 0.09, mixBlendMode: 'multiply', backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.55  0 0 0 0 0.45  0 0 0 0 0.6  0 0 0 0.9 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")` }} />
      {p.onExit && <button data-ui style={{ position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', padding: '6px 16px', border: `2px solid ${LINE}`, background: 'rgba(255,250,254,0.95)', color: INK, borderRadius: 999, fontWeight: 700, fontSize: 16 }} onClick={p.onExit} aria-label="もどる">‹</button>}
      {down || sitting ? null : <PlazaHud pouch={card.pouch} onRocket={() => setJump(true)} onHome={() => (p.visit?.at ? p.visit.home() : api.current?.home())} map={() => api.current?.map() ?? null} paper="#fffaf2" ink={INK} shade="#e5d4f0" ground="#f7e3ee" outside="#e6d8f5" />}
      {sitting ? null : <PlazaCard planet="venus" card={card} read={readOrb} visit={p.visit} face={(o) => p.face(o.author.userId)} paper="rgba(255,250,254,0.97)" ink={INK} edge={LINE} font={FONT}>{(o) => <div style={{ height: 92, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}><Cookie genre={o.genre} size={76} spin /><span style={{ fontSize: 12, opacity: 0.75 }}>{genreOf(o.genre)?.word ?? ''}</span></div>}</PlazaCard>}
      {sitting ? null : <MeadowFocus view={view} />}
      {seats.note}
      {sitting ? <VenusShow pool={sitting} bind={(s) => { tv.current = s; }} onKeep={keep} onMaker={p.visit ? (o) => { p.visit!.tapMaker(o.author.userId, 'gone'); } : undefined} onOut={() => api.current?.up()} /> : null}
      {jump ? <PlanetJump id="moon" mode="trial" compact rocket={{ here: 'venus', onGo: (d) => { setJump(false); const m = api.current?.map().me; if (m) rocketRef.current?.depart(d, m); } }} onClose={() => setJump(false)} /> : null}
      <div ref={puffEl} aria-hidden data-testid="enter-puff" style={{ position: 'absolute', zIndex: 28 /* over the followers (26) */, left: '50%', top: '46%', width: '150vmax', height: '150vmax', marginLeft: '-75vmax', marginTop: '-75vmax', borderRadius: '50%', background: 'radial-gradient(circle, #fffaf2 0%, #fff0f4 38%, rgba(255,240,246,0.97) 62%, rgba(255,240,246,0) 72%)', opacity: 0, transform: 'scale(0.25)', pointerEvents: 'none' }} />
    </div>
  );
}
