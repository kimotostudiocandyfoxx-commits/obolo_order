'use client';
// My Mars, lab scene (MARS-DESIGN-V2 round 3): ride the popcorn cart Bati over the small desert planet, stop at a 推しシアター (1st tap on a film = a taste of about 3 s on the card, 2nd tap = keep), or go through the door of マイシアター (MarsInterior).
// One WebGL canvas + a thin DOM overlay; the state is pure (lib/marsplay/*), ?manual=1 hands the clock to window.__mars.step (QA).
import { useEffect, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { MOVE, MY_SITE, OSHI_SITES, RIDER_H, START, ALL_SITES, MARS_GENRES, siteById, type MarsGenreId } from '@/lib/marsplay/config';
import { createRide, goalOf, leave, setTarget, stepRide } from '@/lib/marsplay/ride';
import { meetSpot, placeAround, placeOver, type Floating } from '@/lib/marsplay/around';
import { groundHeight } from '@/lib/marsplay/ground';
import type { MarsFilm, MarsSource } from '@/lib/marsplay/types';
import { CUES, cueOfMode, type Cue } from '@/lib/marsplay/cues';
import { marsKnobs, marsTier } from '@/lib/marsplay/tier';
import { armPlanetSound, playSample, playSfx } from '@/lib/planetTemplate/sfx';
import { reportGlOk } from '@/lib/gl/report';
import { createAnimalFig, HERO_FIG_H } from '@/components/moon3d/animalHero';
import { rayOnPlanet } from '@/components/uranusBalloon/kit';
import { createWorld } from './world';
import type { FocusView } from '@/components/meadow/cutin/MeadowFocus';
import type { MapView } from '@/components/planet/plaza/PlazaHud';
import { useKeySteer, type SteerInput } from '@/lib/input/parity';
import { NO_STEER, createPress, steerTarget, tapHit } from '@/lib/planet/plaza/press';
import { loadCart } from './cart';

/** what the shared screen pieces ask of the scene */
export type MarsView = FocusView & { ready(): boolean; map(): MapView; /** glide back to the start */ home(): void };
export type MarsPlayProps = { source: MarsSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; stage?: number; start?: 'ride' | 'watch' | 'door'; /** the oshi theatre to stand at with start 'watch' */ startSite?: string; reducedMotion?: boolean; noRider?: boolean; /** the cart has reached a tapped film / has gone away from it */ onReach?: (f: MarsFilm) => void; onAway?: () => void; /** kept: no longer in the air */ gone?: ReadonlySet<string>; /** whose plaza */ host?: string; viewRef?: MutableRefObject<MarsView | null>; /** go into the theatre the visitor stands at ('my' or 'oshi-...') */ onHouse?: (site: string) => void; anchorRef?: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null> };
/** the follow camera: high enough to see the ring of theatres behind My Theatre and the round edge of the planet (marsG2, marsR1-R4). It never turns. ?cam=up,back,aimY,aimZ,fov for QA */
const CAM = (() => { const c = { up: 13.6, back: 16.6, aimY: 0.5, aimZ: 13, fov: 58 }; const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('cam'); if (q) { const v = q.split(','); (['up', 'back', 'aimY', 'aimZ', 'fov'] as const).forEach((k, i) => { if (v[i] && Number.isFinite(Number(v[i]))) c[k] = Number(v[i]); }); } return c; })();
export const INK = '#8a5566';
export const PILL: React.CSSProperties = { pointerEvents: 'auto', border: '2px solid #f3c6cf', background: 'rgba(255,250,246,0.95)', color: INK, borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '12px 26px', boxShadow: '0 6px 18px rgba(150,80,100,0.18)' };
export const FONT = '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif';

export function MarsPlay(p: MarsPlayProps) {
  const host = useRef<HTMLDivElement>(null), branch = useRef<HTMLImageElement>(null), P = useRef(p); P.current = p; const keys = useRef<SteerInput>({ ...NO_STEER }); useKeySteer(keys);
  useEffect(() => {
    const el = host.current!; let dead = false, raf = 0; const K = marsKnobs(marsTier()); const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); r.setPixelRatio(Math.min(window.devicePixelRatio || 1, K.dpr)); const cv = r.domElement; el.prepend(cv); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const world = createWorld({ stage: p.stage ?? 8 }), cam = new THREE.PerspectiveCamera(CAM.fov, 0.46, 0.3, 1500); const cart = loadCart(p.avatar.animal, p.avatar.colour, p.avatar.look ?? null, !!p.noRider); world.scene.add(cart.root);
    const fig = p.noRider ? null : createAnimalFig({ animal: p.avatar.animal, colour: p.avatar.colour, look: p.avatar.look ?? 'normal' }); const holder = new THREE.Group(); world.scene.add(holder); if (fig) { fig.root.scale.setScalar(RIDER_H / HERO_FIG_H); holder.add(fig.root); fig.root.visible = false; }
    let around: MarsFilm[] = [], worldReady = false, cartReady = false; void world.ready.then(() => { worldReady = true; }); void cart.ready.then(() => { cartReady = true; }); void p.source.around(K.films, p.host).then((f) => { around = f; }).catch(() => undefined);
    const here = (f: MarsFilm) => !P.current.gone?.has(f.id); const over = new Map<string, MarsFilm[]>(); /** that theatre's films within 88 h (asked for once, when the visitor comes near) */ const flying = (g: MarsGenreId): MarsFilm[] => { const l = over.get(g); if (l) return l; over.set(g, []); void p.source.flying(g, 4).then((f) => { over.set(g, f); }).catch(() => undefined); return []; };
    const disarm = p.manual ? () => undefined : armPlanetSound(); const cues: Partial<Record<Cue, number>> = {}; const cue = (c: Cue) => { cues[c] = (cues[c] ?? 0) + 1; if (p.manual) return; const q = CUES[c]; if ('sfx' in q) playSfx(q.sfx, true); else playSample(q.sample, q.level); };
    const ride = createRide(START.x, START.z, START.heading); const G = { t: 0, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, x: START.x as number, z: START.z as number, up: CAM.up, back: CAM.back, ahead: CAM.aimZ, aim: CAM.aimY, stage: p.stage ?? 8, on: true, inside: false, over: undefined as string | undefined, overT: 0, meet: null as { film: MarsFilm; x: number; z: number } | null, at: null as { x: number; z: number } | null, /** after stepping back into the cart */ then: null as (() => void) | null, steer: false }; const stat = { calls: 0, tris: 0 }; let ok = false;
    const stand = (id: string, mode: 'door' | 'watch') => { const s = siteById(id)!, g = goalOf(s, 8)!; ride.mode = mode; ride.site = id; ride.x = g.x; ride.z = g.z; ride.heading = Math.PI; ride.rideK = 0; }; if (p.start === 'door') stand('my', 'door'); else if (p.start === 'watch') stand(p.startSite ?? 'oshi-dance', 'watch');
    /** through the door: the host wipes and shows the inside */
    const enter = () => { if (G.inside || (ride.mode !== 'watch' && ride.mode !== 'door') || !ride.site) return; G.inside = true; cue('door'); p.onHouse?.(ride.site); };
    let mode = ride.mode; G.x = ride.x; G.z = ride.z; const size = () => { const b = el.getBoundingClientRect(), w = Math.max(1, b.width), h = Math.max(1, b.height); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; size(); const ro = new ResizeObserver(size); ro.observe(el);
    const press = createPress(); const hero = () => { const b = el.getBoundingClientRect(), q = world.onScreen(new THREE.Vector3(ride.x, 1.2, ride.z), cam); return { x: b.left + q.x * b.width, y: b.top + q.y * b.height }; };
    /** do it in the cart: now, or after getting in */
    const riding = (f: () => void) => { if (ride.mode === 'ride') f(); else if (ride.mode === 'watch' || ride.mode === 'door') { G.then = f; G.inside = false; leave(ride); } };
    const control = () => { // the finger (or the keys) held = ride that way, let go = stop
      const st = keys.current.hold ? keys.current : press.steer(performance.now(), hero()), t = steerTarget(ride, st); if (t) { G.meet = null; G.steer = true; if (ride.mode === 'ride') { const k = Math.min(1, 44 / Math.max(1, Math.hypot(t.x, t.z))); setTarget(ride, t.x * k, t.z * k, { free: true }); } else riding(() => undefined); } else if (G.steer) { G.steer = false; if (ride.mode === 'ride' && !G.meet) ride.target = null; }
      if (G.meet && ride.mode === 'ride' && (!ride.target || Math.hypot(G.meet.x - ride.x, G.meet.z - ride.z) < 1)) { const f = G.meet.film; ride.target = null; G.at = { x: ride.x, z: ride.z }; G.meet = null; P.current.onReach?.(f); } if (G.at && Math.hypot(G.at.x - ride.x, G.at.z - ride.z) > 5) { G.at = null; P.current.onAway?.(); }
    };
    const tick = (dt: number) => {
      G.t += dt; control(); stepRide(ride, dt, { stage: G.stage, reduced: G.reduced }); const cm = cueOfMode(mode, ride.mode); if (cm) cue(cm); const came = mode !== ride.mode; mode = ride.mode; if (came && (mode === 'watch' || mode === 'door')) enter(); if (came && mode === 'ride' && G.then) { const f = G.then; G.then = null; f(); } const on = ride.mode === 'ride' || ride.mode === 'mount', s = siteById(ride.site), oshi = s?.kind === 'oshi'; const gy = groundHeight(ride.x, ride.z);
      cart.setRidden(on, ride.rideK); if (on) { cart.root.position.set(ride.x, gy, ride.z); cart.root.rotation.y = ride.heading; cart.lean(-Math.max(-1, Math.min(1, ride.yawRate / 1.2)) * 0.05); } else { const sx = oshi ? 3.1 : 3.4; cart.root.position.set(ride.x + sx, gy, ride.z + 1.4); cart.root.rotation.y = -0.45; cart.lean(0); }
      if (fig) { fig.root.visible = fig.loaded() && !on; fig.drive(dt, ride.mode === 'walk' || ride.mode === 'dismount' ? Math.max(ride.speed, ride.mode === 'walk' ? MOVE.walk : 0) : 0, ride.heading, RIDER_H, { idle: ride.mode !== 'walk' }); holder.position.set(ride.x, gy, ride.z); holder.rotation.y = ride.heading; }
      const close = s && (ride.mode === 'watch' || ride.mode === 'walk' || ride.mode === 'door'); const tx = close ? s.cx + (oshi ? 0 : s.stand.x * 0.35) : ride.x, tz = close ? s.cz + s.stand.z : ride.z; const k = 1 - Math.exp(-dt * (G.reduced ? 30 : 3.4)), k2 = 1 - Math.exp(-dt * 2.2);
      G.x += (tx - G.x) * k; G.z += (tz - G.z) * k; const want = close ? (oshi ? [6.6, 10.7, 4.5, 2.1] : [9, 13, 6, 2.2]) : [CAM.up, CAM.back, CAM.aimZ, CAM.aimY]; G.up += (want[0] - G.up) * k2; G.back += (want[1] - G.back) * k2; G.ahead += (want[2] - G.ahead) * k2; G.aim += (want[3] - G.aim) * k2;
      cam.position.set(G.x, G.up, G.z + G.back); cam.lookAt(G.x, G.aim, G.z - G.ahead); cam.updateMatrixWorld(); { // films of the last 88 h: over the oshi theatre one stands at or rides past, otherwise over My Theatre
        const by = close ? (oshi ? s : null) : Math.hypot(G.x, G.z) > 15 ? OSHI_SITES.find((o) => Math.hypot(o.cx - G.x, o.cz - G.z) < 9.5 && o.cz < G.z + 2) ?? null : null; if (by?.id !== G.over) { G.over = by?.id; G.overT = G.t; } const fl = by ? flying(by.genre!).filter(here) : null;
        if (by && fl) world.setFloating(placeOver(fl, by, G.t, G.reduced, G.reduced ? 1 : Math.min(1, 0.2 + (G.t - G.overT) * 2)), false); else world.setFloating(by || G.z < 3 ? [] : placeAround(around.filter(here), G.t, K.films, G.reduced), true); }
       world.update(G.t, cam, G.reduced, { x: G.x, z: G.z }); cart.update(dt, cam);
      if (!ok && worldReady) { ok = true; reportGlOk('mars'); } if (on !== G.on) { G.on = on; if (branch.current) branch.current.style.opacity = on ? '1' : '0'; }
    };
    const draw = () => { r.render(world.scene, cam); stat.calls = Math.max(stat.calls, r.info.render.calls); stat.tris = Math.max(stat.tris, r.info.render.triangles); }; let prev = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now; tick(dt); draw(); }; if (p.manual) { tick(1 / 60); draw(); } else raf = requestAnimationFrame(loop);
    const ray = new THREE.Raycaster();
    /** the place on the screen (CSS px) of a flat-world point, as the planet bends it */
    const scr = (x: number, y: number, z: number) => { const b = el.getBoundingClientRect(), q = world.onScreen(new THREE.Vector3(x, y, z), cam); return { x: b.left + q.x * b.width, y: b.top + q.y * b.height, z: q.z }; };
    const things = () => world.films().map((o, i) => { const c = scr(o.position.x, o.position.y, o.position.z), e = scr(o.position.x + o.scale.x / 2, o.position.y + o.scale.y / 2, o.position.z); return { id: String(i), x: c.x, y: c.y, z: c.z, w: Math.abs(e.x - c.x) * 2, h: Math.abs(e.y - c.y) * 2, film: o.userData.film as MarsFilm, at: o.position.x }; }).filter((b) => b.z < 1);
    const doors = () => ALL_SITES.map((s, uid) => { const my = s.kind === 'my', top = my ? 6 : 5, c = scr(s.cx, top / 2, s.cz), e = scr(s.cx + (my ? 6 : 3.3), top, s.cz); return { uid, id: s.id, kind: my ? 'home' as const : 'tree' as const, x: c.x, y: c.y, z: c.z, w: Math.abs(e.x - c.x) * 2, h: Math.abs(e.y - c.y) * 2, dist: Math.hypot(ride.x - s.cx - s.stand.x, ride.z - s.cz - s.stand.z) }; }).filter((b) => b.z < 1);
    const toDoor = (id: string) => { const s = siteById(id); if (!s) return; G.meet = null; if (ride.site === id && (ride.mode === 'watch' || ride.mode === 'door')) return enter(); cue('start'); riding(() => setTarget(ride, s.cx, s.cz)); };
    /** ride to a film and open its card there; standing at it already = at once */
    const toFilm = (f: MarsFilm, x: number) => { const s = siteById(G.over ?? null), m = meetSpot({ x }, s); cue('look'); if (Math.hypot(m.x - ride.x, m.z - ride.z) < (ride.mode === 'ride' ? 2 : 4.5)) { ride.target = null; G.at = { x: ride.x, z: ride.z }; P.current.onReach?.(f); return; } riding(() => { G.meet = { film: f, ...m }; setTarget(ride, m.x, m.z, { free: true, path: true, dash: true }); }); };
    const pick = (x: number, y: number) => { const t = things(), h = tapHit({ things: t, doors: doors() }, x, y); if (h?.kind === 'thing') { const o = t.find((q) => q.id === h.id)!; toFilm(o.film, o.at); } else if (h?.kind === 'door') toDoor(h.id); };
    const pd = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('[data-ui]')) press.down(e.pointerId, e.clientX, e.clientY, performance.now()); }, pm = (e: PointerEvent) => press.move(e.pointerId, e.clientX, e.clientY), pu = (e: PointerEvent) => { if (press.up(e.pointerId, e.clientX, e.clientY, performance.now(), e.type === 'pointercancel')) pick(e.clientX, e.clientY); }, no = (e: TouchEvent) => { if (!(e.target as HTMLElement).closest('[data-scroll]')) e.preventDefault(); };
    el.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu); el.addEventListener('touchmove', no, { passive: false });
    const keyFilm = (e: Event) => { const o = things()[(e as CustomEvent<{ id: number }>).detail.id]; if (o) toFilm(o.film, o.at); }, keyDoor = (e: Event) => { const s = ALL_SITES[(e as CustomEvent<{ uid: number }>).detail.uid]; if (s) toDoor(s.id); }; window.addEventListener('meadow:frameTap', keyFilm); window.addEventListener('meadow:doorTap', keyDoor);
    const view: MarsView = {
      ready: () => worldReady && cartReady, frames: () => things().map((t) => ({ id: Number(t.id), x: t.x, y: t.y, d: Math.max(t.w, t.h) })), doors, home: () => { G.meet = null; cue('start'); riding(() => setTarget(ride, START.x, START.z, { free: true, path: true, dash: true })); },
      map: () => ({ radius: 46, me: { x: ride.x, z: ride.z }, places: ALL_SITES.map((s) => ({ x: s.cx, z: s.cz, my: s.kind === 'my', colour: s.kind === 'my' ? '#ee8fa8' : MARS_GENRES.find((g) => g.id === s.genre)!.hex })), things: world.films().map((o) => ({ x: o.position.x, z: o.position.z, colour: '#d9a860' })) }),
    }; if (p.viewRef) p.viewRef.current = view;
    if (p.anchorRef) p.anchorRef.current = () => { const b = el.getBoundingClientRect(), a = world.onScreen(new THREE.Vector3(ride.x, RIDER_H * 0.9, ride.z), cam), h = world.onScreen(new THREE.Vector3(ride.x, RIDER_H * 1.5, ride.z), cam); return { x: b.left + a.x * b.width, y: b.top + a.y * b.height, h: Math.abs(a.y - h.y) * b.height * 1.7 }; };
    const W = window as unknown as { __mars?: unknown }; const q = {
      step(sec: number, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n; i++) tick(1 / hz); draw(); }, go: (x: number, z: number) => setTarget(ride, x, z), leave: () => { G.inside = false; leave(ride); }, door: toDoor, things, pick, home: view.home, stage: (n: number) => { G.stage = n; world.setStage(n); }, enter,
      tp: (x: number, z: number, h?: number) => { ride.x = G.x = x; ride.z = G.z = z; ride.mode = 'ride'; ride.target = null; ride.site = null; ride.rideK = 1; ride.speed = 0; if (h !== undefined) ride.heading = h; },
      state: () => ({ mode: ride.mode, site: ride.site, x: +ride.x.toFixed(2), z: +ride.z.toFixed(2), stage: G.stage, ready: worldReady && cartReady && (!fig || fig.loaded()), rider: !!cart.rider, cues }),
      parts: () => { const o: Record<string, number> = {}; world.scene.traverseVisible((x) => { const m = x as THREE.Mesh; if (!m.isMesh) return; let k: THREE.Object3D = m; while (k.parent && k.parent !== world.scene) k = k.parent; const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; const key = k.name || k.type; o[key] = (o[key] ?? 0) + Math.round(n * (m instanceof THREE.InstancedMesh ? m.count : 1)); }); return o; }, stats: () => ({ calls: r.info.render.calls, tris: r.info.render.triangles, maxCalls: stat.calls, maxTris: stat.tris, tex: r.info.memory.textures, ...world.info() }),
    }; W.__mars = q;
    return () => { dead = true; disarm(); cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('meadow:frameTap', keyFilm); window.removeEventListener('meadow:doorTap', keyDoor); if (p.viewRef?.current === view) p.viewRef.current = null; el.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu); el.removeEventListener('touchmove', no); cart.dispose(); fig?.dispose(); world.dispose(); r.dispose(); cv.remove(); if (W.__mars === q) delete W.__mars; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={host} data-testid="mars-play" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', background: '#f7d3e2', fontFamily: FONT, userSelect: 'none', WebkitUserSelect: 'none' }}>
      <img ref={branch} src="/mars/branch.webp" alt="" draggable={false} style={{ position: 'absolute', left: -14, top: -10, width: 'min(42vw, 240px)', pointerEvents: 'none', transition: 'opacity .5s' }} />
    </div>
  );
}
