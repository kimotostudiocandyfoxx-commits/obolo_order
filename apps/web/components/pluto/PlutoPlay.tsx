'use client';
// My Library of Pluto, v0 lab scene (PLUTO-DESIGN-V2): ride the snow sled through the snowfall, stop at a book place (sit at its bench, tap a floating book), or go in My Library (the inside is PlutoInterior).
// One WebGL canvas + a thin DOM overlay. State is pure (lib/pluto/*) and advanced by tick(dt); ?manual=1 hands the clock to window.__pluto.step (deterministic QA). Procedural stand-ins: the look is decided by the concept rounds.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { ALL_SITES, LIBRARY, MOVE, MY_SITE, OSHI_RING_R, OSHI_SITES, PLUTO_GENRES, RIDER_H, START, genreOf, hasDoor, siteById } from '@/lib/pluto/config';
import { groundHeight, groundSlope } from '@/lib/pluto/terrain';
import { createRide, goalOf, leave, setTarget, stepRide } from '@/lib/pluto/ride';
import { placeAround, placeBeside, type Floating } from '@/lib/pluto/around';
import { tasteOf } from '@/lib/pluto/reader';
import { PlazaCard } from '@/components/planet/plaza/PlazaCard';
import { PlazaHud, type MapView } from '@/components/planet/plaza/PlazaHud';
import { usePlazaCard } from '@/lib/planet/plaza/usePlazaCard';
import type { WorkReader } from '@/lib/planet/plaza/rules';
import type { PlutoBook, PlutoSource } from '@/lib/pluto/types';
import { plutoTierSettings } from '@/lib/pluto/tier';
import { reportGlOk } from '@/lib/gl/report';
import { createAnimalFig, HERO_FIG_H } from '@/components/moon3d/animalHero';
import { rayOnSphere } from '@/lib/planet/sphereGround';
import { PLUTO_K } from '@/lib/planet/sphereGround';
import { createWorld } from './world';
import { CARD_CLEAR } from './cards';
import { loadPenguinBati } from './penguin';

export type PlutoPlayProps = {
  source: PlutoSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; stage?: number;
  /** QA start: ride (outside), nook (sitting at the first oshi place), door (standing at My Library's door) */ start?: 'ride' | 'nook' | 'door'; reducedMotion?: boolean; noRider?: boolean;
  /** the rider reached My Library's door: the host shows the inside */ onHouse?: () => void; onExit?: () => void; /** tap an oshi library's building while at its place: the host shows its reading room */ onEnter?: (siteId: string) => void;
  anchorRef?: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
};
type Ui = { mode: string; site: string | null; door: boolean; ready: boolean; reduced: boolean; shown: boolean };
export type PlutoApi = {
  step(sec: number, hz?: number): void; state(): Record<string, unknown>; stats(): Record<string, unknown>; go(x: number, z: number): void; tp(x: number, z: number, heading?: number): void; enter(id?: string): void; leave(): void; stage(n: number): void; setReduced(b: boolean): void; door(): boolean;
  tapBook(i: number): string; flush(): Promise<void>;
};
/** the follow camera: LOW and close so the limb of the sphere shows (the horizon dips to atan(2 sqrt(h k)) below level, section 22); the WIDE fov makes the limb read as an arc (it sags about sqrt(h k) tan^2(half fov) at the sides) */
const CAM0 = { up: 13, back: 10, aimY: 6.5, aimZ: 3, fov: 90 };
/** QA: ?cam=up,back,aimY,aimZ,fov overrides the camera (empty field keeps the default) */
const CAM = (() => { const c = { ...CAM0 }; const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('cam'); if (q) { const v = q.split(','); (['up', 'back', 'aimY', 'aimZ', 'fov'] as const).forEach((k, i) => { if (v[i] !== undefined && v[i] !== '' && Number.isFinite(Number(v[i]))) c[k] = Number(v[i]); }); } return c; })();
const readBook: WorkReader<PlutoBook> = (b) => ({ id: b.id, title: b.title, cover: '', postedAt: b.postedAt, authorId: b.author.userId, authorName: b.author.displayName });

