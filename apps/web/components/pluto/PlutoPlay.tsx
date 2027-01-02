'use client';
// My Pluto outside: ride the penguin over the round snow planet, meet the floating books, sit on a bench (Showtime), go into My Library or an oshi library (the inside is PlutoInterior; this scene stays alive behind it, `paused`).
// What a finger, a tap, a card, a visit, a seat and the rocket do is the shared plaza layer (lib/planet/plaza, components/planet/plaza); here is only Pluto's own world. ?manual=1 hands the clock to window.__pluto.step (QA).
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import type { AvatarSpec } from '@/lib/avatar/spec';
import { ALL_SITES, FURNITURE_AT, LIBRARY, MOVE, MY_SITE, OSHI_RING_R, OSHI_SITES, RIDER_H, ROCKET_SITE, SEATS, START, genreOf, siteById } from '@/lib/pluto/config';
import { groundHeight } from '@/lib/pluto/terrain';
import { createRide, dashTo, dashToSpot, leave, parkOf, setTarget, standAt, stepRide, type Mode } from '@/lib/pluto/ride';
import { meetSpot, placeAround, placeBeside, type Floating } from '@/lib/pluto/around';
import { tasteOf } from '@/lib/pluto/reader';
import { readBook, type PlutoBook, type PlutoSource } from '@/lib/pluto/types';
import { plutoTierSettings } from '@/lib/pluto/tier';
import { PlazaCard } from '@/components/planet/plaza/PlazaCard';
import { PlazaHud, type MapView } from '@/components/planet/plaza/PlazaHud';
import { useSeats } from '@/components/planet/plaza/PlazaShow';
import { createPlazaRocket, type PlazaRocket } from '@/components/planet/plaza/rocket';
import { MeadowFocus, type FocusView } from '@/components/meadow/cutin/MeadowFocus';
import { PlanetJump } from '@/components/moon3d/PlanetJump';
import { mountPlanetFurniture } from '@/components/planet/planetFurniture';
import { slotOf } from '@/lib/moon3d/planetFurniture';
import { createAnimalFig, HERO_FIG_H } from '@/components/moon3d/animalHero';
import { createPress, steerTarget, tapHit, type Box } from '@/lib/planet/plaza/press';
import type { ShowPool } from '@/lib/planet/plaza/show';
import { usePlazaCard } from '@/lib/planet/plaza/usePlazaCard';
import type { PlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import { useKeySteer, type SteerInput } from '@/lib/input/parity';
import { PLUTO_K } from '@/lib/planet/sphereGround';
import { reportGlOk } from '@/lib/gl/report';
import { bendRigid } from './rigid';
import { createWorld, FLOAT_H } from './world';
import { loadPenguinBati } from './penguin';
import { BookShow } from './BookShow';
import { SnowCover } from './SnowCover';
import { BookArt, EDGE, FONT, INK, PAPER, floatCell } from './book';

export type Anchor = MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
export type PlutoPlayProps = {
  source: PlutoSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; stage?: number;
  /** at a place from the first picture on: 'my' or 'oshi-...' (coming out of its door) */ at?: string | null; reducedMotion?: boolean; noRider?: boolean;
  /** somebody is inside: nothing moves and nothing is drawn here */ paused?: boolean;
  /** through a door: 'my' or 'oshi-...' */ onEnter?: (site: string) => void; /** sitting on a bench or not (the followers step aside) */ onSit?: (on: boolean) => void; /** the first complete picture is there */ onReady?: () => void; onExit?: () => void;
  visit?: PlazaVisit; face?: (b: PlutoBook) => AvatarSpec | null; anchorRef?: Anchor;
};
export type PlutoApi = {
  step(sec: number, hz?: number): void; state(): Record<string, unknown>; stats(): Record<string, unknown>; go(x: number, z: number): void; tp(x: number, z: number, heading?: number): void; enter(id?: string): void; leave(): void; stage(n: number): void;
  /** a tap on a door, a bench, a floating book (by its place in the list) */ door(id?: string): boolean; seat(id?: string): void; tapBook(i: number): string; parts(): Record<string, number>;
};
/** the follow camera (never turns, no shake): riding, standing at an oshi library, sitting on a bench. `up` / `back` from the focus, looking at `aimY` above the ground `aimZ` behind it. lib/planet/feel.ts has the targets */
type Cam = { up: number; back: number; aimY: number; aimZ: number };
const RIDE: Cam = { up: 9, back: 12.4, aimY: 3.2, aimZ: 6 }, PLACE: Cam = { up: 6.6, back: 12.6, aimY: 2.2, aimZ: 6 }, SIT: Cam = { up: 5.2, back: 10.6, aimY: 5.6, aimZ: 6 };
/** QA: ?cam=up,back,aimY,aimZ,fov changes the riding camera (an empty field keeps its number) */
const FOV = (() => { let fov = 64; const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('cam'); if (q) { const v = q.split(','); (['up', 'back', 'aimY', 'aimZ'] as const).forEach((k, i) => { if (v[i] && Number.isFinite(Number(v[i]))) RIDE[k] = Number(v[i]); }); if (Number(v[4])) fov = Number(v[4]); } return fov; })();
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** height of a bench's snowy seat */
const SEAT_Y = 0.96;
const DOOR_MS = 520, FIRST_MS = 14;

export function PlutoPlay(p: PlutoPlayProps) {
  const host = useRef<HTMLDivElement>(null), P = useRef(p); P.current = p; const [shown, setShown] = useState(false), [puff, setPuff] = useState<{ x: number; y: number; out: boolean } | null>(null), [sit, setSit] = useState<{ pool: ShowPool<PlutoBook>; down: boolean } | null>(null), [jump, setJump] = useState(false), [away, setAway] = useState(false);
  const taken = useRef(new Set<string>()), keep = (b: PlutoBook) => { taken.current.add(b.id); void p.source.keep(b.id); }, card = usePlazaCard<PlutoBook>({ planet: 'pluto', read: readBook, onKeep: keep }), ctl = useRef(card); ctl.current = card;
  const seats = useSeats<PlutoBook>(readBook), seatsRef = useRef(seats); seatsRef.current = seats; const keys = useRef<SteerInput>({ hold: false, dx: 0, dz: 0, amt: 0 }), view = useRef<FocusView | null>(null); useKeySteer(keys, !sit && !p.paused && !puff);
  const api = useRef<{ home(): void; map(): MapView; up(): void; back(): void; rocket: PlazaRocket; from(): { x: number; z: number } } | null>(null);
  useEffect(() => { P.current.onSit?.(!!sit); }, [!!sit]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!p.paused) api.current?.back(); }, [p.paused]);
  useEffect(() => {
    const el = host.current!, S = plutoTierSettings(); let dead = false, raf = 0;
    const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); r.setPixelRatio(Math.min(window.devicePixelRatio || 1, S.maxDpr)); const cv = r.domElement; el.prepend(cv); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const world = createWorld({ stage: p.stage ?? 8 }), cam = new THREE.PerspectiveCamera(FOV, 0.46, 0.3, 1800), calm = !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const penguin = loadPenguinBati(p.avatar.animal, p.avatar.colour, p.avatar.look ?? null, !!p.noRider); world.scene.add(penguin.root);
    const fig = p.noRider ? null : createAnimalFig({ animal: p.avatar.animal, colour: p.avatar.colour, look: p.avatar.look ?? 'normal' }), holder = new THREE.Group(); world.scene.add(holder); if (fig) { fig.root.scale.setScalar(RIDER_H / HERO_FIG_H); fig.root.visible = false; holder.add(fig.root); }
    let around: PlutoBook[] = [], fed = false; const beside: Record<string, PlutoBook[]> = {}; void Promise.all([p.source.around(S.books).then((b) => { around = b; }), ...OSHI_SITES.map((s) => p.source.shelf(s.genre!, 3).then((b) => { beside[s.id] = b; }))]).catch(() => undefined).then(() => { fed = true; });
    const ride = createRide(START.x, START.z, START.heading); if (p.at && siteById(p.at)) standAt(ride, p.at);
    const G = { t: 0, x: ride.x, z: ride.z, y: groundHeight(ride.x, ride.z), c: { ...RIDE }, w: p.at && p.at !== 'my' ? 1 : 0, sw: 0, mode: ride.mode as Mode, entering: false, wantIn: null as string | null, meet: null as PlutoBook | null, met: null as { x: number; z: number } | null, pool: null as ShowPool<PlutoBook> | null, seated: false, stale: false, steering: false, floats: [] as (Floating & { site: string | null })[], stage: p.stage ?? 8, first: 0, shown: false, hid: false, c2: null as { x: number; z: number } | null, c3: null as { x: number; z: number } | null };
    const stat = { calls: 0, tris: 0 }; for (const s of OSHI_SITES) beside[s.id] = [];
    // the member's Moon furniture stands left of the steps, on the snow; its slot (lib/moon3d/planetFurniture.ts) is in the units of a 2.9 tall animal
    const slot = slotOf('pluto'), furn = mountPlanetFurniture({ scene: world.scene, planet: 'pluto', released: () => true, material: () => bendRigid(new THREE.MeshLambertMaterial({ vertexColors: true }), 'pl-furn') }), fk = RIDER_H / 2.9; furn.group.scale.setScalar(fk); if (slot) furn.group.position.set(FURNITURE_AT.x - slot.x * fk, groundHeight(FURNITURE_AT.x, FURNITURE_AT.z), FURNITURE_AT.z - slot.z * fk); furn.group.visible = !p.visit?.at;
    const rocket = createPlazaRocket({ planet: 'pluto', scene: world.scene, camera: cam, renderer: r, figH: RIDER_H, site: ROCKET_SITE, spec: { animal: p.avatar.animal, colour: p.avatar.colour, look: p.avatar.look ?? null }, reduced: calm, stay: !!p.manual, place: (x, z) => { ride.x = x; ride.z = z; } }), pad = world.scene.getObjectByName('plazaRocket')!;
    const size = () => { const b = el.getBoundingClientRect(), w = Math.max(1, b.width), h = Math.max(1, b.height); r.setSize(w, h, false); cam.aspect = w / h; /* wider screens keep the phone's width of view */ cam.fov = Math.min(FOV, (2 * Math.atan((Math.tan((FOV * Math.PI) / 360) * 0.462) / Math.max(0.3, w / h)) * 180) / Math.PI * 1.15); cam.updateProjectionMatrix(); }; size(); const ro = new ResizeObserver(size); ro.observe(el);
    const drop = (x: number, z: number) => PLUTO_K * ((x - G.x) ** 2 + (z - G.z) ** 2), v = new THREE.Vector3();
    /** a point of the world on the screen (client px), z = its distance from the camera */
    const scr = (x: number, y: number, z: number): { x: number; y: number; z: number; k: number } => { const b = el.getBoundingClientRect(); v.set(x, y + groundHeight(x, z) - drop(x, z), z); const d = cam.position.distanceTo(v); v.project(cam); return { x: b.left + (v.x * 0.5 + 0.5) * b.width, y: b.top + (-v.y * 0.5 + 0.5) * b.height, z: v.z < 1 && z < cam.position.z - 1 ? d : Infinity, k: b.height / 2 / Math.tan((cam.fov * Math.PI) / 360) / Math.max(1, d) }; };
    const held = () => ctl.current.card(), away = () => { ctl.current.leave(); G.meet = null; G.met = null; };
    const busy = () => G.entering || rocket.busy() || ride.mode === 'sit' || !!P.current.paused;

    const control = () => {
      const s = keys.current.hold || !press.active() ? keys.current : press.steer(performance.now(), scr(ride.x, RIDER_H * 0.5, ride.z)); if (!s.hold) { G.stale = false; if (G.steering) { G.steering = false; if (!ride.dash) ride.target = null; } return; }
      if (s.amt <= 0 || busy() || G.stale) return; if (ride.mode === 'nook' || ride.mode === 'door') { leave(ride); away(); return; } if (ride.mode !== 'ride') return;
      const g = steerTarget(ride, s, 9); if (!g) return; const l = Math.hypot(g.x, g.z), q = Math.min(1, (OSHI_RING_R + 20) / Math.max(1, l)); G.wantIn = null; G.pool = null; G.meet = null; setTarget(ride, g.x * q, g.z * q); G.steering = true;
    };
    const tick = (dt: number) => {
      if (P.current.paused) return; G.t += dt; const ready = world.ready() && fed && (!!p.noRider || (!!penguin.rider && !!fig?.loaded())); if (!G.shown && (ready || G.t > FIRST_MS)) { G.first++; if (G.first > 2) { G.shown = true; setShown(true); reportGlOk('pluto'); P.current.onReady?.(); } }
      if (!rocket.busy()) { control(); stepRide(ride, dt, { stage: G.stage, reduced: calm }); }
      if (G.mode !== ride.mode) {
        G.mode = ride.mode; if (ride.mode !== 'ride') G.stale = G.steering; if (ride.mode === 'mount') away();
        if (ride.mode === 'door') enter('my'); if (ride.mode === 'nook' && G.wantIn === ride.site) enter(ride.site!); if (ride.mode === 'sit') { if (G.pool) setSit({ pool: G.pool, down: true }); else leave(ride); G.pool = null; } if (ride.mode === 'nook') G.wantIn = null;
      }
      if (G.meet && ride.mode === 'ride' && !ride.target) { const b = G.meet; G.meet = null; G.met = { x: ride.x, z: ride.z }; ctl.current.open(b); } if (G.met && Math.hypot(ride.x - G.met.x, ride.z - G.met.z) > 7) away();
      const on = ride.mode === 'ride', gy = groundHeight(ride.x, ride.z), hid = rocket.riderHidden(); if (hid !== G.hid) { G.hid = hid; setAway(hid); } penguin.root.visible = !hid; penguin.setRidden(on, ride.sledK); penguin.update(dt); const at = on ? ride : ride.park ?? ride; penguin.lean(on ? Math.max(-1, Math.min(1, -ride.yawRate / 0.9)) * 0.1 : 0); penguin.root.position.set(at.x, groundHeight(at.x, at.z), at.z); penguin.root.rotation.y = at.heading; const sitting = ride.mode === 'sit'; penguin.sitAt(sitting ? { x: ride.x, y: gy + SEAT_Y, z: ride.z + 0.35, yaw: 0 } : null, { x: at.x, y: groundHeight(at.x, at.z), z: at.z, yaw: at.heading });
      if (fig) { fig.root.visible = fig.loaded() && !on && !hid && !sitting; fig.drive(dt, ride.mode === 'walk' || ride.mode === 'mount' ? ride.speed : 0, ride.heading, RIDER_H, { idle: ride.mode !== 'walk' && ride.mode !== 'mount' }); holder.position.set(ride.x, gy, ride.z); holder.rotation.y = ride.heading; }
      G.floats = [...(Math.hypot(G.x - MY_SITE.cx, G.z - MY_SITE.cz) > 44 ? [] : placeAround(around.filter((b) => !taken.current.has(b.id)), G.t, S.books, calm)).map((f) => ({ ...f, site: null })), ...OSHI_SITES.flatMap((s) => (Math.hypot(s.cx - G.x, s.cz - G.z) < 70 ? placeBeside(s, beside[s.id].filter((b) => !taken.current.has(b.id)), G.t, 3, calm).map((f) => ({ ...f, site: s.id, y: f.y + groundHeight(s.cx, s.cz) })) : []))].filter((f) => held()?.id !== f.book.id);
      // the camera glides from behind the rider to the picture of the place: it starts well before the rider is there, so the house is never seen from above
      const s = siteById(ride.mode === 'ride' ? (ride.seat ? null : ride.into) : ride.seat ? null : ride.site), house = s?.kind === 'oshi' && ride.mode !== 'mount' ? s : null, park = house ? parkOf(house) : null, near = park ? (ride.mode === 'ride' ? 1 - smooth(4, 21, Math.hypot(park.x - ride.x, park.z - ride.z)) : 1) : 0, bench = ride.mode === 'sit' || (ride.seat && ride.mode === 'walk') ? SEATS.find((q) => q.site === ride.site) ?? null : null;
      const fast = calm ? 30 : 1, e = (rate: number) => 1 - Math.exp(-dt * rate * fast); G.w += (near - G.w) * e(3.2); G.sw += ((bench ? 1 : 0) - G.sw) * e(3); if (house) G.c2 = { x: house.cx + 0.1, z: house.cz + 3.7 }; if (bench) G.c3 = { x: bench.x + (ride.x - bench.x) * 0.5, z: bench.z };
      let fx = ride.x, fz = ride.z; if (G.c2) { fx = mix(fx, G.c2.x, G.w); fz = mix(fz, G.c2.z, G.w); } if (G.c3) { fx = mix(fx, G.c3.x, G.sw); fz = mix(fz, G.c3.z, G.sw); } const k = e(ride.mode === 'ride' ? 4 + Math.max(0, ride.speed - MOVE.cruise) * 0.6 : 4); /* the rider never leaves the picture */ const room = Math.max(6, G.z + G.c.back - ride.z) * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * 0.62; fx = Math.max(ride.x - room, Math.min(ride.x + room, fx)); G.x += (fx - G.x) * k; G.x = Math.max(ride.x - room * 1.12, Math.min(ride.x + room * 1.12, G.x)); G.z += (fz - G.z) * k; G.y += (groundHeight(G.x, G.z) * 0.6 - G.y) * k;
      for (const q of ['up', 'back', 'aimY', 'aimZ'] as const) G.c[q] = mix(mix(RIDE[q], PLACE[q], G.w), SIT[q], G.sw);
      cam.position.set(G.x, G.y + G.c.up, G.z + G.c.back); cam.lookAt(G.x, G.y + G.c.aimY, G.z - G.c.aimZ); cam.updateMatrixWorld();
      world.setFloating(G.floats, cam.position); world.update(G.t, dt, cam, calm, { x: G.x, z: G.z }, [0, 0.35, 0.7].slice(0, on && ride.speed > 1 ? 3 : 1).map((a) => ({ x: ride.x + Math.sin(ride.heading) * ride.speed * a, z: ride.z + Math.cos(ride.heading) * ride.speed * a })), house ? { x: house.cx, z: house.cz } : null);
      { const q = rocket.state().departure ? ride : ROCKET_SITE; pad.position.y = groundHeight(q.x, q.z) - drop(q.x, q.z); } if (G.shown) rocket.frame(dt);
    };
    const draw = () => { if (P.current.paused) return; r.render(world.scene, cam); stat.calls = Math.max(stat.calls, r.info.render.calls); stat.tris = Math.max(stat.tris, r.info.render.triangles); };

    /** through a door: a puff of snow grows from it, then the host shows the inside */
    const enter = (id: string) => { const s = siteById(id); if (!s || G.entering) return; G.entering = true; away(); const q = s.kind === 'my' ? scr(s.cx, 1.4, s.cz + LIBRARY.door.z) : scr(s.cx, 1.2, s.cz + 2.4), b = el.getBoundingClientRect(); setPuff({ x: q.x - b.left, y: q.y - b.top, out: false }); window.setTimeout(() => { if (!dead) P.current.onEnter?.(id); }, calm ? 160 : DOOR_MS); };
    const press = createPress();
    const thingBoxes = (): (Box & { id: string })[] => G.floats.flatMap((f) => { const q = scr(f.x, f.y - groundHeight(f.x, f.z) + FLOAT_H * 0.4, f.z); return Number.isFinite(q.z) ? [{ id: f.book.id, x: q.x, y: q.y, z: q.z, w: q.k * FLOAT_H * 0.6 * (f.scale ?? 1), h: q.k * FLOAT_H * 0.75 * (f.scale ?? 1) }] : []; });
    const doorBoxes = (): (Box & { id: string })[] => ALL_SITES.flatMap((s) => { const my = s.kind === 'my', q = scr(s.cx, my ? 6 : 2.8, s.cz + 1); return Number.isFinite(q.z) ? [{ id: s.id, x: q.x, y: q.y, z: q.z, w: q.k * (my ? 9 : 5.8), h: q.k * (my ? 12 : 5.6) }] : []; });
    const seatBoxes = (): (Box & { id: string })[] => SEATS.flatMap((s) => { const q = scr(s.x, 0.9, s.z); return Number.isFinite(q.z) && q.k > 9 ? [{ id: s.id, x: q.x, y: q.y, z: q.z, w: q.k * 2.4, h: q.k * 1.9 }] : []; });
    const meet = (id: string) => { const f = G.floats.find((q) => q.book.id === id); if (!f || busy()) return; if (held()) away(); G.wantIn = null; G.pool = null; if (f.site && f.site === ride.site && ride.mode === 'nook') { G.met = { x: ride.x, z: ride.z }; ctl.current.open(f.book); return; } const h = siteById(f.site), q = meetSpot(f, h); G.meet = f.book; dashToSpot(ride, q.x, q.z); G.mode = 'ride'; };
    const knock = (id: string) => { if (busy()) return; away(); G.pool = null; if (ride.site === id && (ride.mode === 'nook' || ride.mode === 'door')) { enter(id); return; } if (dashTo(ride, id)) { G.wantIn = id; G.mode = 'ride'; } };
    const sitDown = async (id: string) => { const s = SEATS.find((q) => q.id === id), h = siteById(s?.site ?? null); if (!h || busy()) return; const g = h.genre, w = (g ? await p.source.shelf(g, 12).catch(() => []) : await p.source.around(14).catch(() => [])).filter((b) => !taken.current.has(b.id)); if (dead || busy()) return; const pool = seatsRef.current.sit(g ? { oshi: w } : { friends: w }, g ? `${genreOf(g)!.word}の図書館` : undefined); if (!pool) return; away(); G.wantIn = null; dashTo(ride, h.id, true); G.mode = 'ride'; G.pool = pool; };
    const pick = (x: number, y: number) => { const h = tapHit({ seats: seatBoxes(), things: thingBoxes(), doors: doorBoxes() }, x, y); if (h?.kind === 'seat') void sitDown(h.id); else if (h?.kind === 'thing') meet(h.id); else if (h?.kind === 'door') knock(h.id); };
    const pd = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('[data-ui]') && !busy()) press.down(e.pointerId, e.clientX, e.clientY, performance.now()); }, pm = (e: PointerEvent) => press.move(e.pointerId, e.clientX, e.clientY), pu = (e: PointerEvent) => { if (press.up(e.pointerId, e.clientX, e.clientY, performance.now(), e.type !== 'pointerup') && !busy()) pick(e.clientX, e.clientY); }, no = (e: TouchEvent) => e.preventDefault();
    el.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu); el.addEventListener('touchmove', no, { passive: false });
    view.current = { frames: () => thingBoxes().map((b) => ({ id: b.id, x: b.x, y: b.y, d: Math.max(46, b.w) })), doors: () => doorBoxes().map((b) => { const s = siteById(b.id)!; return { uid: s.id, kind: s.kind, x: b.x, y: b.y, w: b.w, h: b.h, dist: Math.hypot(ride.x - s.cx, ride.z - s.cz) }; }) };
    const fk2 = (e: Event) => { const id = (e as CustomEvent<{ id: number | string }>).detail?.id; if (typeof id === 'string') meet(id); }, dk = (e: Event) => { const id = (e as CustomEvent<{ uid: number | string }>).detail?.uid; if (typeof id === 'string' && siteById(id)) knock(id); }; window.addEventListener('meadow:frameTap', fk2); window.addEventListener('meadow:doorTap', dk);
    if (p.anchorRef) p.anchorRef.current = () => { if (G.seated) return null; const a = scr(ride.x, RIDER_H * 0.6, ride.z), h = scr(ride.x, RIDER_H * 1.6, ride.z); return { x: a.x, y: a.y, h: Math.abs(a.y - h.y) }; };
    api.current = {
      home: () => { if (busy()) return; away(); G.wantIn = null; G.pool = null; dashToSpot(ride, START.x, START.z); ride.top = Math.max(ride.top, 16); G.mode = 'ride'; }, map: () => ({ radius: OSHI_RING_R + 14, me: { x: ride.x, z: ride.z }, places: ALL_SITES.map((q) => ({ x: q.cx, z: q.cz, colour: q.genre ? genreOf(q.genre)?.hex ?? '#b9a6dd' : '#f0a8bd', my: q.kind === 'my' })), things: G.floats.filter((f) => !f.site).map((f) => ({ x: f.x, z: f.z, colour: '#ffffff' })) }),
      up: () => { setSit(null); leave(ride); }, rocket, from: () => ({ x: ride.x, z: ride.z }),
      back: () => { G.entering = false; prev = performance.now(); setPuff((q) => (q ? { ...q, out: true } : null)); window.setTimeout(() => setPuff((q) => (q?.out ? null : q)), 480); if (p.manual && G.shown) { tick(0); draw(); } },
    };
    let prev = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now; tick(dt); draw(); }; if (p.manual) { tick(1 / 60); draw(); } else raf = requestAnimationFrame(loop);
    const W = window as unknown as { __pluto?: PlutoApi; __plutoScene?: THREE.Scene }; if (p.manual) W.__plutoScene = world.scene;
    const q: PlutoApi = {
      step(sec, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n; i++) tick(1 / hz); draw(); },
      state: () => ({ mode: ride.mode, site: ride.site, x: ride.x, z: ride.z, heading: ride.heading, speed: ride.speed, card: held()?.id ?? null, phase: held()?.phase ?? null, taken: taken.current.size, stage: world.stage, shown: G.shown, riderReady: G.shown, rocket: rocket.state(), floats: thingBoxes().map((b) => [b.id, Math.round(b.x), Math.round(b.y)]), doors: doorBoxes().map((b) => [b.id, Math.round(b.x), Math.round(b.y), Math.round(b.w)]), seats: seatBoxes().map((b) => [b.id, Math.round(b.x), Math.round(b.y)]), cam: cam.position.toArray().map((n) => +n.toFixed(2)) }),
      stats: () => ({ calls: r.info.render.calls, tris: r.info.render.triangles, maxCalls: stat.calls, maxTris: stat.tris, world: world.tris(), penguin: penguin.tris(), rider: fig ? Math.round(fig.tris()) : 0, furniture: furn.theme(), tier: world.tier, ...world.info(), textures: r.info.memory.textures }),
      go: (x, z) => setTarget(ride, x, z), tp: (x, z, h) => { Object.assign(ride, createRide(x, z, h ?? ride.heading)); G.mode = 'ride'; G.x = x; G.z = z; G.w = G.sw = 0; }, enter: (id) => { standAt(ride, id ?? 'my'); ride.doorDone = false; G.mode = ride.mode; G.w = id && id !== 'my' ? 1 : 0; const s = siteById(id ?? 'my')!; G.x = s.cx; G.z = s.cz + 3.7; },
      leave: () => leave(ride), stage: (n) => { G.stage = Math.max(0, Math.min(8, Math.round(n))); world.setStage(G.stage); }, door: (id) => { knock(id ?? 'my'); return true; }, seat: (id) => void sitDown(id ?? 'seat-my'), tapBook: (i) => { const f = G.floats[i]; if (!f) return 'none'; meet(f.book.id); return f.book.id; },
      parts: () => { const o: Record<string, number> = {}; world.scene.traverseVisible((x) => { const m = x as THREE.Mesh; if (!m.isMesh) return; let k: THREE.Object3D = m; while (k.parent && k.parent !== world.scene) k = k.parent; const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; o[k.name || k.type] = (o[k.name || k.type] ?? 0) + Math.round(n * (m instanceof THREE.InstancedMesh ? m.count : 1)); }); return o; },
    }; W.__pluto = q;
    return () => { dead = true; api.current = null; view.current = null; cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('touchmove', no); el.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu); window.removeEventListener('meadow:frameTap', fk2); window.removeEventListener('meadow:doorTap', dk); rocket.dispose(); furn.dispose(); penguin.dispose(); fig?.dispose(); world.dispose(); r.dispose(); cv.remove(); if (p.anchorRef) p.anchorRef.current = null; if (W.__pluto === q) delete W.__pluto; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const clean = !!sit || away;
  return (
    <div ref={host} data-testid="pluto-play" aria-hidden={p.paused} style={{ position: 'absolute', inset: 0, overflow: 'hidden', visibility: p.paused ? 'hidden' : 'visible', touchAction: 'none', overscrollBehavior: 'none', background: '#e7d3ee', fontFamily: FONT, userSelect: 'none', WebkitUserSelect: 'none' }}>
      {p.onExit && <button data-ui style={{ position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', border: `2px solid ${EDGE}`, background: PAPER, color: INK, borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '6px 16px' }} onClick={p.onExit} aria-label="もどる">‹</button>}
      <PlazaHud pouch={card.pouch} hidden={clean || p.paused} map={() => api.current?.map() ?? null} onHome={() => (p.visit?.at ? p.visit.home() : api.current?.home())} onRocket={p.visit?.at ? undefined : () => setJump(true)} paper={PAPER} ink={INK} shade={EDGE} ground="#f6f1fb" outside="#d9cdf0" />
      {sit ? <BookShow works={sit.pool} onSeated={sit.down} onKeep={keep} onMaker={p.visit ? (b) => { p.visit!.tapMaker(b.author.userId, 'gone'); } : undefined} onOut={() => api.current?.up()} /> : (
        <PlazaCard planet="pluto" card={card} read={readBook} visit={p.visit} face={p.face} paper={PAPER} ink={INK} edge={EDGE} font={FONT}>{(b) => <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '2px 6px', textAlign: 'left' }}><BookArt cell={floatCell(b)} w={62} /><div style={{ fontSize: 13, lineHeight: 1.6 }}>{b.text ? tasteOf(b.text).map((l, i) => <div key={i}>{l}</div>) : genreOf(b.genre)?.word}</div></div>}</PlazaCard>)}
      {clean || p.paused ? null : <MeadowFocus view={view} />}
      {seats.note}
      {jump ? <PlanetJump id="moon" mode="trial" compact rocket={{ here: 'pluto', onGo: (d) => { setJump(false); const a = api.current; if (a) a.rocket.depart(d, a.from()); } }} onClose={() => setJump(false)} /> : null}
      {puff && <div data-testid="door-puff" style={{ position: 'absolute', inset: 0, zIndex: 21, overflow: 'hidden', pointerEvents: 'none', opacity: puff.out ? 0 : 1, transition: 'opacity 420ms' }}><style>{'@keyframes plutoPuff{0%{transform:scale(0.02)}100%{transform:scale(1)}}@media (prefers-reduced-motion: reduce){[data-pl-puff]{animation-duration:120ms!important}}'}</style>
        <div data-pl-puff style={{ position: 'absolute', left: puff.x, top: puff.y, width: '300vmax', height: '300vmax', marginLeft: '-150vmax', marginTop: '-150vmax', borderRadius: '50%', background: 'radial-gradient(circle, #fbf6fd 0 52%, rgba(251,246,253,0.75) 62%, rgba(251,246,253,0) 70%)', animation: `plutoPuff ${DOOR_MS}ms ease-in both` }} /></div>}
      <SnowCover on={!shown} testid="scene-cover" />
    </div>
  );
}
