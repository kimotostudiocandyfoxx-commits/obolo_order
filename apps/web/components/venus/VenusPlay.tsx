'use client';
// My Hall (マイホール) of Venus, v0 lab scene (VENUS-DESIGN-V2): ride the cloud skateboard through the cloud town, enter a bowl, get off, lie down, look up at the floating radio orbs, tap one to hear it (second tap keeps it in Bluena).
// One WebGL canvas + a thin DOM overlay. State is pure (lib/venus/*) and advanced by tick(dt); ?manual=1 hands the clock to window.__venus.step (deterministic QA). Closed: only the lab route uses it.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { ALL_HALLS, VENUS_GENRES, HOUSE, LOOK, MOVE, MY_HALL, OSHI_HALLS, RIDER_H, START, genreOf, hallById, houseHasDoor, type Hall } from '@/lib/venus/config';
import { groundHeight, groundSlope, houseLift } from '@/lib/venus/bowl';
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
  /** QA start: ride (outside), bowl (just inside My Hall), lie (already lying), door (back from the house: standing at its door) */ start?: 'ride' | 'bowl' | 'lie' | 'door'; /** the rider went through the house door: the host shows the inside (the archive of past programmes) */ onHouse?: () => void; reducedMotion?: boolean; noRider?: boolean; onExit?: () => void;
  /** the rider's screen point for the follower layer */ anchorRef?: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
};
type Ui = { door: boolean; showtime: boolean; crowd: number; mode: string; hall: string | null; title: string | null; genre: string | null; phase: string; progress: number; kept: boolean; toast: string | null; reduced: boolean; ready: boolean; lieK: number; empty: boolean; works: { id: string; title: string; genre: string; live: boolean }[] };
const T = { house: 'いえ', ride: 'のる', show: 'ショータイム', showOn: 'ショータイム中', stand: 'おき上がる', calm: 'ゆったり', keepHint: 'もういちど タップで ブルーナへ', kept: 'ブルーナに入れました', empty: 'いまは ラジオ玉が ないよ', myHall: 'マイホール', back: 'もどる' };
export type VenusApi = {
  step(sec: number, hz?: number): void; state(): Record<string, unknown>; stats(): Record<string, unknown>; go(x: number, z: number): void; tp(x: number, z: number, heading?: number): void; enter(id?: string): void; stand(): void; lookBy(dx: number, dy: number): void;
  tapOrb(i: number): string; tapSlope(x: number, z: number): boolean; setReduced(b: boolean): void; cam(kind: 'follow' | 'sky' | 'bowl' | 'booth'): void; tapPlaying(): string; door(): boolean; showtime(b: boolean): void; stage(n: number): void; flush(): Promise<void>;
};

