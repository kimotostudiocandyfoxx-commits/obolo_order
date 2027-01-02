'use client';
// My Mars, lab scene (MARS-DESIGN-V2 round 3): ride the popcorn cart Bati over the small desert planet, stop at a 推しシアター (1st tap on a film = a taste of about 3 s on the card, 2nd tap = keep), or go through the door of マイシアター (MarsInterior).
// One WebGL canvas + a thin DOM overlay; the state is pure (lib/marsplay/*), ?manual=1 hands the clock to window.__mars.step (QA).
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { MOVE, MY_SITE, OSHI_SITES, NAMES, RIDER_H, START, TASTE_SEC, genreOf, hasDoor, siteById, type MarsGenreId } from '@/lib/marsplay/config';
import { createRide, goalOf, leave, setTarget, stepRide } from '@/lib/marsplay/ride';
import { placeAround, placeOver } from '@/lib/marsplay/around';
import { groundHeight } from '@/lib/marsplay/ground';
import type { MarsFilm, MarsSource } from '@/lib/marsplay/types';
import { CUES, cueOfMode, type Cue } from '@/lib/marsplay/cues';
import { marsKnobs, marsTier } from '@/lib/marsplay/tier';
import { armPlanetSound, playSample, playSfx } from '@/lib/planetTemplate/sfx';
import { reportGlOk } from '@/lib/gl/report';
import { createAnimalFig, HERO_FIG_H } from '@/components/moon3d/animalHero';
import { rayOnPlanet } from '@/components/uranusBalloon/kit';
import { VolumeButton } from '@/components/uranusBalloon/VolumeButton';
import { createWorld } from './world';
import { loadCart } from './cart';
import { Film } from './Film';

export type MarsPlayProps = { source: MarsSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; stage?: number; start?: 'ride' | 'watch' | 'door'; /** the oshi theatre to stand at with start 'watch' */ startSite?: string; reducedMotion?: boolean; noRider?: boolean; /** go into the theatre the visitor stands at ('my' or 'oshi-...') */ onHouse?: (site: string) => void; onExit?: () => void; anchorRef?: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null> };
/** the follow camera: high enough to see the ring of theatres behind My Theatre and the round edge of the planet (marsG2, marsR1-R4). It never turns. ?cam=up,back,aimY,aimZ,fov for QA */
const CAM = (() => { const c = { up: 13.6, back: 16.6, aimY: 0.5, aimZ: 13, fov: 58 }; const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('cam'); if (q) { const v = q.split(','); (['up', 'back', 'aimY', 'aimZ', 'fov'] as const).forEach((k, i) => { if (v[i] && Number.isFinite(Number(v[i]))) c[k] = Number(v[i]); }); } return c; })();
const T = { ride: 'のる', calm: 'ゆったり', enter: 'はいる', kept: 'ブルーナに入れた', again: 'もういちど タップで ブルーナへ', close: 'とじる' };
export const INK = '#8a5566';
export const PILL: React.CSSProperties = { pointerEvents: 'auto', border: '2px solid #f3c6cf', background: 'rgba(255,250,246,0.95)', color: INK, borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '12px 26px', boxShadow: '0 6px 18px rgba(150,80,100,0.18)' };
export const FONT = '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif';
type Ui = { mode: string; site: string | null; door: boolean; reduced: boolean };

