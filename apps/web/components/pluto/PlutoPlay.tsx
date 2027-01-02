'use client';
// My Library of Pluto, v0 lab scene (PLUTO-DESIGN-V2): ride the snow sled through the snowfall, stop at a book place (sit at its bench, pick a book from the fan), or go in My Library (the inside is PlutoInterior).
// One WebGL canvas + a thin DOM overlay. State is pure (lib/pluto/*) and advanced by tick(dt); ?manual=1 hands the clock to window.__pluto.step (deterministic QA). Procedural stand-ins: the look is decided by the concept rounds.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { ALL_SITES, LIBRARY, MOVE, MY_SITE, PLUTO_GENRES, RIDER_H, START, genreOf, hasDoor, siteById } from '@/lib/pluto/config';
import { groundHeight, groundSlope } from '@/lib/pluto/terrain';
import { createRide, goalOf, leave, setTarget, stepRide } from '@/lib/pluto/ride';
import { placeAround } from '@/lib/pluto/around';
import { tasteOf } from '@/lib/pluto/reader';
import type { PlutoBook, PlutoSource } from '@/lib/pluto/types';
import { plutoTierSettings } from '@/lib/pluto/tier';
import { reportGlOk } from '@/lib/gl/report';
import { createAnimalFig, HERO_FIG_H } from '@/components/moon3d/animalHero';
import { rayOnSphere } from '@/lib/planet/sphereGround';
import { PLUTO_K } from '@/lib/planet/sphereGround';
import { createWorld } from './world';
import { loadPenguinBati } from './penguin';

export type PlutoPlayProps = {
  source: PlutoSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; stage?: number;
  /** QA start: ride (outside), nook (sitting at the first oshi place), door (standing at My Library's door) */ start?: 'ride' | 'nook' | 'door'; reducedMotion?: boolean; noRider?: boolean;
  /** the rider reached My Library's door: the host shows the inside */ onHouse?: () => void; onExit?: () => void;
  anchorRef?: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
};
type Ui = { mode: string; site: string | null; door: boolean; ready: boolean; reduced: boolean };
export type PlutoApi = {
  step(sec: number, hz?: number): void; state(): Record<string, unknown>; stats(): Record<string, unknown>; go(x: number, z: number): void; tp(x: number, z: number, heading?: number): void; enter(id?: string): void; leave(): void; stage(n: number): void; setReduced(b: boolean): void; door(): boolean;
  tapBook(i: number): string; flush(): Promise<void>;
};
/** the follow camera: LOW and close so the limb of the sphere shows (the horizon dips to atan(2 sqrt(h k)) below level, section 22); the WIDE fov makes the limb read as an arc (it sags about sqrt(h k) tan^2(half fov) at the sides) */
const CAM0 = { up: 13, back: 10, aimY: 6.5, aimZ: 3, fov: 90 };
/** QA: ?cam=up,back,aimY,aimZ,fov overrides the camera (empty field keeps the default) */
const CAM = (() => { const c = { ...CAM0 }; const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('cam'); if (q) { const v = q.split(','); (['up', 'back', 'aimY', 'aimZ', 'fov'] as const).forEach((k, i) => { if (v[i] !== undefined && v[i] !== '' && Number.isFinite(Number(v[i]))) c[k] = Number(v[i]); }); } return c; })();
const T = { house: 'いえ', ride: 'のる', calm: 'ゆったり', kept: 'ブルーナに入れた', keepHint: 'もういちど タップで ブルーナへ', empty: 'まだ本がないよ' };