export function PlutoPlay(p: PlutoPlayProps) {
  const host = useRef<HTMLDivElement>(null);
  const [ui, setUi] = useState<Ui>({ mode: 'ride', site: null, door: true, ready: false, reduced: !!p.reducedMotion, shown: false });
  const [puff, setPuff] = useState<{ x: number; y: number; k: number } | null>(null);
  const card = usePlazaCard<PlutoBook>({ planet: 'pluto', read: readBook, onKeep: (b) => void p.source.keep(b.id) }); const cardRef = useRef(card); cardRef.current = card;
  const api = useRef<{ press: (k: string, a?: unknown) => void; tapBook: (i: number) => string; map: () => MapView } | null>(null);
  useEffect(() => {
    const el = host.current!; let disposed = false; let raf = 0; const tierS = plutoTierSettings();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tierS.maxDpr)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.prepend(renderer.domElement); const cv = renderer.domElement; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const world = createWorld({ stage: p.stage ?? 8 }); const camera = new THREE.PerspectiveCamera(CAM.fov, 0.46, 0.3, 1800);
    const sled = loadPenguinBati(p.avatar.animal, p.avatar.colour, p.avatar.look ?? null, !!p.noRider); world.scene.add(sled.root);
    const fig = p.noRider ? null : createAnimalFig({ animal: p.avatar.animal, colour: p.avatar.colour, look: p.avatar.look ?? 'normal' }); const holder = new THREE.Group(); holder.rotation.order = 'YXZ'; world.scene.add(holder);
    if (fig) { fig.root.scale.setScalar(RIDER_H / HERO_FIG_H); fig.root.position.y = 0; holder.add(fig.root); fig.root.visible = false; }
    let around: PlutoBook[] = []; void p.source.around(tierS.books).then((b) => { around = b; }).catch(() => undefined);
    const ride = createRide(START.x, START.z, START.heading);
    const G = { time: 0, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, cx: START.x as number, cy: 0, cz: START.z as number, uiAt: 0, lastKey: '', houseFired: false, cardFor: null as string | null, pull: 1, wantIn: null as string | null, entering: false, nearAll: {} as Record<string, PlutoBook[]>, floats: [] as Floating[], stage: p.stage ?? 8 };
    for (const os of OSHI_SITES) if (os.genre) void p.source.shelf(os.genre, 3).then((b) => { G.nearAll[os.id] = b; }).catch(() => undefined);
    const stats = { frames: 0, maxCalls: 0, maxTris: 0 }; let glOk = false;
    if (p.start === 'door') { ride.x = 0; ride.z = 20; ride.heading = Math.PI; setTarget(ride, 0, 0); for (let i = 0; i < 60 * 14 && ride.mode !== 'door'; i++) stepRide(ride, 1 / 60, { stage: G.stage }); ride.doorDone = false; G.houseFired = true; }
    if (p.start === 'nook') { const s = ALL_SITES[1]; ride.x = s.cx; ride.z = s.cz + s.R + 6; ride.heading = Math.PI; setTarget(ride, s.cx, s.cz); for (let i = 0; i < 60 * 20 && ride.mode !== 'nook'; i++) stepRide(ride, 1 / 60, { stage: G.stage }); }
    const resize = () => { const r = el.getBoundingClientRect(); const w = Math.max(1, r.width), h = Math.max(1, r.height); renderer.setSize(w, h, false); camera.aspect = w / h; /* keep the phone's horizontal field of view on wider screens (an iPad would otherwise show the oshi places cropped at its edges) */ camera.fov = Math.min(CAM.fov, (2 * Math.atan(Math.tan((CAM.fov * Math.PI) / 360) * 0.462 / Math.max(0.3, w / h)) * 180) / Math.PI); camera.updateProjectionMatrix(); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    const tick = (dt: number) => {
      G.time += dt; stepRide(ride, dt, { stage: G.stage, reduced: G.reduced }); const gy = groundHeight(ride.x, ride.z); const sl = groundSlope(ride.x, ride.z);
            sled.setRidden(ride.mode === 'ride' || ride.mode === 'mount', ride.sledK); sled.update(dt);
      if (ride.mode === 'ride' || ride.mode === 'mount') { sled.root.position.set(ride.x, gy, ride.z); sled.root.rotation.set(0, ride.heading, 0); void sl; sled.lean(Math.max(-1, Math.min(1, -ride.yawRate / 0.9)) * 0.1); }
      else { sled.lean(0); const ps = ride.mode === 'nook' || ride.mode === 'door' || ride.mode === 'walk' ? siteById(ride.site) : null; /* parked beside / behind the building, never on the camera's side: the arrival camera must not pass through it */ const bx = ps ? ps.cx - 3.4 : ride.x - Math.sin(ride.heading) * 2.6 + Math.cos(ride.heading) * 1.6, bz = ps ? ps.cz - 2.4 : ride.z - Math.cos(ride.heading) * 2.6 - Math.sin(ride.heading) * 1.6; sled.root.position.set(bx, groundHeight(bx, bz), bz); sled.root.rotation.set(0, ride.heading, 0); }
      if (fig) { fig.root.visible = fig.loaded() && ride.mode !== 'ride' && ride.mode !== 'mount'; fig.drive(dt, ride.mode === 'walk' || ride.mode === 'dismount' ? Math.max(ride.speed, ride.mode === 'walk' ? MOVE.walk : 0) : 0, ride.heading, RIDER_H, { idle: ride.mode !== 'walk' }); holder.position.set(ride.x, gy, ride.z); holder.rotation.y = ride.heading; }
      { G.floats = placeAround(around, G.time, tierS.books, G.reduced); for (const os of OSHI_SITES) if (Math.hypot(os.cx - G.cx, os.cz - G.cz) < 80) G.floats.push(...placeBeside(os, G.nearAll[os.id] ?? [], G.time, 3, G.reduced)); world.setFloating(G.floats, camera.position); }
      if (ride.doorDone && !G.houseFired) { G.houseFired = true; doorMoment(MY_SITE.cx + LIBRARY.door.x, MY_SITE.cz + LIBRARY.door.z, 1.2, () => p.onHouse?.()); }
      if (G.wantIn && ride.mode === 'nook' && ride.site === G.wantIn) { const os = siteById(G.wantIn); G.wantIn = null; if (os) doorMoment(os.cx, os.cz + 1.2, 1.0, () => p.onEnter?.(os.id)); }
      // camera: the plaza follow camera (no shake, no FOV push), eased; at a book place it settles a little closer on the place
      const nook = ride.mode === 'nook' ? siteById(ride.site) : null; G.pull += ((ride.mode === 'ride' ? 1 : 0.66) - G.pull) * (1 - Math.exp(-dt * (G.reduced ? 40 : 3))); const pull = G.pull; const tx = nook ? nook.cx : ride.x, tz = nook ? nook.cz + 4.6 : ride.z;
      const kk = 1 - Math.exp(-dt * (G.reduced ? 40 : 4)); G.cx += (tx - G.cx) * kk; G.cz += (tz - G.cz) * kk; G.cy += (gy - G.cy) * kk;
      camera.position.set(G.cx, G.cy + CAM.up * pull, G.cz + CAM.back * pull); camera.lookAt(G.cx, G.cy + CAM.aimY - (nook ? 1.6 : 0), G.cz - CAM.aimZ * (nook ? 0.1 : 1)); world.fog.near = 90; CARD_CLEAR.cam.copy(camera.position); CARD_CLEAR.rider.set(ride.x, 0, ride.z); world.update(G.time, camera, G.reduced, { x: G.cx, z: G.cz });
      const want = ride.mode === 'nook' ? ride.site : null; if (want !== G.cardFor) { G.cardFor = want; cardRef.current.leave(); }
      if (!glOk) { glOk = true; reportGlOk('pluto'); }
      G.uiAt += dt; if (G.uiAt > 0.08) { G.uiAt = 0; const u: Ui = { mode: ride.mode, site: ride.site, door: hasDoor(G.stage), ready: (!fig || fig.loaded()) && (p.noRider || !!sled.rider), reduced: G.reduced, shown: world.ready() || G.time > 9 }; const key = JSON.stringify(u); if (key !== G.lastKey) { G.lastKey = key; setUi(u); } }
    };
    const draw = () => { renderer.render(world.scene, camera); const i = renderer.info.render; stats.frames++; stats.maxCalls = Math.max(stats.maxCalls, i.calls); stats.maxTris = Math.max(stats.maxTris, i.triangles); };
    let prev = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now; tick(dt); draw(); };
    if (!p.manual) raf = requestAnimationFrame(loop); else { tick(1 / 60); draw(); }
    const rect = () => el.getBoundingClientRect();
    const groundAt = (cx: number, cy: number) => { const r = rect(); const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera); return rayOnSphere(rc.ray.origin, rc.ray.direction, { x: G.cx, z: G.cz }, PLUTO_K); };
    let down: { x: number; y: number } | null = null;
    const doorMoment = (wx: number, wz: number, h: number, done: () => void) => { if (G.entering) return; G.entering = true; const q = new THREE.Vector3(wx, groundHeight(wx, wz) + h - PLUTO_K * ((wx - G.cx) ** 2 + (wz - G.cz) ** 2), wz).project(camera), r = rect(); setPuff({ x: (q.x * 0.5 + 0.5) * r.width, y: (-q.y * 0.5 + 0.5) * r.height, k: 1 }); window.setTimeout(() => { done(); }, G.reduced ? 120 : 520); };
    const steer = (x: number, y: number) => { cardRef.current.leave(); G.wantIn = null; if (ride.mode === 'nook' || ride.mode === 'door') leave(ride); if (ride.mode !== 'ride') return; const gp = groundAt(x, y); if (gp) setTarget(ride, gp.x, gp.z); };
    const pickFloat = (cx: number, cy: number): number => { const r = rect(); let best = -1, bd = 44; G.floats.forEach((f, i) => { const q = new THREE.Vector3(f.x, f.y - PLUTO_K * ((f.x - G.cx) ** 2 + (f.z - G.cz) ** 2), f.z).project(camera); const d = Math.hypot(r.left + (q.x * 0.5 + 0.5) * r.width - cx, r.top + (-q.y * 0.5 + 0.5) * r.height - cy); if (d < bd) { bd = d; best = i; } }); return best; };
    const pickHouse = (cx: number, cy: number): { x: number; z: number } | null => { const r = rect(); const at = (x: number, z: number, h: number, rad: number): boolean => { const q = new THREE.Vector3(x, groundHeight(x, z) + h - PLUTO_K * ((x - G.cx) ** 2 + (z - G.cz) ** 2), z).project(camera); return q.z < 1 && Math.hypot(r.left + (q.x * 0.5 + 0.5) * r.width - cx, r.top + (-q.y * 0.5 + 0.5) * r.height - cy) < rad; }; if (ride.mode === 'ride' && at(MY_SITE.cx, MY_SITE.cz, 7, 120)) return { x: MY_SITE.cx, z: MY_SITE.cz }; for (const os of OSHI_SITES) if (ride.mode === 'ride' && at(os.cx, os.cz, 3, 70)) return { x: os.cx, z: os.cz }; return null; };
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('[data-ui]')) return; const hit = pickFloat(e.clientX, e.clientY); if (hit >= 0) { tapBook(hit); return; } if (ride.mode === 'nook' && ride.site) { const os = siteById(ride.site); if (os) { const r = rect(); const q = new THREE.Vector3(os.cx, groundHeight(os.cx, os.cz) + 3 - PLUTO_K * ((os.cx - G.cx) ** 2 + (os.cz - G.cz) ** 2), os.cz).project(camera); if (Math.hypot(r.left + (q.x * 0.5 + 0.5) * r.width - e.clientX, r.top + (-q.y * 0.5 + 0.5) * r.height - e.clientY) < 110) { doorMoment(os.cx, os.cz + 1.2, 1.0, () => p.onEnter?.(os.id)); return; } } }
    const ho = pickHouse(e.clientX, e.clientY); if (ho) { setTarget(ride, ho.x, ho.z); const os = OSHI_SITES.find((q) => q.cx === ho.x && q.cz === ho.z); G.wantIn = os ? os.id : null; return; } G.wantIn = null; down = { x: e.clientX, y: e.clientY }; steer(e.clientX, e.clientY); };
    const onMove = (e: PointerEvent) => { if (down) steer(e.clientX, e.clientY); };
    const onUp = () => { down = null; };
    const noScroll = (e: TouchEvent) => e.preventDefault(); el.addEventListener('touchmove', noScroll, { passive: false }); el.style.overscrollBehavior = 'none';
    el.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    const tapBook = (i: number): string => {
      const b = G.floats[i]?.book; if (!b) return 'none'; cardRef.current.open(b); return 'taste';
    };
    const map = (): MapView => ({ radius: OSHI_RING_R + 14, me: { x: ride.x, z: ride.z }, places: ALL_SITES.map((q) => ({ x: q.cx, z: q.cz, colour: q.genre ? genreOf(q.genre)?.hex ?? '#b9a6dd' : '#f0a8bd', my: q.kind === 'my' })) });
    api.current = { map, press: (k, a) => { if (k === 'home') { leave(ride); setTarget(ride, START.x, START.z); } else if (k === 'leave') leave(ride); else if (k === 'door') setTarget(ride, MY_SITE.cx, MY_SITE.cz); else if (k === 'reduced') G.reduced = !!a; tick(0); }, tapBook };
    if (p.anchorRef) p.anchorRef.current = () => { const r = rect(); const q = new THREE.Vector3(ride.x, groundHeight(ride.x, ride.z) + RIDER_H * 0.6, ride.z).project(camera); const h = new THREE.Vector3(ride.x, groundHeight(ride.x, ride.z) + RIDER_H * 1.2, ride.z).project(camera); return { x: r.left + (q.x * 0.5 + 0.5) * r.width, y: r.top + (-q.y * 0.5 + 0.5) * r.height, h: Math.abs(q.y - h.y) * 0.5 * r.height }; };
    const w = window as unknown as { __pluto?: PlutoApi; __plutoScene?: THREE.Scene };
    if (p.manual) w.__plutoScene = world.scene;
    const api2: PlutoApi = {
      step(sec, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n; i++) tick(1 / hz); draw(); },
      state: () => ({ mode: ride.mode, site: ride.site, x: ride.x, z: ride.z, heading: ride.heading, speed: ride.speed, sledK: ride.sledK, near: Object.values(G.nearAll).reduce((a, b) => a + b.length, 0), card: cardRef.current.card()?.id ?? null, kept: cardRef.current.card()?.phase === 'keep', stage: world.stage, riderReady: (!fig || fig.loaded()) && (p.noRider || !!sled.rider), reduced: G.reduced }),
      stats: () => ({ floating: Math.min(tierS.books, 99), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, maxCalls: stats.maxCalls, maxTris: stats.maxTris, world: world.tris(), sled: sled.tris(), bati: sled.kind(), glasses: sled.hasGlasses(), riderOn: !!sled.rider, rider: fig ? Math.round(fig.tris()) : 0, tier: world.tier, glb: world.glb(), textures: renderer.info.memory.textures }),
      go: (x, z) => setTarget(ride, x, z), tp: (x, z, h) => { ride.x = x; ride.z = z; if (h !== undefined) ride.heading = h; G.cx = x; G.cz = z; },
      enter: (id) => { const s = id ? siteById(id) : MY_SITE; if (!s || !goalOf(s, G.stage)) return; ride.mode = 'ride'; ride.sledK = 1; ride.x = s.cx; ride.z = s.cz + s.R + 6; ride.heading = Math.PI; ride.target = null; setTarget(ride, s.cx, s.cz); },
      leave: () => leave(ride), stage: (n) => { G.stage = Math.max(0, Math.min(8, Math.round(n))); world.setStage(G.stage); }, setReduced: (b) => { G.reduced = b; }, door: () => { if (!hasDoor(G.stage)) return false; setTarget(ride, MY_SITE.cx, MY_SITE.cz); return true; },
      tapBook, flush: () => new Promise((r) => setTimeout(r, 30)),
    };
    w.__pluto = api2; void LIBRARY;
    return () => { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('touchmove', noScroll); el.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); sled.dispose(); fig?.dispose(); world.dispose(); renderer.dispose(); if (cv.parentElement === el) el.removeChild(cv); if (w.__pluto === api2) delete w.__pluto; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const P = (k: string, a?: unknown) => api.current?.press(k, a);
  const btn: React.CSSProperties = { pointerEvents: 'auto', border: '2px solid #d9c8ee', background: 'rgba(252,248,255,0.95)', color: '#6c5a86', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '12px 26px', boxShadow: '0 6px 18px rgba(90,70,130,0.18)' };
  const site = ui.site ? siteById(ui.site) : null; const word = site?.genre ? genreOf(site.genre)?.word : null;
  return (
    <div ref={host} data-testid="pluto-play" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', background: '#e7d3ee', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      {p.onExit && <button data-ui style={{ ...btn, position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', padding: '6px 16px' }} onClick={p.onExit} aria-label="もどる">‹</button>}
      <div data-testid="scene-cover" style={{ position: 'absolute', inset: 0, background: '#e7d3ee', opacity: ui.shown ? 0 : 1, transition: 'opacity 450ms', pointerEvents: 'none', zIndex: 20 }} />
      {puff && <div data-testid="door-puff" style={{ position: 'absolute', left: puff.x, top: puff.y, width: 40, height: 40, marginLeft: -20, marginTop: -20, borderRadius: '50%', background: 'radial-gradient(circle, #fff 0 45%, rgba(255,255,255,0.0) 70%)', animation: 'plutoPuff 520ms ease-in forwards', pointerEvents: 'none', zIndex: 21 }}><style>{'@keyframes plutoPuff{0%{transform:scale(0.6);opacity:0.9}70%{transform:scale(60);opacity:0.95}100%{transform:scale(90);opacity:1}}'}</style></div>}
      <PlazaCard planet="pluto" card={card} read={readBook} paper="rgba(252,248,255,0.97)" ink="#5f4f7a" edge="#d9c8ee">{(b) => { const gi = Math.max(0, PLUTO_GENRES.findIndex((q) => q.id === b.genre)); return <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 6, textAlign: 'left' }}><div style={{ flex: 'none', width: 54, height: 72, background: 'url(/pluto/books.webp) no-repeat', backgroundSize: '400% 200%', backgroundPosition: `${((gi % 4) / 3) * 100}% ${Math.floor(gi / 4) * 100}%` }} /><div style={{ fontSize: 13, lineHeight: 1.5 }}>{tasteOf(b.text ? b.text.split('\n').slice(1).join('\n') : null).map((l, i) => <div key={i}>{l}</div>)}</div></div>; }}</PlazaCard>
      <PlazaHud pouch={card.pouch} map={() => api.current?.map() ?? null} onHome={() => P('home')} />
    </div>
  );
}