export function VenusPlay(p: VenusPlayProps) {
  const host = useRef<HTMLDivElement>(null); const labels = useRef<HTMLDivElement>(null);
  const [ui, setUi] = useState<Ui>({ door: false, showtime: false, crowd: 0, mode: 'ride', hall: null, title: null, genre: null, phase: 'none', progress: 0, kept: false, toast: null, reduced: !!p.reducedMotion, ready: false, lieK: 0, empty: false, works: [] });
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
    const G = { wish: null as string | null, time: 0, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, camKind: 'follow' as 'follow' | 'sky' | 'bowl' | 'booth', cx: START.x as number, cy: 0, cz: START.z as number, feedBusy: false, feedHall: null as string | null, toast: null as null | { text: string; until: number }, uiAt: 0, lastKey: '', camPos: new THREE.Vector3(), camLook: new THREE.Vector3(), eye: new THREE.Vector3(), bodyYaw: 0, empty: false, lastPlayId: '', houseFired: false };
    const stats = { frames: 0, maxCalls: 0, maxTris: 0 }; let glOk = false;
    if (p.start === 'door') standAtDoor(ride);
    if (p.start === 'bowl' || p.start === 'lie') { ride.x = 0; ride.z = 20; ride.heading = Math.PI; setTarget(ride, 0, 8); }
    const resize = () => { const r = el.getBoundingClientRect(); const w = Math.max(1, r.width), h = Math.max(1, r.height); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    const refill = () => {
      if (G.feedBusy || disposed) return; const hall = hallById(ride.hall); const genre = hall?.genre ?? null; if (plan.queue.length + plan.orbs.length >= plan.max + 3) return;
      G.feedBusy = true; void p.source.next(genre, 4).then((os) => { pushOrbs(plan, os); if (!os.length && !plan.orbs.length) G.empty = true; }).catch(() => { G.empty = true; }).finally(() => { G.feedBusy = false; });
    };
    let lastHall: string | null = null;
    const v3 = new THREE.Vector3();
    const tick = (dt: number) => {
      G.time += dt; const wasMode = ride.mode; stepRide(ride, dt, { reduced: G.reduced }); { const bf = bendFocus(ride.x, ride.z, ALL_HALLS); VBEND.focus.value.set(bf.x, bf.z); } const gy = groundHeight(ride.x, ride.z) + houseLift(ride.x, ride.z);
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
      world.setOshi(null);
      if (G.camKind === 'follow') { let best: { cx: number; cz: number; d: number } | null = null; for (const h of OSHI_HALLS) { const d = Math.hypot(ride.x - h.cx, ride.z - h.cz); if (!best || d < best.d) best = { cx: h.cx, cz: h.cz, d }; }
        world.setOshi(best && best.d < 27.5 ? OSHI_HALLS.find((h) => h.cx === best!.cx && h.cz === best!.cz) ?? null : null); if (best && best.d < 27.5) { const t = Math.max(0, Math.min(1, (27.5 - best.d) / 9)); const oa = t * t * (3 - 2 * t); const out = Math.hypot(best.cx, best.cz), ux = best.cx / out, uz = best.cz / out; const hy = groundHeight(best.cx, best.cz);
          tp.lerp(new THREE.Vector3(best.cx - ux * 60, hy + 27, best.cz - uz * 60), oa); tl.lerp(new THREE.Vector3(best.cx + ux * 2, hy + 4.5, best.cz + uz * 2), oa); fov += 11 * oa; } }
      stepLook(look, dt, G.reduced); const ld = lookDir(look, G.bodyYaw);
      const ef = new THREE.Vector3(Math.sin(G.bodyYaw), 0, Math.cos(G.bodyYaw)); const ex = ride.x + ef.x * RIDER_H * 0.38, ez = ride.z + ef.z * RIDER_H * 0.38; G.eye.set(ex, groundHeight(ex, ez) + 0.34 + LOOK.eye, ez);
      const fl = new THREE.Vector3().copy(G.eye).add(v3.set(ld.x, ld.y, ld.z).multiplyScalar(10));
      camera.position.lerpVectors(tp, G.eye, lieT); G.camLook.lerpVectors(tl, fl, lieT); camera.lookAt(G.camLook); const f = fov + (LOOK.fov - fov) * lieT; if (Math.abs(camera.fov - f) > 1e-3) { camera.fov = f; camera.updateProjectionMatrix(); }
      world.horizon.visible = G.camKind !== 'sky'; world.fog.near = 70 + 90 * lieT; world.fog.far = 300 + 200 * lieT; world.update(G.time, camera);
      // orbs
      const fade = Math.max(0, Math.min(1, (ride.lieK - 0.55) / 0.45)); const hall = hallById(ride.hall);
      if (ride.mode === 'lie' || ride.mode === 'rise') { const need = stepOrbPlan(plan, dt).needMore; if (need > 0 && ride.mode === 'lie') refill(); }
      if (G.wish && plan.orbs.some((x) => x.orb.workId === G.wish)) { tapOrb(plan, G.wish); G.wish = null; } if (ride.mode === 'ride' || !hall || hall.kind !== 'oshi') G.wish = null;
      if ((ride.mode === 'stand' || ride.mode === 'walk') && hall?.kind === 'oshi' && !G.empty && plan.orbs.length + plan.queue.length < 8) refill(); /* the card row under the arrival view shows this favourite's latest works */
      if (ride.mode === 'lie') stepShowtime(plan, show, dt); else if (show.on) { show.on = false; }
      crowd.update(G.time, ride.lieK < 0.9);
      orbs.update(plan, { eye: G.eye, bodyYaw: G.bodyYaw, fade: ride.mode === 'rise' ? Math.min(fade, ride.lieK) : fade, t: G.time, reduced: G.reduced, ground: gy });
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
      const u: Ui = { door: houseHasDoor(world.stage), showtime: show.on, crowd: crowd.count(), mode: ride.mode, hall: ride.hall, title: o?.title ?? null, genre: o ? genreOf(o.genre)?.word ?? null : null, phase: pl?.state ?? 'none', progress: pl && o ? Math.min(1, pl.t / o.durationSec) : 0, kept: !!pl?.kept, toast: G.toast?.text ?? null, reduced: G.reduced, ready: board.kind() !== 'loading' && (!!board.rider || !!p.noRider || board.kind() === 'placeholder'), lieK: Math.round(ride.lieK * 20) / 20, empty: G.empty && (ride.mode === 'lie'), works: (ride.mode === 'stand' || ride.mode === 'walk') && hallById(ride.hall)?.kind === 'oshi' ? [...plan.orbs.map((o) => ({ id: o.orb.workId, title: o.orb.title, genre: o.orb.genre, live: true })), ...plan.queue.map((o) => ({ id: o.workId, title: o.title, genre: o.genre, live: false }))].slice(0, 8) : [] };
      const key = JSON.stringify([u.works.map((w) => w.id + (w.live ? '1' : '0')).join(','), u.door, u.showtime, u.crowd, u.mode, u.hall, u.title, u.phase, Math.round(u.progress * 40), u.kept, u.toast, u.reduced, u.ready, u.lieK, u.empty]); if (key !== G.lastKey) { G.lastKey = key; setUi(u); }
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
    const doTap = (x: number, y: number) => {
      if (ride.mode === 'stand') { const gp = groundAt(x, y); if (nearHouse(gp)) goDoor(ride, world.stage); else if (gp) relocate(ride, gp.x, gp.z); return 'none'; }
      if (ride.mode === 'lie') {
        const r = rect(); const hit = pickScreen(orbs.project(camera, r.width, r.height).map((o) => ({ id: o.id, x: o.x, y: o.y, r: o.r })), x - r.left, y - r.top, 36);
        if (hit) { const res = tapOrb(plan, hit); if (res === 'kept') { toastNow(T.kept); void p.source.keep(hit); } return res; }
        const gp = groundAt(x, y); if (nearHouse(gp)) { goDoor(ride, world.stage); return 'none'; } if (gp) { const h = hallById(ride.hall); if (h && Math.hypot(gp.x - h.cx, gp.z - h.cz) < h.R) relocate(ride, gp.x, gp.z); }
        return 'none';
      }
      const pl = plan.playing; if (pl) { if (tapOrb(plan, pl.orb.workId) === 'kept') toastNow(T.kept); }
      return 'none';
    };
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('[data-ui]')) return; down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false }; if (ride.mode === 'ride') { const gp = groundAt(e.clientX, e.clientY); if (nearHouse(gp)) goDoor(ride, world.stage); else if (gp) setTarget(ride, gp.x, gp.z); } };
    const onMove = (e: PointerEvent) => { if (!down) return; const dx = e.clientX - down.lx, dy = e.clientY - down.ly; down.lx = e.clientX; down.ly = e.clientY; if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) down.moved = true; if (ride.mode === 'lie' && down.moved) dragLook(look, -dx, dy); else if (ride.mode === 'ride' && down.moved && !ride.wantDoor) { const gp = groundAt(e.clientX, e.clientY); if (gp) setTarget(ride, gp.x, gp.z); } };
    const onUp = (e: PointerEvent) => { const d = down; down = null; if (!d || d.moved) return; doTap(e.clientX, e.clientY); };
    const noScroll = (e: TouchEvent) => e.preventDefault(); el.addEventListener('touchmove', noScroll, { passive: false }); el.style.overscrollBehavior = 'none';
    el.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    api.current = { press: (k, a) => { if (k === 'stand') { stopPlaying(plan); show.on = false; standUp(ride); } else if (k === 'show') { show.on = !show.on; } else if (k === 'door') { goDoor(ride, world.stage); } else if (k === 'taste') { const id = String(a); if (!plan.orbs.some((x) => x.orb.workId === id)) { G.wish = id; /* the orbs are not flying yet (the rider is still walking in): pick it the moment they are */ } else if (tapOrb(plan, id) === 'kept') toastNow(T.kept); } else if (k === 'reduced') G.reduced = !!a; pushUi(); } };
    if (p.anchorRef) p.anchorRef.current = () => { const r = rect(); const q = new THREE.Vector3(ride.x, groundHeight(ride.x, ride.z) + RIDER_H * 0.6, ride.z).project(camera); const h = new THREE.Vector3(ride.x, groundHeight(ride.x, ride.z) + RIDER_H * 1.2, ride.z).project(camera); return { x: r.left + (q.x * 0.5 + 0.5) * r.width, y: r.top + (-q.y * 0.5 + 0.5) * r.height, h: Math.abs(h.y - q.y) * 0.5 * r.height * 2 }; };
    const w = window as unknown as { __venus?: VenusApi; __venusScene?: THREE.Scene };
    if (p.manual) { w.__venusScene = world.scene; (w as unknown as { __venusShot?: unknown }).__venusShot = (x: number, y: number, z: number, lx: number, ly: number, lz: number, fov: number) => { camera.position.set(x, y, z); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(lx, ly, lz); draw(); }; }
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
    w.__venus = api2; void ALL_HALLS;
    return () => { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('touchmove', noScroll); el.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); board.dispose(); fig?.dispose(); furn.dispose(); orbs.dispose(); crowd.dispose(); world.dispose(); renderer.dispose(); renderer.domElement.remove(); if (p.anchorRef) p.anchorRef.current = null; delete w.__venus; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const P = (k: string, a?: unknown) => api.current?.press(k, a);
  const btn = { pointerEvents: 'auto' as const, border: '2px solid #d9c6ee', background: 'rgba(255,250,254,0.95)', color: '#6e5a86', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '12px 26px', boxShadow: '0 6px 18px rgba(120,70,60,0.2)' };
  const hall = ui.hall ? hallById(ui.hall) : null; const gw = hall?.genre ? genreOf(hall.genre)?.word : null;
  return (
    <div ref={host} data-testid="venus-play" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', background: '#f6d6bf', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: 0.09, mixBlendMode: 'multiply', backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.55  0 0 0 0 0.45  0 0 0 0 0.6  0 0 0 0.9 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")` }} />
      <div ref={labels} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>{Array.from({ length: 9 }, (_, i) => <div key={i} style={{ position: 'absolute', left: 0, top: 0, opacity: 0, whiteSpace: 'nowrap', fontSize: 13, fontWeight: 700, color: '#6a4a46', background: 'rgba(255,250,254,0.86)', borderRadius: 999, padding: '3px 10px' }} />)}</div>
      {p.onExit && <button data-ui style={{ ...btn, position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', padding: '6px 16px' }} onClick={p.onExit} aria-label={T.back}>‹</button>}
      <div style={{ position: 'absolute', right: 12, top: 'max(12px, env(safe-area-inset-top))', display: 'flex', gap: 8, pointerEvents: 'none' }}><button data-ui data-testid="calm" style={{ ...btn, padding: '6px 14px', fontSize: 14, opacity: ui.reduced ? 1 : 0.7 }} onClick={() => P('reduced', !ui.reduced)} aria-pressed={ui.reduced}>{T.calm}</button></div>
      {hall && ui.mode !== 'ride' && <div style={{ position: 'absolute', left: 0, right: 0, top: 'max(58px, calc(env(safe-area-inset-top) + 46px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(255,250,254,0.88)', color: '#6e5a86', borderRadius: 999, padding: '4px 16px', fontWeight: 700, fontSize: 14 }}>{hall.kind === 'my' ? T.myHall : gw}</div></div>}
      {ui.title && (ui.phase === 'coming' || ui.phase === 'playing' || ui.phase === 'ended') && <div data-testid="card" style={{ position: 'absolute', left: 16, right: 16, bottom: 'max(96px, calc(env(safe-area-inset-bottom) + 84px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(255,250,254,0.94)', color: '#6a4a46', borderRadius: 22, padding: '10px 18px', textAlign: 'center', border: '2px solid #d9c6ee', minWidth: 220 }}><div style={{ fontWeight: 800, fontSize: 17 }}>{ui.title}</div><div style={{ fontSize: 12, opacity: 0.75, marginTop: 2 }}>{ui.genre}</div><div style={{ height: 4, borderRadius: 2, background: '#efd9bd', marginTop: 8 }}><div style={{ height: 4, borderRadius: 2, width: `${ui.progress * 100}%`, background: '#e98f84' }} /></div><div style={{ fontSize: 12, marginTop: 6 }}>{ui.kept ? T.kept : T.keepHint}</div></div></div>}
      {ui.works.length > 0 && <div data-testid="work-cards" style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(86px, calc(env(safe-area-inset-bottom) + 76px))', display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 76px))', gap: 6, justifyContent: 'center', padding: '0 10px', pointerEvents: 'none' }}>{ui.works.map((w, i) => { const gi = Math.max(0, VENUS_GENRES.findIndex((g) => g.id === w.genre)); return <button key={w.id} data-ui data-testid={`work-${i}`} aria-label={w.title} onClick={() => api.current?.press('taste', w.id)} style={{ pointerEvents: 'auto', height: 64, borderRadius: 16, border: '2px solid rgba(255,255,255,0.9)', background: 'rgba(255,250,254,0.88)', padding: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, opacity: w.live ? 1 : 0.55 }}><span style={{ width: 40, height: 40, backgroundImage: 'url(/venus/cookies.webp)', backgroundSize: '400% 200%', backgroundPosition: `${(gi % 4) * 33.3333}% ${Math.floor(gi / 4) * 100}%`, filter: 'drop-shadow(0 2px 2px rgba(110,70,50,0.35))' }} /><span style={{ fontSize: 9, fontWeight: 700, color: '#6e5a86', maxWidth: 70, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{w.title}</span></button>; })}</div>}
      {ui.toast && <div style={{ position: 'absolute', left: 0, right: 0, top: '38%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(255,250,254,0.95)', color: '#6e5a86', borderRadius: 999, padding: '8px 20px', fontWeight: 700 }}>{ui.toast}</div></div>}
      {ui.empty && <div style={{ position: 'absolute', left: 0, right: 0, top: '40%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(255,250,254,0.92)', color: '#6e5a86', borderRadius: 999, padding: '8px 20px' }}>{T.empty}</div></div>}
      {(ui.mode === 'lie' || ui.mode === 'walk' || ui.mode === 'stand') && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(24px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 10, pointerEvents: 'none' }}>{(ui.mode === 'lie' || ui.mode === 'stand') && ui.door && <button data-ui data-testid="house" style={{ ...btn, padding: '12px 20px' }} onClick={() => P('door')}>{T.house}</button>}{ui.mode === 'lie' && <button data-ui data-testid="show" style={{ ...btn, padding: '12px 20px', opacity: ui.showtime ? 1 : 0.82, background: ui.showtime ? 'rgba(255,232,214,0.98)' : btn.background }} onClick={() => P('show')} aria-pressed={ui.showtime}>{ui.showtime ? T.showOn : T.show}</button>}<button data-ui data-testid="stand" style={btn} onClick={() => P('stand')}>{ui.mode === 'stand' ? T.ride : T.stand}</button></div>}
    </div>
  );
}