export function PlutoPlay(p: PlutoPlayProps) {
  const host = useRef<HTMLDivElement>(null);
  const [ui, setUi] = useState<Ui>({ mode: 'ride', site: null, door: (p.stage ?? 8) >= 2, ready: false, reduced: !!p.reducedMotion });
  const [fan, setFan] = useState<{ site: string; books: PlutoBook[] } | null>(null);
  const [card, setCard] = useState<{ book: PlutoBook; kept: boolean; until: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const api = useRef<{ press: (k: string, a?: unknown) => void; tapBook: (i: number) => string } | null>(null);
  const fanRef = useRef<typeof fan>(null); fanRef.current = fan;
  const cardRef = useRef<typeof card>(null); cardRef.current = card;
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
    const G = { time: 0, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, cx: START.x as number, cy: 0, cz: START.z as number, uiAt: 0, lastKey: '', houseFired: false, fanFor: null as string | null, stage: p.stage ?? 8 };
    const stats = { frames: 0, maxCalls: 0, maxTris: 0 }; let glOk = false;
    if (p.start === 'door') { ride.x = 0; ride.z = 20; ride.heading = Math.PI; setTarget(ride, 0, 0); for (let i = 0; i < 60 * 14 && ride.mode !== 'door'; i++) stepRide(ride, 1 / 60, { stage: G.stage }); ride.doorDone = false; G.houseFired = true; }
    if (p.start === 'nook') { const s = ALL_SITES[1]; ride.x = s.cx; ride.z = s.cz + s.R + 6; ride.heading = Math.PI; setTarget(ride, s.cx, s.cz); for (let i = 0; i < 60 * 20 && ride.mode !== 'nook'; i++) stepRide(ride, 1 / 60, { stage: G.stage }); }
    const resize = () => { const r = el.getBoundingClientRect(); const w = Math.max(1, r.width), h = Math.max(1, r.height); renderer.setSize(w, h, false); camera.aspect = w / h; /* keep the phone's horizontal field of view on wider screens (an iPad would otherwise show the oshi places cropped at its edges) */ camera.fov = Math.min(CAM.fov, (2 * Math.atan(Math.tan((CAM.fov * Math.PI) / 360) * 0.462 / Math.max(0.3, w / h)) * 180) / Math.PI); camera.updateProjectionMatrix(); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    const toastNow = (s: string) => { setToast(s); window.setTimeout(() => setToast((t) => (t === s ? null : t)), 2200); };
    const tick = (dt: number) => {
      G.time += dt; stepRide(ride, dt, { stage: G.stage, reduced: G.reduced }); const gy = groundHeight(ride.x, ride.z); const sl = groundSlope(ride.x, ride.z);
            sled.setRidden(ride.mode === 'ride' || ride.mode === 'mount', ride.sledK); sled.update(dt);
      if (ride.mode === 'ride' || ride.mode === 'mount') { sled.root.position.set(ride.x, gy, ride.z); sled.root.rotation.set(0, ride.heading, 0); void sl; sled.lean(Math.max(-1, Math.min(1, -ride.yawRate / 0.9)) * 0.1); }
      else { sled.lean(0); const bx = ride.x - Math.sin(ride.heading) * 2.6 + Math.cos(ride.heading) * 1.6, bz = ride.z - Math.cos(ride.heading) * 2.6 - Math.sin(ride.heading) * 1.6; sled.root.position.set(bx, groundHeight(bx, bz), bz); sled.root.rotation.set(0, ride.heading, 0); }
      if (fig) { fig.root.visible = fig.loaded() && ride.mode !== 'ride' && ride.mode !== 'mount'; fig.drive(dt, ride.mode === 'walk' || ride.mode === 'dismount' ? Math.max(ride.speed, ride.mode === 'walk' ? MOVE.walk : 0) : 0, ride.heading, RIDER_H, { idle: ride.mode !== 'walk' }); holder.position.set(ride.x, gy, ride.z); holder.rotation.y = ride.heading; }
      world.setFloating(placeAround(around, G.time, tierS.books, G.reduced), camera.position);
      if (ride.doorDone && !G.houseFired) { G.houseFired = true; p.onHouse?.(); }
      // camera: the plaza follow camera (no shake, no FOV push), eased; at a book place it settles a little closer on the place
      const nook = ride.mode === 'nook' ? siteById(ride.site) : null; const pull = ride.mode === 'ride' ? 1 : 0.5; const tx = nook ? nook.cx : ride.x, tz = nook ? nook.cz + 4.6 : ride.z;
      const kk = 1 - Math.exp(-dt * (G.reduced ? 40 : 4)); G.cx += (tx - G.cx) * kk; G.cz += (tz - G.cz) * kk; G.cy += (gy - G.cy) * kk;
      camera.position.set(G.cx, G.cy + CAM.up * pull, G.cz + CAM.back * pull); camera.lookAt(G.cx, G.cy + CAM.aimY, G.cz - CAM.aimZ); world.fog.near = 90; world.update(G.time, camera, G.reduced, { x: G.cx, z: G.cz });
      // the book fan belongs to the place we sit at
      const want = ride.mode === 'nook' ? ride.site : null;
      if (want !== G.fanFor) { G.fanFor = want; if (!want) { setFan(null); setCard(null); } else { const site = siteById(want); const genre = site?.genre; if (genre) void p.source.shelf(genre, 8).then((books) => { if (!disposed && G.fanFor === want) setFan({ site: want, books }); }).catch(() => { if (!disposed) setFan({ site: want, books: [] }); }); } }
      const c = cardRef.current; if (c && G.time > c.until) setCard(null);
      if (!glOk) { glOk = true; reportGlOk('pluto'); }
      G.uiAt += dt; if (G.uiAt > 0.08) { G.uiAt = 0; const u: Ui = { mode: ride.mode, site: ride.site, door: hasDoor(G.stage), ready: (!fig || fig.loaded()) && (p.noRider || !!sled.rider), reduced: G.reduced }; const key = JSON.stringify(u); if (key !== G.lastKey) { G.lastKey = key; setUi(u); } }
    };
    const draw = () => { renderer.render(world.scene, camera); const i = renderer.info.render; stats.frames++; stats.maxCalls = Math.max(stats.maxCalls, i.calls); stats.maxTris = Math.max(stats.maxTris, i.triangles); };
    let prev = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now; tick(dt); draw(); };
    if (!p.manual) raf = requestAnimationFrame(loop); else { tick(1 / 60); draw(); }
    const rect = () => el.getBoundingClientRect();
    const groundAt = (cx: number, cy: number) => { const r = rect(); const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera); return rayOnSphere(rc.ray.origin, rc.ray.direction, { x: G.cx, z: G.cz }, PLUTO_K); };
    let down: { x: number; y: number } | null = null;
    const steer = (x: number, y: number) => { if (ride.mode !== 'ride') return; const gp = groundAt(x, y); if (gp) setTarget(ride, gp.x, gp.z); };
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('[data-ui]')) return; down = { x: e.clientX, y: e.clientY }; steer(e.clientX, e.clientY); };
    const onMove = (e: PointerEvent) => { if (down) steer(e.clientX, e.clientY); };
    const onUp = () => { down = null; };
    const noScroll = (e: TouchEvent) => e.preventDefault(); el.addEventListener('touchmove', noScroll, { passive: false }); el.style.overscrollBehavior = 'none';
    el.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    const tapBook = (i: number): string => {
      const f = fanRef.current; const c = cardRef.current; if (!f) return 'none';
      const b = f.books[i]; if (!b) return 'none';
      if (c && c.book.id === b.id) { if (c.kept) return 'kept'; setCard({ ...c, kept: true, until: G.time + 2.5 }); void p.source.keep(b.id); toastNow(T.kept); return 'kept'; }
      setCard({ book: b, kept: false, until: G.time + 6 }); return 'taste';
    };
    api.current = { press: (k, a) => { if (k === 'leave') leave(ride); else if (k === 'door') setTarget(ride, MY_SITE.cx, MY_SITE.cz); else if (k === 'reduced') G.reduced = !!a; tick(0); }, tapBook };
    if (p.anchorRef) p.anchorRef.current = () => { const r = rect(); const q = new THREE.Vector3(ride.x, groundHeight(ride.x, ride.z) + RIDER_H * 0.6, ride.z).project(camera); const h = new THREE.Vector3(ride.x, groundHeight(ride.x, ride.z) + RIDER_H * 1.2, ride.z).project(camera); return { x: r.left + (q.x * 0.5 + 0.5) * r.width, y: r.top + (-q.y * 0.5 + 0.5) * r.height, h: Math.abs(q.y - h.y) * 0.5 * r.height }; };
    const w = window as unknown as { __pluto?: PlutoApi; __plutoScene?: THREE.Scene };
    if (p.manual) w.__plutoScene = world.scene;
    const api2: PlutoApi = {
      step(sec, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n; i++) tick(1 / hz); draw(); },
      state: () => ({ mode: ride.mode, site: ride.site, x: ride.x, z: ride.z, heading: ride.heading, speed: ride.speed, sledK: ride.sledK, fan: fanRef.current?.books.length ?? 0, card: cardRef.current?.book.id ?? null, kept: cardRef.current?.kept ?? false, stage: world.stage, riderReady: (!fig || fig.loaded()) && (p.noRider || !!sled.rider), reduced: G.reduced }),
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
  const lines = card ? tasteOf(card.book.text) : [];
  return (
    <div ref={host} data-testid="pluto-play" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', background: '#e7d3ee', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      {p.onExit && <button data-ui style={{ ...btn, position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', padding: '6px 16px' }} onClick={p.onExit} aria-label="もどる">‹</button>}
      <div style={{ position: 'absolute', right: 12, top: 'max(12px, env(safe-area-inset-top))' }}><button data-ui data-testid="calm" style={{ ...btn, padding: '6px 14px', fontSize: 14, opacity: ui.reduced ? 1 : 0.7 }} onClick={() => P('reduced', !ui.reduced)} aria-pressed={ui.reduced}>{T.calm}</button></div>
      {word && ui.mode !== 'ride' && <div style={{ position: 'absolute', left: 0, right: 0, top: 'max(58px, calc(env(safe-area-inset-top) + 46px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(252,248,255,0.9)', color: '#6c5a86', borderRadius: 999, padding: '4px 16px', fontWeight: 700 }}>{word}</div></div>}
      {ui.mode === 'nook' && fan && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 'max(96px, calc(env(safe-area-inset-top) + 84px))', display: 'flex', justifyContent: 'center', gap: 4, padding: '0 8px', pointerEvents: 'none' }}><style>{'@keyframes plutoBob{0%,100%{margin-top:0}50%{margin-top:-6px}}'}</style>
          {fan.books.length === 0 ? <div style={{ ...btn, pointerEvents: 'none' }}>{T.empty}</div> : fan.books.map((b, i) => { const gi = Math.max(0, PLUTO_GENRES.findIndex((q) => q.id === b.genre)), c = gi % 4, r = Math.floor(gi / 4), n = fan.books.length, t = n > 1 ? i / (n - 1) - 0.5 : 0; return <button key={b.id} data-ui data-testid={`book-${i}`} onClick={() => api.current?.tapBook(i)} aria-label={b.title} style={{ pointerEvents: 'auto', width: 42, height: 56, flex: '0 0 auto', border: 'none', padding: 0, background: 'url(/pluto/books.webp) no-repeat', backgroundSize: '400% 200%', backgroundPosition: `${(c / 3) * 100}% ${r * 100}%`, transform: `translateY(${(1 - 4 * t * t) * -16}px) rotate(${t * 22}deg)`, animation: ui.reduced ? 'none' : `plutoBob 3.4s ease-in-out ${(i * 0.37).toFixed(2)}s infinite`, filter: card?.book.id === b.id ? 'drop-shadow(0 0 5px #fff) drop-shadow(0 0 2px #fff)' : 'drop-shadow(0 3px 4px rgba(90,70,130,0.25))' }} />; })}
        </div>
      )}
      {card && <div data-testid="card" style={{ position: 'absolute', left: 16, right: 16, top: 'max(168px, calc(env(safe-area-inset-top) + 156px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(252,248,255,0.96)', color: '#5f4f7a', borderRadius: 18, padding: '10px 18px', maxWidth: 320, boxShadow: '0 6px 18px rgba(90,70,130,0.2)' }}><div style={{ fontWeight: 800 }}>{card.book.title}</div><div style={{ fontSize: 13, opacity: 0.8 }}>{card.book.author.displayName}</div>{lines.map((l, i) => <div key={i} style={{ fontSize: 14, marginTop: 4 }}>{l}</div>)}{!card.kept && <div style={{ fontSize: 12, marginTop: 6, opacity: 0.7 }}>{T.keepHint}</div>}</div></div>}
      {toast && <div style={{ position: 'absolute', left: 0, right: 0, top: '38%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(252,248,255,0.96)', color: '#6c5a86', borderRadius: 999, padding: '8px 20px', fontWeight: 700 }}>{toast}</div></div>}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(24px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 10, pointerEvents: 'none' }}>
        {ui.mode === 'ride' && ui.door && <button data-ui data-testid="house" style={btn} onClick={() => P('door')}>{T.house}</button>}
        {(ui.mode === 'nook' || ui.mode === 'door') && <button data-ui data-testid="ride" style={btn} onClick={() => P('leave')}>{T.ride}</button>}
      </div>
    </div>
  );
}