export function MarsPlay(p: MarsPlayProps) {
  const host = useRef<HTMLDivElement>(null); const [ui, setUi] = useState<Ui>({ mode: 'ride', site: null, door: hasDoor(p.stage ?? 8), reduced: !!p.reducedMotion }); const [card, setCard] = useState<{ film: MarsFilm; kept: boolean } | null>(null); const [fade, setFade] = useState(false); const [toast, setToast] = useState<string | null>(null);
  const cardRef = useRef(card); cardRef.current = card; const api = useRef<{ press(k: string): void; tap(f: MarsFilm): string } | null>(null);
  useEffect(() => {
    const el = host.current!; let dead = false, raf = 0; const K = marsKnobs(marsTier()); const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); r.setPixelRatio(Math.min(window.devicePixelRatio || 1, K.dpr)); const cv = r.domElement; el.prepend(cv); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const world = createWorld({ stage: p.stage ?? 8 }), cam = new THREE.PerspectiveCamera(CAM.fov, 0.46, 0.3, 1500); const cart = loadCart(p.avatar.animal, p.avatar.colour, p.avatar.look ?? null, !!p.noRider); world.scene.add(cart.root);
    const fig = p.noRider ? null : createAnimalFig({ animal: p.avatar.animal, colour: p.avatar.colour, look: p.avatar.look ?? 'normal' }); const holder = new THREE.Group(); world.scene.add(holder); if (fig) { fig.root.scale.setScalar(RIDER_H / HERO_FIG_H); holder.add(fig.root); fig.root.visible = false; }
    let around: MarsFilm[] = [], worldReady = false, cartReady = false; void world.ready.then(() => { worldReady = true; }); void cart.ready.then(() => { cartReady = true; }); void p.source.around(K.films).then((f) => { around = f; }).catch(() => undefined);
    const over = new Map<string, MarsFilm[]>(); /** that theatre's films within 88 h (asked for once, when the visitor comes near) */ const flying = (g: MarsGenreId): MarsFilm[] => { const l = over.get(g); if (l) return l; over.set(g, []); void p.source.flying(g, 4).then((f) => { over.set(g, f); }).catch(() => undefined); return []; };
    const disarm = p.manual ? () => undefined : armPlanetSound(); const cues: Partial<Record<Cue, number>> = {}; const cue = (c: Cue) => { cues[c] = (cues[c] ?? 0) + 1; if (p.manual) return; const q = CUES[c]; if ('sfx' in q) playSfx(q.sfx, true); else playSample(q.sample, q.level); };
    const ride = createRide(START.x, START.z, START.heading); const G = { t: 0, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, x: START.x as number, z: START.z as number, up: CAM.up, back: CAM.back, ahead: CAM.aimZ, aim: CAM.aimY, stage: p.stage ?? 8, ui: 0, key: '', inside: false, over: undefined as string | undefined, overT: 0 }; const stat = { calls: 0, tris: 0 }; let ok = false;
    const stand = (id: string, mode: 'door' | 'watch') => { const s = siteById(id)!, g = goalOf(s, 8)!; ride.mode = mode; ride.site = id; ride.x = g.x; ride.z = g.z; ride.heading = Math.PI; ride.rideK = 0; }; if (p.start === 'door') stand('my', 'door'); else if (p.start === 'watch') stand(p.startSite ?? 'oshi-dance', 'watch');
    let mode = ride.mode; G.x = ride.x; G.z = ride.z; const size = () => { const b = el.getBoundingClientRect(), w = Math.max(1, b.width), h = Math.max(1, b.height); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; size(); const ro = new ResizeObserver(size); ro.observe(el);
    const say = (s: string) => { setToast(s); window.setTimeout(() => setToast((t) => (t === s ? null : t)), 2200); };
    const tick = (dt: number) => {
      G.t += dt; stepRide(ride, dt, { stage: G.stage, reduced: G.reduced }); const cm = cueOfMode(mode, ride.mode); if (cm) cue(cm); mode = ride.mode; const on = ride.mode === 'ride' || ride.mode === 'mount', s = siteById(ride.site), oshi = s?.kind === 'oshi'; const gy = groundHeight(ride.x, ride.z);
      cart.setRidden(on, ride.rideK); if (on) { cart.root.position.set(ride.x, gy, ride.z); cart.root.rotation.y = ride.heading; cart.lean(-Math.max(-1, Math.min(1, ride.yawRate / 1.2)) * 0.05); } else { const sx = oshi ? 3.1 : 3.4; cart.root.position.set(ride.x + sx, gy, ride.z + 1.4); cart.root.rotation.y = -0.45; cart.lean(0); }
      if (fig) { fig.root.visible = fig.loaded() && !on; fig.drive(dt, ride.mode === 'walk' || ride.mode === 'dismount' ? Math.max(ride.speed, ride.mode === 'walk' ? MOVE.walk : 0) : 0, ride.heading, RIDER_H, { idle: ride.mode !== 'walk' }); holder.position.set(ride.x, gy, ride.z); holder.rotation.y = ride.heading; }
      const close = s && (ride.mode === 'watch' || ride.mode === 'walk' || ride.mode === 'door'); const tx = close ? s.cx + (oshi ? 0 : s.stand.x * 0.35) : ride.x, tz = close ? s.cz + s.stand.z : ride.z; const k = 1 - Math.exp(-dt * (G.reduced ? 30 : 3.4)), k2 = 1 - Math.exp(-dt * 2.2);
      G.x += (tx - G.x) * k; G.z += (tz - G.z) * k; const want = close ? (oshi ? [6.6, 10.7, 4.5, 2.1] : [9, 13, 6, 2.2]) : [CAM.up, CAM.back, CAM.aimZ, CAM.aimY]; G.up += (want[0] - G.up) * k2; G.back += (want[1] - G.back) * k2; G.ahead += (want[2] - G.ahead) * k2; G.aim += (want[3] - G.aim) * k2;
      cam.position.set(G.x, G.up, G.z + G.back); cam.lookAt(G.x, G.aim, G.z - G.ahead); cam.updateMatrixWorld(); { // films of the last 88 h: over the oshi theatre one stands at or rides past, otherwise over My Theatre
        const by = close ? (oshi ? s : null) : Math.hypot(G.x, G.z) > 15 ? OSHI_SITES.find((o) => Math.hypot(o.cx - G.x, o.cz - G.z) < 15 && o.cz < G.z + 2) ?? null : null; if (by?.id !== G.over) { G.over = by?.id; G.overT = G.t; } const fl = by ? flying(by.genre!) : null;
        if (by && fl) world.setFloating(placeOver(fl, by, G.t, G.reduced, G.reduced ? 1 : Math.min(1, 0.2 + (G.t - G.overT) * 2)), false); else world.setFloating(by || G.z < 3 ? [] : placeAround(around, G.t, K.films, G.reduced), true); }
       world.update(G.t, cam, G.reduced, { x: G.x, z: G.z }); cart.update(dt, cam);
      if (!ok && worldReady) { ok = true; reportGlOk('mars'); } G.ui += dt; if (G.ui > 0.08) { G.ui = 0; const u: Ui = { mode: ride.mode, site: ride.site, door: hasDoor(G.stage), reduced: G.reduced }, key = JSON.stringify(u); if (key !== G.key) { G.key = key; setUi(u); } }
    };
    const draw = () => { r.render(world.scene, cam); stat.calls = Math.max(stat.calls, r.info.render.calls); stat.tris = Math.max(stat.tris, r.info.render.triangles); }; let prev = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now; tick(dt); draw(); }; if (p.manual) { tick(1 / 60); draw(); } else raf = requestAnimationFrame(loop);
    const tap = (f: MarsFilm): string => { const c = cardRef.current; if (c?.film.id === f.id) { if (!c.kept) { setCard({ film: f, kept: true }); void p.source.keep(f.id); say(T.kept); cue('keep'); } return 'kept'; } setCard({ film: f, kept: false }); cue('look'); return 'taste'; };
    const ray = new THREE.Raycaster(); const aim = (x: number, y: number) => { const b = el.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1), cam); };
    /** the floating film under the finger (they are bent onto the planet, so they are compared on the screen) */
    const filmAt = (x: number, y: number): MarsFilm | null => { const b = el.getBoundingClientRect(); let best: MarsFilm | null = null, bd = 34; for (const o of world.films()) { const q = world.onScreen(o.position, cam); const d = Math.hypot(b.left + q.x * b.width - x, b.top + q.y * b.height - y); if (q.z < 1 && d < bd) { bd = d; best = o.userData.film as MarsFilm; } } return best; };
    /** through the door: a short fade, then the host shows the inside */
    const enter = () => { if (G.inside || (ride.mode !== 'watch' && ride.mode !== 'door') || !ride.site) return; G.inside = true; const id = ride.site; cue('door'); setFade(true); window.setTimeout(() => { if (!dead) p.onHouse?.(id); }, p.onHouse ? 320 : 0); };
    const go = (x: number, y: number) => { if (ride.mode === 'watch' || ride.mode === 'door') { aim(x, y); if (down && world.siteAtRay(ray.ray, { x: G.x, z: G.z })?.id === ride.site) enter(); return; } if (ride.mode !== 'ride') return; aim(x, y); const g = rayOnPlanet(ray.ray.origin, ray.ray.direction); if (!g) return; const site = world.siteAtRay(ray.ray, { x: G.x, z: G.z }); if (site) setTarget(ride, site.cx, site.cz); else if (Math.hypot(g.x, g.z) < 44) setTarget(ride, g.x, g.z); };
    let down: { x: number; y: number; film: boolean } | null = null; const pd = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('[data-ui]')) return; const f = ride.mode === 'walk' || ride.mode === 'dismount' ? null : filmAt(e.clientX, e.clientY); down = { x: e.clientX, y: e.clientY, film: !!f }; if (f) { tap(f); return; } if (cardRef.current) { setCard(null); if (ride.mode !== 'ride') return; } go(e.clientX, e.clientY); }, pm = (e: PointerEvent) => { if (!down || down.film || ride.mode !== 'ride' || Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10) return; go(e.clientX, e.clientY); }, pu = () => { down = null; }, no = (e: TouchEvent) => { if (!(e.target as HTMLElement).closest('[data-scroll]')) e.preventDefault(); };
    el.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu); el.addEventListener('touchmove', no, { passive: false });
    api.current = { tap, press: (k) => { if (k === 'enter') enter(); else if (k === 'leave') { leave(ride); setCard(null); } else if (k === 'door') { cue('start'); setTarget(ride, MY_SITE.cx, MY_SITE.cz); } else if (k === 'close') { cue('close'); setCard(null); } else if (k === 'calm') { cue('close'); G.reduced = !G.reduced; } } };
    if (p.anchorRef) p.anchorRef.current = () => { const b = el.getBoundingClientRect(), a = world.onScreen(new THREE.Vector3(ride.x, RIDER_H * 0.9, ride.z), cam), h = world.onScreen(new THREE.Vector3(ride.x, RIDER_H * 1.5, ride.z), cam); return { x: b.left + a.x * b.width, y: b.top + a.y * b.height, h: Math.abs(a.y - h.y) * b.height * 1.7 }; };
    const W = window as unknown as { __mars?: unknown }; const q = {
      step(sec: number, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n; i++) tick(1 / hz); draw(); }, go: (x: number, z: number) => setTarget(ride, x, z), leave: () => api.current?.press('leave'), stage: (n: number) => { G.stage = n; world.setStage(n); }, enter, tapFloating: (i: number) => { const f = world.films()[i]?.userData.film as MarsFilm | undefined; return f ? tap(f) : 'none'; },
      tp: (x: number, z: number, h?: number) => { ride.x = G.x = x; ride.z = G.z = z; ride.mode = 'ride'; ride.target = null; ride.site = null; ride.rideK = 1; ride.speed = 0; if (h !== undefined) ride.heading = h; },
      state: () => ({ mode: ride.mode, site: ride.site, x: +ride.x.toFixed(2), z: +ride.z.toFixed(2), card: cardRef.current?.film.id ?? null, kept: cardRef.current?.kept ?? false, stage: G.stage, ready: worldReady && cartReady && (!fig || fig.loaded()), rider: !!cart.rider, cues }),
      parts: () => { const o: Record<string, number> = {}; world.scene.traverseVisible((x) => { const m = x as THREE.Mesh; if (!m.isMesh) return; let k: THREE.Object3D = m; while (k.parent && k.parent !== world.scene) k = k.parent; const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; const key = k.name || k.type; o[key] = (o[key] ?? 0) + Math.round(n * (m instanceof THREE.InstancedMesh ? m.count : 1)); }); return o; }, stats: () => ({ calls: r.info.render.calls, tris: r.info.render.triangles, maxCalls: stat.calls, maxTris: stat.tris, tex: r.info.memory.textures, ...world.info() }),
    }; W.__mars = q;
    return () => { dead = true; disarm(); cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu); el.removeEventListener('touchmove', no); cart.dispose(); fig?.dispose(); world.dispose(); r.dispose(); cv.remove(); if (W.__mars === q) delete W.__mars; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const P = (k: string) => api.current?.press(k); const top = 'max(12px, env(safe-area-inset-top))'; const word = genreOf(siteById(ui.site)?.genre ?? '')?.word;
  return (
    <div ref={host} data-testid="mars-play" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', background: '#f7d3e2', fontFamily: FONT, userSelect: 'none', WebkitUserSelect: 'none' }}>
      <img src="/mars/branch.webp" alt="" draggable={false} style={{ position: 'absolute', left: -14, top: -10, width: 'min(42vw, 240px)', pointerEvents: 'none', opacity: ui.mode === 'ride' ? 1 : 0, transition: 'opacity .5s' }} />
      {p.onExit && <button data-ui style={{ ...PILL, position: 'absolute', left: 12, top, padding: '6px 16px' }} onClick={p.onExit} aria-label="もどる">‹</button>}
      <button data-ui data-testid="calm" style={{ ...PILL, position: 'absolute', right: 12, top, padding: '6px 14px', fontSize: 14, opacity: ui.reduced ? 1 : 0.75 }} onClick={() => P('calm')} aria-pressed={ui.reduced}>{T.calm}</button>
      <VolumeButton style={{ ...PILL, position: 'absolute', right: 110, top, padding: '6px 14px', fontSize: 14, opacity: 0.9 }} />
      {word && ui.mode !== 'ride' && <div style={{ position: 'absolute', left: 0, right: 0, top: 'max(56px, calc(env(safe-area-inset-top) + 44px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(255,250,246,0.92)', color: INK, borderRadius: 999, padding: '5px 18px', fontWeight: 700 }}><span style={{ fontSize: 12, opacity: 0.8, marginRight: 8 }}>{NAMES.oshi}</span>{word}</div></div>}
      {card && <div data-testid="card" style={{ position: 'absolute', left: 16, right: 16, bottom: 'max(92px, calc(env(safe-area-inset-bottom) + 80px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
        <button data-ui data-testid="card-tap" aria-label={card.film.title} onClick={() => api.current?.tap(card.film)} style={{ pointerEvents: 'auto', border: 'none', padding: 8, width: 'min(56vw, 230px)', background: 'rgba(255,250,246,0.97)', color: INK, borderRadius: 20, textAlign: 'center', fontFamily: 'inherit', boxShadow: '0 8px 24px rgba(150,80,100,0.28)' }}>
          <Film film={card.film} playing muted loopSec={TASTE_SEC} style={{ width: '100%', aspectRatio: '1.5', borderRadius: 14 }} /><div style={{ fontWeight: 800, fontSize: 16, marginTop: 8 }}>{card.film.title}</div><div style={{ fontSize: 13, opacity: 0.85 }}>{card.film.author.displayName}</div><div style={{ fontSize: 12, marginTop: 3, opacity: 0.85 }}>{card.kept ? T.kept : T.again}</div></button></div>}
      <div aria-hidden style={{ position: 'absolute', inset: 0, background: '#fbe3ea', opacity: fade ? 1 : 0, transition: 'opacity .3s', pointerEvents: 'none' }} />
      {toast && <div style={{ position: 'absolute', left: 0, right: 0, top: '20%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(255,250,246,0.96)', color: INK, borderRadius: 999, padding: '8px 20px', fontWeight: 700 }}>{toast}</div></div>}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(24px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 10, pointerEvents: 'none' }}>
        {ui.mode === 'ride' && ui.door && <button data-ui data-testid="house" style={PILL} onClick={() => P('door')}>{NAMES.mine}</button>}
        {card && <button data-ui data-testid="close" style={{ ...PILL, padding: '12px 20px' }} onClick={() => P('close')}>{T.close}</button>}
        {(ui.mode === 'watch' || ui.mode === 'door') && !card && <><button data-ui data-testid="ride" style={{ ...PILL, padding: '12px 20px', opacity: 0.92 }} onClick={() => P('leave')}>{T.ride}</button><button data-ui data-testid="enter" style={{ ...PILL, background: '#f08aa6', borderColor: '#f08aa6', color: '#fffaf6', padding: '12px 34px' }} onClick={() => P('enter')}>{T.enter}</button></>}
      </div>
    </div>
  );
}
