'use client';
// My Hall (マイホール) of Venus, v0 lab scene (VENUS-DESIGN-V2): ride the cloud skateboard through the cloud town, enter a bowl, get off, lie down, look up at the floating radio orbs, tap one to hear it (second tap keeps it in Bluena).
// One WebGL canvas + a thin DOM overlay. State is pure (lib/venus/*) and advanced by tick(dt); ?manual=1 hands the clock to window.__venus.step (deterministic QA). Closed: only the lab route uses it.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import type { VenusGenreId } from '@/lib/venus/config';
import { PlazaShow, useSeats, useShow } from '@/components/planet/plaza/PlazaShow';
import type { ShowPool } from '@/lib/planet/plaza/show';
import { createPlazaRocket, type PlazaRocket } from '@/components/planet/plaza/rocket';
import { PlanetJump } from '@/components/moon3d/PlanetJump';
import { usePlazaCard } from '@/lib/planet/plaza/usePlazaCard';
import { PlazaCard } from '@/components/planet/plaza/PlazaCard';
import { PlazaHud } from '@/components/planet/plaza/PlazaHud';
import type { PlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import type { WorkReader } from '@/lib/planet/plaza/rules';
import { avatarSpecOf } from '@/lib/avatar/spec';
import type { RadioOrb } from '@/lib/venus/types';
import { VENUS_GENRES } from '@/lib/venus/config';
import { ALL_HALLS, HOUSE, LOOK, MOVE, MY_HALL, OSHI_HALLS, RIDER_H, START, SWEETS_OUT, genreOf, hallById, houseHasDoor, type Hall } from '@/lib/venus/config';
import { groundHeight, groundSlope, houseLift, oshiWallLift } from '@/lib/venus/bowl';
import { createRide, goDoor, relocate, setTarget, standAtDoor, stepRide, standUp } from '@/lib/venus/ride';
import { createLook, dragLook, lookDir, resetLook, stepLook } from '@/lib/venus/lookCam';
import { createOrbPlan, createShowtime, pickScreen, pushOrbs, stepOrbPlan, stepShowtime, stopPlaying, tapOrb } from '@/lib/venus/orbPlan';
import { createCrowd } from '@/lib/venus/crowd';
import type { VenusSource } from '@/lib/venus/types';
import { venusTierSettings, venusTier } from '@/lib/venus/tier';
import { reportGlOk } from '@/lib/gl/report';
import { createAnimalFig } from '@/components/moon3d/animalHero';
import { HERO_FIG_H } from '@/components/moon3d/animalHero';
import { mountPlanetFurniture } from '@/components/planet/planetFurniture';
import { createWorld } from './world';
import { loadCloudBoard } from './board';
import { createOrbField } from './orbField';
import { createCrowdField } from './crowdField';
import { VBEND, bendFocus, bendScene } from './world';

export type VenusPlayProps = {
  source: VenusSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; /** My Hall growth stage 0..8 */ stage?: number;
  /** QA start: ride (outside), bowl (just inside My Hall), lie (already lying), door (back from the house: standing at its door) */ start?: 'ride' | 'bowl' | 'lie' | 'door'; /** a tap on the door of a favourite's sweets building: go inside its painted room (genre of that hall) */ onOshiHouse?: (genre: VenusGenreId, hallId: string) => void; /** the shared visit (owner order: maker tap = visit, home) */ visit?: PlazaVisit; /** the rider went through the house door: the host shows the inside (the archive of past programmes) */ onHouse?: () => void; reducedMotion?: boolean; noRider?: boolean; onExit?: () => void;
  /** the rider's screen point for the follower layer */ anchorRef?: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
};
type Ui = { door: boolean; showtime: boolean; crowd: number; mode: string; hall: string | null; title: string | null; genre: string | null; phase: string; progress: number; kept: boolean; toast: string | null; reduced: boolean; ready: boolean; lieK: number; empty: boolean};
const T = { house: 'いえ', ride: 'のる', show: 'ショータイム', showOn: 'ショータイム中', stand: 'おき上がる', calm: 'ゆったり', keepHint: 'もういちど タップで ブルーナへ', kept: 'ブルーナに入れました', empty: 'いまは ラジオ玉が ないよ', myHall: 'マイホール', back: 'もどる' };
export type VenusApi = {
  /** QA: open the painted room of the hall the rider is at */ oshiDoor?: () => void;
  step(sec: number, hz?: number): void; state(): Record<string, unknown>; stats(): Record<string, unknown>; go(x: number, z: number): void; tp(x: number, z: number, heading?: number): void; enter(id?: string): void; stand(): void; lookBy(dx: number, dy: number): void;
  tapOrb(i: number): string; tapSlope(x: number, z: number): boolean; setReduced(b: boolean): void; cam(kind: 'follow' | 'sky' | 'bowl' | 'booth'): void; tapPlaying(): string; door(): boolean; showtime(b: boolean): void; stage(n: number): void; flush(): Promise<void>;
};

/** how the shared layer reads a Venus programme */
const readOrb: WorkReader<RadioOrb> = (o) => ({ id: o.workId, title: o.title, cover: '', postedAt: o.postedAt, authorId: o.author.userId, authorName: o.author.displayName });
const ANIMALS = ['cat', 'dog', 'wolf', 'rabbit', 'deer', 'hamster', 'koala', 'sheep'] as const;
export function VenusPlay(p: VenusPlayProps) {
  const host = useRef<HTMLDivElement>(null); const labels = useRef<HTMLDivElement>(null);
  const [ui, setUi] = useState<Ui>({ door: false, showtime: false, crowd: 0, mode: 'ride', hall: null, title: null, genre: null, phase: 'none', progress: 0, kept: false, toast: null, reduced: !!p.reducedMotion, ready: false, lieK: 0, empty: false });
  const api = useRef<{ press: (k: string, a?: unknown) => void } | null>(null);
  useEffect(() => {
    const el = host.current!; let disposed = false; let raf = 0; const tierS = venusTierSettings();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tierS.maxDpr)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.prepend(renderer.domElement); const cv = renderer.domElement; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const world = createWorld({ stage: p.stage ?? 8 }); const camera = new THREE.PerspectiveCamera(38, 0.46, 0.3, 1800);
    const board = loadCloudBoard(p.avatar.animal, p.avatar.colour, p.avatar.look ?? null, !!p.noRider); world.scene.add(board.root);
    const fig = createAnimalFig({ animal: p.avatar.animal, colour: p.avatar.colour, look: p.avatar.look ?? 'normal' }); const holder = new THREE.Group(); holder.rotation.order = 'YXZ'; world.scene.add(holder);
    if (fig) { fig.root.scale.setScalar(RIDER_H / HERO_FIG_H); fig.root.position.y = -0.5 * RIDER_H; holder.add(fig.root); fig.root.visible = false; }
    const furn = mountPlanetFurniture({ scene: world.scene, planet: 'venus', released: () => true, material: () => new THREE.MeshLambertMaterial({ vertexColors: true }) }); furn.group.scale.setScalar(RIDER_H / 2.9); furn.group.position.set(1.4, groundHeight(1.4, 17.5), 17.5); /* on the cloud beside the start, fully inside the phone frame */
    bendScene(world.scene);
    const orbs = createOrbField(Math.min(tierS.orbs, 9)); world.scene.add(orbs.group);
    const crowd = createCrowdField(Math.min(tierS.crowd, 12)); world.scene.add(crowd.group); void p.source.next(null, 24).then((os) => { crowd.set(createCrowd(os, tierS.crowd)); }).catch(() => undefined);
    const show = createShowtime(); const plan = createOrbPlan(tierS.orbs); const ride = createRide(START.x, START.z, START.heading); const look = createLook();
    /* the Moon's rocket lands on free ground in front of MY hall (right of the path) and takes the rider away again (shared layer, rocket.ts) */
    const rocket = createPlazaRocket({ planet: 'venus', scene: world.scene, camera, renderer, figH: RIDER_H, site: { x: 14, z: 17 }, spec: { animal: p.avatar.animal, colour: p.avatar.colour }, reduced: !!p.reducedMotion, stay: p.manual, place: (x, z) => { ride.x = x; ride.z = z; } }); rocketRef.current = rocket;
    const G = { rkHid: false, seated: false, homeWish: false, enterK: 0, enterGenre: null as VenusGenreId | null, enterHall: '', wish: null as string | null, time: 0, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, camKind: 'follow' as 'follow' | 'sky' | 'bowl' | 'booth', cx: START.x as number, cy: 0, cz: START.z as number, feedBusy: false, feedHall: null as string | null, toast: null as null | { text: string; until: number }, uiAt: 0, lastKey: '', camPos: new THREE.Vector3(), camLook: new THREE.Vector3(), eye: new THREE.Vector3(), bodyYaw: 0, empty: false, lastPlayId: '', houseFired: false };
    const stats = { frames: 0, maxCalls: 0, maxTris: 0 }; let glOk = false;
    if (p.start === 'door') standAtDoor(ride);
    if (p.start === 'bowl' || p.start === 'lie') { ride.x = 0; ride.z = 20; ride.heading = Math.PI; setTarget(ride, 0, 8); }
    const resize = () => { const r = el.getBoundingClientRect(); const w = Math.max(1, r.width), h = Math.max(1, r.height); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    removeRef.current = (id) => { const qi = plan.queue.findIndex((q) => q.workId === id); if (qi >= 0) plan.queue.splice(qi, 1); const oi = plan.orbs.findIndex((x) => x.orb.workId === id); if (oi >= 0) plan.orbs.splice(oi, 1); };
    const refill = () => {
      if (G.feedBusy || disposed) return; const hall = hallById(ride.hall); const genre = hall?.genre ?? null; if (plan.queue.length + plan.orbs.length >= plan.max + 3) return;
      G.feedBusy = true; void p.source.next(genre, 4).then((os) => { pushOrbs(plan, os); if (!os.length && !plan.orbs.length) G.empty = true; }).catch(() => { G.empty = true; }).finally(() => { G.feedBusy = false; });
    };
    let lastHall: string | null = null;
    const v3 = new THREE.Vector3();
    const tick = (dt: number) => {
      if (G.enterK > 0) { G.enterK = Math.min(1.6, G.enterK + dt / 0.9); const pf = puffEl.current; if (pf) { const k = Math.max(0, G.enterK - 0.55) / 1.05; pf.style.opacity = String(Math.min(1, k * 1.6)); pf.style.transform = `scale(${0.3 + k * 2.6})`; } if (G.enterK >= 1.6 && G.enterGenre) { const g = G.enterGenre; G.enterGenre = null; G.enterK = 0; if (puffEl.current) puffEl.current.style.opacity = '0'; p.onOshiHouse?.(g, G.enterHall); } }
      G.time += dt; const wasMode = ride.mode; stepRide(ride, dt, { reduced: G.reduced }); { const bf = bendFocus(ride.x, ride.z, ALL_HALLS); VBEND.focus.value.set(bf.x, bf.z); } const gy = groundHeight(ride.x, ride.z) + houseLift(ride.x, ride.z) + (ride.mode === 'walk' ? oshiWallLift(ride.x, ride.z) : 0);
      if (ride.hall !== lastHall) { lastHall = ride.hall; if (!ride.hall) { stopPlaying(plan); plan.orbs.length = 0; plan.queue.length = 0; G.empty = false; } else { plan.orbs.length = 0; plan.queue.length = 0; G.empty = false; } }
      if (ride.mode === 'lie' || ride.mode === 'rise') { if (!G.empty) refill(); }
      if (wasMode !== 'lie' && ride.mode === 'lie') resetLook(look);
      const sl = groundSlope(ride.x, ride.z); const onFoot = ride.mode !== 'ride' || ride.boardK < 0.999;
      // board + rider (on the board) or fig (on foot); the Bati trails as a companion on foot
      const k = ride.boardK; board.setRidden(ride.mode === 'ride', k);
      if (ride.mode === 'ride') { board.root.position.set(ride.x, gy, ride.z); board.root.rotation.set(0, ride.heading, 0); board.lean(Math.max(-1, Math.min(1, -ride.yawRate / 0.9)) * 0.12); }
      else { const far = 1 + 2.2 * ride.lieK; /* lying: the Bati companion drifts well clear of the looking-up camera */ const bx = ride.x - Math.sin(ride.heading) * 2.4 * far + Math.cos(ride.heading) * 1.6 * far, bz = ride.z - Math.cos(ride.heading) * 2.4 * far - Math.sin(ride.heading) * 1.6 * far; board.root.position.set(bx, groundHeight(bx, bz) + Math.sin(G.time * 2) * (G.reduced ? 0 : 0.08), bz); board.root.rotation.set(0, ride.heading, 0); board.lean(0); }
      board.update(dt, ride.speed / RIDER_H);
      if (fig) {
        const showFig = ride.mode !== 'ride'; fig.root.visible = showFig && fig.loaded();
        if (showFig) {
          const lieK = ride.lieK; const slope = Math.atan(Math.hypot(sl.sx, sl.sz));
          fig.drive(dt, ride.mode === 'walk' ? MOVE.walk : 0, ride.heading, RIDER_H, { idle: ride.mode !== 'walk' });
          holder.position.set(ride.x, gy + (0.5 * RIDER_H) * (1 - lieK) + 0.34 * lieK, ride.z);
          const lieYaw = (ride.spot?.bodyYaw ?? ride.heading) + Math.PI; holder.rotation.y = ride.heading + (lieYaw - ride.heading) * 0 + (lieK > 0 ? Math.atan2(Math.sin(lieYaw - ride.heading), Math.cos(lieYaw - ride.heading)) * lieK : 0);
          holder.rotation.x = -lieK * (Math.PI / 2) + lieK * slope;
        }
      }
      if (ride.doorDone && !G.houseFired) { G.houseFired = true; stopPlaying(plan); show.on = false; p.onHouse?.(); }
      G.bodyYaw = ride.spot?.bodyYaw ?? ride.heading;
      // camera
      const lieT = ride.lieK * ride.lieK * (3 - 2 * ride.lieK);
      const pull = ride.mode === 'ride' ? 1 : 1.18; let back = 29 * pull, up = 18 * pull; let fov = 38; let tx = ride.x, tz = ride.z;
      if (G.camKind === 'sky') { back = 70; up = 120; tx = 0; tz = 20; fov = 42; } else if (G.camKind === 'bowl') { back = 42; up = 30; tx = 0; tz = 6; fov = 44; } else if (G.camKind === 'booth') { back = 25; up = 12; tx = 0; tz = 0; fov = 40; }
      const kk = 1 - Math.exp(-dt * (G.reduced ? 40 : 5)); G.cx += (tx - G.cx) * kk; G.cz += (tz - G.cz) * kk; G.cy += (gy - G.cy) * kk;
      const ap = G.camKind === 'follow' && ride.mode === 'ride' ? Math.max(0, Math.min(1, (G.cz - 8) / 14)) : 0; // on the approach to My Hall: a raised 3/4 view with the whole stack, booth and tower top in frame
      const tp = new THREE.Vector3(G.cx, G.cy + up + 7 * ap, G.cz + back - 5 * ap), tl = new THREE.Vector3(G.cx, G.cy + 1.2 + 4.6 * ap, G.cz - 3 - 8 * ap); fov += 3 * ap;
      // arriving at a favourite's hall: the camera swings behind the My Hall side of the hall and rises, so the whole place is in frame: the donut stage in front and its sweets building upright behind it
      world.setOshi(null, 0);
      if (G.camKind === 'follow') { let best: { cx: number; cz: number; d: number } | null = null; for (const h of OSHI_HALLS) { const d = Math.hypot(ride.x - h.cx, ride.z - h.cz); if (!best || d < best.d) best = { cx: h.cx, cz: h.cz, d }; }
        world.setOshi(best && best.d < 27.5 ? OSHI_HALLS.find((h) => h.cx === best!.cx && h.cz === best!.cz) ?? null : null, plan.orbs.length + plan.queue.length); if (best && best.d < 27.5) { const t = Math.max(0, Math.min(1, (27.5 - best.d) / 9)); const oa = t * t * (3 - 2 * t); const out = Math.hypot(best.cx, best.cz), ux = best.cx / out, uz = best.cz / out; const hy = groundHeight(best.cx, best.cz);
          tp.lerp(new THREE.Vector3(best.cx - ux * 44, hy + 14, best.cz - uz * 44), oa); tl.lerp(new THREE.Vector3(best.cx + ux * 2, hy + 1.6, best.cz + uz * 2), oa); fov += 11 * oa;
          if (G.enterK > 0) { /* a tap on the building door: the view rides in toward the door (a short ride), then the cream puff, then the room */ const bx = best.cx + ux * (SWEETS_OUT - 6.2), bz = best.cz + uz * (SWEETS_OUT - 6.2), by = groundHeight(bx, bz); const e = G.enterK * G.enterK * (3 - 2 * G.enterK); tp.lerp(new THREE.Vector3(bx - ux * 7, by + 3.4, bz - uz * 7), e); tp.y += Math.sin(e * Math.PI) * 9; tl.lerp(new THREE.Vector3(bx, by + 1.7, bz), e); fov -= 8 * e; } } }
      stepLook(look, dt, G.reduced); const ld = lookDir(look, G.bodyYaw);
      const ef = new THREE.Vector3(Math.sin(G.bodyYaw), 0, Math.cos(G.bodyYaw)); const ex = ride.x + ef.x * RIDER_H * 0.38, ez = ride.z + ef.z * RIDER_H * 0.38; G.eye.set(ex, groundHeight(ex, ez) + 0.34 + LOOK.eye, ez);
      const fl = new THREE.Vector3().copy(G.eye).add(v3.set(ld.x, ld.y, ld.z).multiplyScalar(10));
      camera.position.lerpVectors(tp, G.eye, lieT); G.camLook.lerpVectors(tl, fl, lieT); camera.lookAt(G.camLook); const f = fov + (LOOK.fov - fov) * lieT; if (Math.abs(camera.fov - f) > 1e-3) { camera.fov = f; camera.updateProjectionMatrix(); }
      world.horizon.visible = G.camKind !== 'sky'; world.fog.near = 70 + 90 * lieT; world.fog.far = 300 + 200 * lieT; world.update(G.time, camera); rocket.frame(dt); { const hid = rocket.riderHidden(); if (hid !== G.rkHid) { G.rkHid = hid; board.root.visible = !hid; holder.visible = !hid; } }
      // orbs
      const fade = Math.max(0, Math.min(1, (ride.lieK - 0.55) / 0.45)); const hall = hallById(ride.hall);
      if (ride.mode === 'ride') { const c0 = cardRef.current; if (c0.card()) c0.leave(); } mapRef.current = { x: ride.x, z: ride.z }; if (G.homeWish && ride.mode === 'ride') { G.homeWish = false; setTarget(ride, START.x, START.z); }
      if ((ride.mode === 'stand' || ride.mode === 'walk') && hall?.kind === 'oshi' && !G.empty && plan.orbs.length + plan.queue.length < 8) refill(); /* the programmes within 88 h are ready as cookies round the hall from arrival on */
      if (ride.mode === 'lie' || ride.mode === 'rise') { const need = stepOrbPlan(plan, dt).needMore; if (need > 0 && ride.mode === 'lie') refill(); }
                  if (ride.mode === 'lie') stepShowtime(plan, show, dt); else if (show.on) { show.on = false; }
      /* lying down is Venus's seat: once the rider lies and the programmes are there, the shared Showtime asks whether anything fresh is round (else the calm line and the rider stands up again) */
      if (ride.mode === 'lie' && ride.lieK >= 0.98 && !G.seated && (plan.orbs.length + plan.queue.length > 0 || G.empty)) { G.seated = true; const all: RadioOrb[] = [...plan.orbs.map((o) => o.orb), ...plan.queue]; const hh = hallById(ride.hall); const pool: ShowPool<RadioOrb> = hh?.kind === 'oshi' ? { oshi: all } : { friends: all.filter((o) => o.source === 'friend'), oshi: all.filter((o) => o.source !== 'friend') }; sitReq.current?.(pool, hh?.genre ? genreOf(hh.genre)?.word : undefined); }
      if (ride.mode !== 'lie' && ride.mode !== 'rise') G.seated = false;
      crowd.update(G.time, ride.lieK < 0.9);
      orbs.update(plan, { eye: G.eye, bodyYaw: G.bodyYaw, fade: sitFlag.current ? 0 : ride.mode === 'rise' ? Math.min(fade, ride.lieK) : fade, t: G.time, reduced: G.reduced, ground: gy });
      // labels + card
      const pl = plan.playing; const r = el.getBoundingClientRect(); const proj = orbs.project(camera, r.width, r.height);
      if (labels.current) { const kids = labels.current.children; for (let i = 0; i < kids.length; i++) { const d = kids[i] as HTMLElement; const po = plan.orbs.find((x) => x.slot === i); const pr = po ? proj.find((x) => x.id === po.orb.workId) : null; if (po && pr && fade > 0.5 && po.state === 'idle') { if (d.dataset.t !== po.orb.workId) { d.dataset.t = po.orb.workId; d.textContent = po.orb.title; } d.style.opacity = String(fade); d.style.transform = `translate(${pr.x}px, ${pr.y + pr.r * 1.12}px) translate(-50%, 0)`; } else d.style.opacity = '0'; } }
      if (pl && pl.orb.workId !== G.lastPlayId) { G.lastPlayId = pl.orb.workId; void p.source.seen(pl.orb.workId, 'picked'); }
      if (G.toast && G.time > G.toast.until) G.toast = null;
      void hall; void onFoot;
      if (!glOk && board.kind() !== 'loading') { glOk = true; reportGlOk('venus'); }
      G.uiAt += dt; if (G.uiAt > 0.08) { G.uiAt = 0; pushUi(); }
    };
    const pushUi = () => {
      const pl = plan.playing ?? plan.orbs.find((o) => (o.state === 'ended' || o.state === 'playing') ); const o = pl?.orb ?? null;
      const u: Ui = { door: houseHasDoor(world.stage), showtime: show.on, crowd: crowd.count(), mode: ride.mode, hall: ride.hall, title: o?.title ?? null, genre: o ? genreOf(o.genre)?.word ?? null : null, phase: pl?.state ?? 'none', progress: pl && o ? Math.min(1, pl.t / o.durationSec) : 0, kept: !!pl?.kept, toast: G.toast?.text ?? null, reduced: G.reduced, ready: board.kind() !== 'loading' && (!!board.rider || !!p.noRider || board.kind() === 'placeholder'), lieK: Math.round(ride.lieK * 20) / 20, empty: G.empty && (ride.mode === 'lie') };
      const key = JSON.stringify([u.door, u.showtime, u.crowd, u.mode, u.hall, u.title, u.phase, Math.round(u.progress * 40), u.kept, u.toast, u.reduced, u.ready, u.lieK, u.empty]); if (key !== G.lastKey) { G.lastKey = key; setUi(u); }
    };
    const draw = () => { renderer.render(world.scene, camera); const i = renderer.info.render; stats.frames++; stats.maxCalls = Math.max(stats.maxCalls, i.calls); stats.maxTris = Math.max(stats.maxTris, i.triangles); };
    let prev = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now; tick(dt); draw(); };
    if (p.start === 'lie') { for (let i = 0; i < 60 * 14; i++) tick(1 / 60); }
    if (!p.manual) raf = requestAnimationFrame(loop); else { tick(1 / 60); draw(); }
    // ---- input ----
    const rect = () => el.getBoundingClientRect();
    const groundAt = (cx: number, cy: number) => { const r = rect(); const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera); const t = -rc.ray.origin.y / rc.ray.direction.y; return t > 0 ? { x: rc.ray.origin.x + rc.ray.direction.x * t, z: rc.ray.origin.z + rc.ray.direction.z * t } : null; };
    let down: { x: number; y: number; lx: number; ly: number; moved: boolean } | null = null;
    const toastNow = (text: string) => { G.toast = { text, until: G.time + 2.4 }; };
    const nearHouse = (gp: { x: number; z: number } | null) => !!gp && Math.hypot(gp.x - HOUSE.x, gp.z - HOUSE.z) < 4.6 && houseHasDoor(world.stage);
    const oshiDoorAt = (): { x: number; y: number; z: number } | null => { const hh = hallById(ride.hall); if (!hh || hh.kind !== 'oshi') return null; const o = Math.hypot(hh.cx, hh.cz), ux = hh.cx / o, uz = hh.cz / o; const bx = hh.cx + ux * (SWEETS_OUT - 6.2), bz = hh.cz + uz * (SWEETS_OUT - 6.2); return { x: bx, y: groundHeight(bx, bz) + 1.7, z: bz }; };
    const doTap = (x: number, y: number) => {
      if (rocket.busy()) return 'none';
      if (ride.mode === 'walk' || ride.mode === 'stand') { const dp = oshiDoorAt(); const hh = hallById(ride.hall); if (dp && hh?.genre && p.onOshiHouse) { const r1 = rect(); const q = new THREE.Vector3(dp.x, dp.y, dp.z).project(camera); if (q.z < 1 && Math.hypot((q.x * 0.5 + 0.5) * r1.width - (x - r1.left), (-q.y * 0.5 + 0.5) * r1.height - (y - r1.top)) < 70) { stopPlaying(plan); if (G.enterK === 0) { G.enterK = 0.001; G.enterGenre = hh.genre; G.enterHall = hh.id; } return 'door'; } } }
      if (ride.mode === 'walk' || ride.mode === 'stand') { /* a record cookie bobbing round the hall: the shared card opens at once (the sample plays, 3 s after its end it is kept) */ const r0 = rect(); const k = world.cookieHit(camera, r0.width, r0.height, x - r0.left, y - r0.top); if (k >= 0) { const o = plan.orbs[k]?.orb ?? plan.queue[k]; if (o) { const c = cardRef.current; c.open(o); c.hold('sound', true); window.setTimeout(() => cardRef.current.hold('sound', false), Math.min(8, o.durationSec) * 1000); return 'picked'; } } }
      if (ride.mode === 'stand') { const gp = groundAt(x, y); if (nearHouse(gp)) goDoor(ride, world.stage); else if (gp) relocate(ride, gp.x, gp.z); return 'none'; }
      if (ride.mode === 'lie') {
        const r = rect(); const hit = pickScreen(orbs.project(camera, r.width, r.height).map((o) => ({ id: o.id, x: o.x, y: o.y, r: o.r })), x - r.left, y - r.top, 36);
        if (hit) { const res = tapOrb(plan, hit); if (res === 'kept') { toastNow(T.kept); void p.source.keep(hit); } return res; }
        const gp = groundAt(x, y); if (nearHouse(gp)) { goDoor(ride, world.stage); return 'none'; } if (gp) { const h = hallById(ride.hall); if (h && Math.hypot(gp.x - h.cx, gp.z - h.cz) < h.R) relocate(ride, gp.x, gp.z); }
        return 'none';
      }
      const pl = plan.playing; if (pl) { if (tapOrb(plan, pl.orb.workId) === 'kept') { toastNow(T.kept); void p.source.keep(pl.orb.workId); } }
      return 'none';
    };
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('[data-ui]')) return; down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false }; if (ride.mode === 'ride') { const gp = groundAt(e.clientX, e.clientY); if (nearHouse(gp)) goDoor(ride, world.stage); else if (gp) setTarget(ride, gp.x, gp.z); } };
    const onMove = (e: PointerEvent) => { if (!down) return; const dx = e.clientX - down.lx, dy = e.clientY - down.ly; down.lx = e.clientX; down.ly = e.clientY; if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) down.moved = true; if (ride.mode === 'lie' && down.moved) dragLook(look, -dx, dy); else if (ride.mode === 'ride' && down.moved && !ride.wantDoor) { const gp = groundAt(e.clientX, e.clientY); if (gp) setTarget(ride, gp.x, gp.z); } };
    const onUp = (e: PointerEvent) => { const d = down; down = null; if (!d || d.moved) return; doTap(e.clientX, e.clientY); };
    const noScroll = (e: TouchEvent) => e.preventDefault(); el.addEventListener('touchmove', noScroll, { passive: false }); el.style.overscrollBehavior = 'none';
    el.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    api.current = { press: (k, a) => { if (k === 'stand') { stopPlaying(plan); show.on = false; standUp(ride); } else if (k === 'show') { show.on = !show.on; } else if (k === 'door') { goDoor(ride, world.stage); } else if (k === 'stand2') { setSitting(null); } else if (k === 'home') { if (ride.mode !== 'ride') { stopPlaying(plan); show.on = false; standUp(ride); } G.homeWish = true; } else if (k === 'reduced') G.reduced = !!a; pushUi(); } };
    if (p.anchorRef) p.anchorRef.current = () => { const r = rect(); const q = new THREE.Vector3(ride.x, groundHeight(ride.x, ride.z) + RIDER_H * 0.6, ride.z).project(camera); const h = new THREE.Vector3(ride.x, groundHeight(ride.x, ride.z) + RIDER_H * 1.2, ride.z).project(camera); return { x: r.left + (q.x * 0.5 + 0.5) * r.width, y: r.top + (-q.y * 0.5 + 0.5) * r.height, h: Math.abs(h.y - q.y) * 0.5 * r.height * 2 }; };
    const w = window as unknown as { __venus?: VenusApi; __venusScene?: THREE.Scene };
    if (p.manual) { w.__venusScene = world.scene; (w as unknown as { __venusCamera?: unknown }).__venusCamera = camera; (w as unknown as { __venusShot?: unknown }).__venusShot = (x: number, y: number, z: number, lx: number, ly: number, lz: number, fov: number) => { camera.position.set(x, y, z); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(lx, ly, lz); draw(); }; }
    const api2: VenusApi = {
      step(sec, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n; i++) tick(1 / hz); draw(); pushUi(); },
      state: () => ({ mode: ride.mode, hall: ride.hall, x: ride.x, z: ride.z, heading: ride.heading, speed: ride.speed, boardK: ride.boardK, lieK: ride.lieK, orbs: plan.orbs.map((o) => ({ id: o.orb.workId, slot: o.slot, state: o.state, kept: o.kept })), playing: plan.playing?.orb.workId ?? null, kept: [...plan.keptIds], riderReady: !!board.rider, board: board.kind(), fig: !!fig?.loaded(), tier: venusTier(), stage: world.stage, doorDone: ride.doorDone, wantDoor: ride.wantDoor, house: world.house ? Math.round(world.house.tris) : 0, showtime: show.on, glasses: board.hasGlasses(), look: { yaw: look.yaw, pitch: look.pitch }, log: plan.log.slice(-6) }),
      stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, maxCalls: stats.maxCalls, maxTris: stats.maxTris, world: world.tris(), board: board.tris(), crowd: crowd.count(), booth: world.booth ? { tris: Math.round(world.booth.tris), draws: world.booth.draws } : null, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }),
      go: (x, z) => setTarget(ride, x, z), tp: (x, z, h) => { ride.x = x; ride.z = z; if (h !== undefined) ride.heading = h; G.cx = x; G.cz = z; },
      enter: (id) => { const h = (id ? hallById(id) : MY_HALL) as Hall; ride.x = h.cx; ride.z = h.cz + h.R + 6; ride.heading = Math.PI; ride.target = null; setTarget(ride, h.cx, h.cz); },
      stand: () => api.current?.press('stand'), door: () => goDoor(ride, world.stage), lookBy: (dx, dy) => dragLook(look, dx, dy),
      tapOrb: (i) => { const r = rect(); const pr = orbs.project(camera, r.width, r.height).sort((a, b) => a.slot - b.slot)[i]; return pr ? String(doTap(r.left + pr.x, r.top + pr.y)) : 'none'; },
      tapSlope: (x, z) => { const r = rect(); const q = new THREE.Vector3(x, groundHeight(x, z), z).project(camera); return doTap(r.left + (q.x * 0.5 + 0.5) * r.width, r.top + (-q.y * 0.5 + 0.5) * r.height) === 'none'; },
      showtime: (b) => { show.on = b; pushUi(); },
      tapPlaying: () => (plan.playing ? tapOrb(plan, plan.playing.orb.workId) : 'none'),
      setReduced: (b) => { G.reduced = b; pushUi(); }, cam: (kind) => { G.camKind = kind; }, stage: (n) => world.setStage(n), flush: () => new Promise((r) => setTimeout(r, 30)),
    };
    if (p.manual) (w as unknown as { __venusRocket?: unknown }).__venusRocket = { busy: () => rocket.busy(), state: () => rocket.state() };
    api2.oshiDoor = () => { const hh = hallById(ride.hall); if (hh?.genre && G.enterK === 0) { G.enterK = 0.001; G.enterGenre = hh.genre; G.enterHall = hh.id; } };
    w.__venus = api2; void ALL_HALLS;
    return () => { disposed = true; rocket.dispose(); cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('touchmove', noScroll); el.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); board.dispose(); fig?.dispose(); furn.dispose(); orbs.dispose(); crowd.dispose(); world.dispose(); renderer.dispose(); renderer.domElement.remove(); if (p.anchorRef) p.anchorRef.current = null; delete w.__venus; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const puffEl = useRef<HTMLDivElement>(null); const rocketRef = useRef<PlazaRocket | null>(null); const [jump, setJump] = useState(false); const seats = useSeats<RadioOrb>(readOrb); const seatsRef = useRef(seats); seatsRef.current = seats; const [sitting, setSitting] = useState<ShowPool<RadioOrb> | null>(null); const sitFlag = useRef(false); const sitReq = useRef<((pool: ShowPool<RadioOrb>, name?: string) => void) | null>(null);
  /* the shared card (lib/planet/plaza): a bobbing cookie opens it; the sample plays, 3 s after its end the work is kept in Bluena, a tap keeps at once, a swipe throws it away */
  const card = usePlazaCard<RadioOrb>({ planet: 'venus', read: readOrb, onKeep: (o) => { void p.source.keep(o.workId); removeRef.current?.(o.workId); /* the kept cookie leaves the sky */ } }); const cardRef = useRef(card); cardRef.current = card; sitFlag.current = !!sitting; sitReq.current = (pool, name) => { if (seatsRef.current.sit(pool, name)) setSitting(pool); else api.current?.press('stand'); };
  const mapRef = useRef({ x: 0, z: 0 }); const removeRef = useRef<((id: string) => void) | null>(null);
  const P = (k: string, a?: unknown) => api.current?.press(k, a);
  const btn = { pointerEvents: 'auto' as const, border: '2px solid #d9c6ee', background: 'rgba(255,250,254,0.95)', color: '#6e5a86', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '12px 26px', boxShadow: '0 6px 18px rgba(120,70,60,0.2)' };
  const hall = ui.hall ? hallById(ui.hall) : null; const gw = hall?.genre ? genreOf(hall.genre)?.word : null;
  return (
    <div ref={host} data-testid="venus-play" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', background: '#f6d6bf', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: 0.09, mixBlendMode: 'multiply', backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.55  0 0 0 0 0.45  0 0 0 0 0.6  0 0 0 0.9 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")` }} />
      <div ref={labels} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>{Array.from({ length: 9 }, (_, i) => <div key={i} style={{ position: 'absolute', left: 0, top: 0, opacity: 0, whiteSpace: 'nowrap', fontSize: 13, fontWeight: 700, color: '#6a4a46', background: 'rgba(255,250,254,0.86)', borderRadius: 999, padding: '3px 10px' }} />)}</div>
      <div ref={puffEl} aria-hidden data-testid="enter-puff" style={{ position: 'absolute', left: '50%', top: '46%', width: '150vmax', height: '150vmax', marginLeft: '-75vmax', marginTop: '-75vmax', borderRadius: '50%', background: 'radial-gradient(circle, #fffaf2 0%, #fff0f4 38%, rgba(255,240,246,0.95) 62%, rgba(255,240,246,0) 72%)', opacity: 0, transform: 'scale(0.3)', pointerEvents: 'none' }} />
      {p.onExit && <button data-ui style={{ ...btn, position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', padding: '6px 16px' }} onClick={p.onExit} aria-label={T.back}>‹</button>}
      {ui.title && (ui.phase === 'coming' || ui.phase === 'playing' || ui.phase === 'ended') && <div data-testid="card" style={{ position: 'absolute', left: 16, right: 16, bottom: 'max(96px, calc(env(safe-area-inset-bottom) + 84px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(255,250,254,0.94)', color: '#6a4a46', borderRadius: 22, padding: '10px 18px', textAlign: 'center', border: '2px solid #d9c6ee', minWidth: 220 }}><div style={{ fontWeight: 800, fontSize: 17 }}>{ui.title}</div><div style={{ fontSize: 12, opacity: 0.75, marginTop: 2 }}>{ui.genre}</div><div style={{ height: 4, borderRadius: 2, background: '#efd9bd', marginTop: 8 }}><div style={{ height: 4, borderRadius: 2, width: `${ui.progress * 100}%`, background: '#e98f84' }} /></div><div style={{ fontSize: 12, marginTop: 6 }}>{ui.kept ? T.kept : T.keepHint}</div></div></div>}
      {seats.note}
      {sitting && <VenusShow key="sit" pool={sitting} source={p.source} onStand={() => { setSitting(null); api.current?.press('stand'); }} />}
      {jump ? <PlanetJump id="moon" mode="trial" compact rocket={{ here: 'venus', onGo: (d) => { setJump(false); rocketRef.current?.depart(d, { x: mapRef.current.x, z: mapRef.current.z }); } }} onClose={() => setJump(false)} /> : null}
      <PlazaHud pouch={card.pouch} onRocket={() => setJump(true)} onHome={() => { if (p.visit?.at) p.visit.home(); else P('home'); }} map={() => ({ radius: 70, me: mapRef.current, places: [{ x: 0, z: 0, colour: '#e98fa8', my: true }, ...OSHI_HALLS.map((h) => ({ x: h.cx, z: h.cz, colour: genreOf(h.genre ?? '')?.hex ?? '#ccc' }))] })} paper="#fffaf2" ink="#6e5a86" shade="#e5d4f0" ground="#f7e3ee" outside="#e6d8f5" />
      <PlazaCard planet="venus" card={card} read={readOrb} visit={p.visit} face={(o) => avatarSpecOf({ animal: ANIMALS[(o.author.userId.length + o.author.userId.charCodeAt(o.author.userId.length - 1)) % ANIMALS.length], colour: 'sakura' })} paper="rgba(255,250,254,0.97)" ink="#6e5a86" edge="#d9c6ee" font='"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif'>{(o) => { const gi = Math.max(0, VENUS_GENRES.findIndex((g) => g.id === o.genre)); return <div style={{ height: 96, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}><span style={{ width: 72, height: 72, backgroundImage: 'url(/venus/cookies.webp)', backgroundSize: '400% 200%', backgroundPosition: `${(gi % 4) * 33.3333}% ${Math.floor(gi / 4) * 100}%`, filter: 'drop-shadow(0 3px 3px rgba(110,70,50,0.38))' }} /><span style={{ fontSize: 12, opacity: 0.75 }}>{genreOf(o.genre)?.word ?? ''}</span></div>; }}</PlazaCard>
      {ui.toast && <div style={{ position: 'absolute', left: 0, right: 0, top: '38%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(255,250,254,0.95)', color: '#6e5a86', borderRadius: 999, padding: '8px 20px', fontWeight: 700 }}>{ui.toast}</div></div>}
      {ui.empty && <div style={{ position: 'absolute', left: 0, right: 0, top: '40%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(255,250,254,0.92)', color: '#6e5a86', borderRadius: 999, padding: '8px 20px' }}>{T.empty}</div></div>}
      {!sitting && (ui.mode === 'lie' || ui.mode === 'stand') && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(24px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 10, pointerEvents: 'none' }}><button data-ui data-testid="stand" style={btn} onClick={() => P('stand')}>{ui.mode === 'stand' ? T.ride : T.stand}</button></div>}
    </div>
  );
}

/** one sitting of the shared Showtime (lying down is the seat): tap keeps and goes on, swipe aside = next, swipe down = stand up; the big view is the record cookie with its title and maker */
function VenusShow({ pool, source, onStand }: { pool: ShowPool<RadioOrb>; source: VenusSource; onStand: () => void }) {
  const s = useShow<RadioOrb>({ works: pool, read: readOrb, onKeep: (o) => { void source.keep(o.workId); } });
  useEffect(() => { const t = window.setTimeout(() => s.seated(), 300); return () => window.clearTimeout(t); }, [s]);
  useEffect(() => { if (s.state().phase === 'exiting') onStand(); });
  return <PlazaShow show={s} paper="#fffaf2" ink="#6e5a86" edge="#d9c6ee66">{(o) => { const gi = Math.max(0, VENUS_GENRES.findIndex((g) => g.id === o.genre)); return <div style={{ textAlign: 'center', color: '#6e5a86', fontWeight: 800, fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif' }}><div style={{ width: 168, height: 168, margin: '0 auto 10px', backgroundImage: 'url(/venus/cookies.webp)', backgroundSize: '400% 200%', backgroundPosition: `${(gi % 4) * 33.3333}% ${Math.floor(gi / 4) * 100}%`, filter: 'drop-shadow(0 6px 6px rgba(110,70,50,0.35))' }} /><div style={{ fontSize: 18 }}>{o.title}</div><div style={{ fontSize: 12, opacity: 0.75 }}>{o.author.displayName}</div></div>; }}</PlazaShow>;
}
