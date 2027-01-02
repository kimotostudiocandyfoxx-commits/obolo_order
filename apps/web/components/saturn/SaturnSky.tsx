'use client';
// SATURN EXPLORE: the SKY (SATURN-EXPLORE-DESIGN 3, phase P3). The winged Bati flies freely over an endless field of floating record courses and a cloud sea (turn-then-go, fixed altitude, world-fixed camera looking north-down), picks one:
//   - free flight: drag = a direction (the flier turns, then goes); tap a course = autopilot there; tap a genre chip = autopilot to the nearest course of that genre (7 chips, NO ぐち: it has no public course);
//   - the 降りる chip appears near a course (not when it sleeps); tap = DESCEND (glide to the start gate, wings fold, veil) -> onDescend(course);
//   - ホーム = autopilot back to the launch point, then onHome() (the home scene plays the landing); 戻る = onBack();
//   - sleeping genres (the feed says too few voices) are drawn grey with "ねむってる" and cannot be entered.
// One WebGL canvas + a thin DOM overlay. Budget: <= 28 draws / 60k triangles. ?manual=1 hands the clock to window.__saturn.step.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { TRIKE_LEN, genreOf, type GenreId } from '@/lib/saturnplay/config';
import type { CourseAwake, SaturnSource } from '@/lib/saturnplay/types';
import { PUBLIC_GENRES, SKY, canDescend, chunkCourse, coursesNear, nearestOfGenre, parseCourseId, type SkyCourse } from '@/lib/saturnplay/explore/skyField';
import { rampForSkyX } from '@/lib/saturnplay/explore/takeoff';
import { createFlight, flyTo, updateFlight, type Flight } from '@/lib/saturnplay/explore/flight';
import { createWings, flapAngle, flightPose, setWings, stepWings, wheelSpinScale } from '@/lib/saturnplay/explore/wings';
import type { CourseRef } from '@/lib/saturnplay/explore/flow';
import { BEND } from '@/components/meadow/look';
import { BluenaButton } from '@/components/moon/Bluena';
import { createBluenaFollower } from '@/components/moon3d/bluenaModel';
import { BLUENA_PICK_PX } from '@/lib/moon3d/bluena';
import { openBluena } from '@/lib/bluena/api';
import { DPR_CAP, createProbe, lowerTier, pushFrame } from '@/lib/saturnplay/perfTier';
import { createSaturnTextures, pickTier, rememberTier } from './saturnTextures';
import { createSkyWorld, disposeSkyGeometries, gateWorld } from './skyWorld';
import { loadTrikeRider } from './trike';
import { createWingsMesh } from './wingsMesh';

/** the sky camera (the shared sky pose idea of design 3.3, wider than a plaza because the courses are 40 u across): world-fixed, looking north (-z) and down */
export const SKYCAM = { fov: 52, dist: 92, pitchDeg: 34, ahead: 20, lag: 0.3 } as const;
export type SaturnSkyProps = {
  source: SaturnSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null };
  /** open the sky at the place of a course (its id) or a point; default = the launch point */ startAt?: string | { x: number; z: number } | null;
  manual?: boolean; reducedMotion?: boolean; noRider?: boolean; maxDpr?: number;
  /** DESCEND finished: the host mounts the course race */ onDescend?: (c: CourseRef) => void; /** the home token: the host mounts My Saturn with the landing cutscene */ onHome?: (ramp: 'left' | 'centre' | 'right') => void; onBack?: () => void;
};
type Ui = { near: { genre: GenreId; sleeping: boolean } | null; awake: Record<string, boolean>; reduced: boolean; veil: number; busy: boolean; hint: boolean };
const T = { down: 'おりる', home: 'ホーム', back: 'もどる', calm: 'ゆったり', sleeping: 'ねむってる' };
export type SkyApi = { step(sec: number, hz?: number): void; state(): Record<string, unknown>; stick(x: number, z: number): void; chip(g: GenreId): void; descend(): void; home(): void; setReduced(b: boolean): void; stats(): Record<string, unknown>; flush(): Promise<void>; teleport(x: number, z: number): void };

export function SaturnSky(p: SaturnSkyProps) {
  const host = useRef<HTMLDivElement>(null);
  const [ui, setUi] = useState<Ui>({ near: null, awake: {}, reduced: !!p.reducedMotion, veil: 1, busy: false, hint: true });
  const api = useRef<{ press: (k: string, a?: unknown) => void } | null>(null); const [showBluena, setShowBluena] = useState(false);
  useEffect(() => {
    const el = host.current!; let disposed = false; let raf = 0;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); const dpr = Math.min(window.devicePixelRatio || 1, p.maxDpr ?? 2); renderer.setPixelRatio(dpr); renderer.outputColorSpace = THREE.SRGBColorSpace; el.prepend(renderer.domElement); const cv = renderer.domElement; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const tx = createSaturnTextures(pickTier(), { maxAnisotropy: renderer.capabilities.getMaxAnisotropy() });
    const world = createSkyWorld(tx); const camera = new THREE.PerspectiveCamera(SKYCAM.fov, 0.46, 1, 2400);
    const tr = loadTrikeRider(p.avatar.animal, p.avatar.colour, p.avatar.look ?? null, !!p.noRider); tr.root.rotation.order = 'YXZ'; world.scene.add(tr.root);
    const wings = createWingsMesh(); tr.lean.add(wings.group); const bluena = createBluenaFollower({ light: false }); world.scene.add(bluena.group); setShowBluena(true);
    let sx = 0, sz = 0; if (typeof p.startAt === 'string') { const k = parseCourseId(p.startAt); const c = k ? chunkCourse(k.cx, k.cz) : null; if (c) { sx = c.x; sz = c.z + 30; } } else if (p.startAt) { sx = p.startAt.x; sz = p.startAt.z; }
    const flight: Flight = createFlight(sx, sz, Math.PI); const wing = createWings(true);
    const G = { flight, wing, time: 0, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, stick: null as { x: number; z: number } | null, awake: {} as Record<string, boolean>, stage: {} as Record<string, number>, oshi: [] as GenreId[], intro: 0, veil: 1, desc: null as null | { t: number; from: { x: number; z: number }; to: { x: number; z: number }; course: SkyCourse }, goingHome: false, homeT: -1, done: false, focus: new THREE.Vector3(sx, SKY.flyY, sz - SKYCAM.ahead), bl: null as THREE.Vector3 | null, lean: 0, y: SKY.flyY as number, near: null as SkyCourse | null, uiAt: 0, live: [] as SkyCourse[], hint: true, genreFlying: null as GenreId | null };
    const stats = { frames: 0, maxCalls: 0, maxTris: 0 };
    void p.source.exploreCourses().then((l: CourseAwake[]) => { if (disposed) return; for (const g of l) { G.awake[g.genre] = g.awake; G.stage[g.genre] = g.awake ? g.stage ?? 0 : 0; } }).catch(() => undefined);
    void p.source.getOshi().then((l) => { if (!disposed) G.oshi = l; }).catch(() => undefined);
    const awakeOf = (g: GenreId) => G.awake[g] !== false;
    const resize = () => { const r = el.getBoundingClientRect(); const w = Math.max(1, r.width), h = Math.max(1, r.height); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    const v3 = new THREE.Vector3(); let lastUi = ''; let bluenaScreen: { x: number; y: number } | null = null;
    const pushUi = () => { const n = G.near; const u: Ui = { near: n ? { genre: n.genre, sleeping: !awakeOf(n.genre) } : null, awake: { ...G.awake }, reduced: G.reduced, veil: G.veil, busy: !!G.desc || G.homeT >= 0, hint: G.hint }; const key = JSON.stringify([u.near, u.awake, u.reduced, Math.round(u.veil * 20), u.busy, u.hint]); if (key !== lastUi) { lastUi = key; setUi(u); } };
    const startDescend = () => { const n = G.near; if (!n || G.desc || G.homeT >= 0 || !awakeOf(n.genre)) return; const g = gateWorld(n); G.desc = { t: 0, from: { x: G.flight.x, z: G.flight.z }, to: g, course: n }; G.flight.auto = null; G.hint = false; };
    const startHome = () => { if (G.desc || G.homeT >= 0) return; G.goingHome = true; flyTo(G.flight, 0, 0); G.hint = false; };
    const DESC = 1.9;
    const tick = (dt: number) => {
      G.time += dt; const f = G.flight; G.intro = Math.min(1, G.intro + dt / 0.8);
      if (G.desc) { // DESCEND: glide to the start gate, the wings fold, the veil closes, then the host mounts the course
        const d = G.desc; d.t += dt; const k = Math.min(1, d.t / DESC), e = k * k * (3 - 2 * k); f.x = d.from.x + (d.to.x - d.from.x) * e; f.z = d.from.z + (d.to.z - d.from.z) * e; f.speed = 8 * (1 - e); G.y = SKY.flyY + (SKY.courseY + 3.2 - SKY.flyY) * e; f.heading += Math.atan2(Math.sin(Math.atan2(d.to.x - f.x, d.to.z - f.z) - f.heading), Math.cos(Math.atan2(d.to.x - f.x, d.to.z - f.z) - f.heading)) * Math.min(1, dt * 3);
        if (d.t > 0.9) setWings(G.wing, false); G.veil = d.t > 1.2 ? Math.min(1, (d.t - 1.2) / 0.7) : 0; if (d.t >= DESC && !G.done) { G.done = true; p.onDescend?.({ kind: 'genre', genre: d.course.genre, variant: d.course.variant, id: d.course.id, stage: G.stage[d.course.genre] ?? 0 }); }
      } else if (G.homeT >= 0) { G.homeT += dt; G.veil = Math.min(1, G.homeT / 0.7); if (G.homeT >= 0.7 && !G.done) { G.done = true; p.onHome?.(rampForSkyX(G.flight.x)); } }
      else { updateFlight(f, dt, G.stick, G.reduced); G.y = SKY.flyY + Math.sin(G.time * 1.3) * 0.35; G.veil = 1 - G.intro; if (G.goingHome && f.arrived) { G.homeT = 0; G.goingHome = false; } }
      stepWings(G.wing, dt, G.reduced);
      // the live courses, the nearest one in reach (the 降りる chip)
      G.live = coursesNear(f.x, f.z, SKY.range, SKY.cap, G.oshi); const n = G.live[0]; G.near = n && canDescend(n, f.x, f.z) ? n : null;
      // the flier: bank into a turn <= 10 degrees, a little nose-up when fast, wings open and flapping
      const lean = Math.max(-1, Math.min(1, -f.turn / 2.4)); G.lean += (lean - G.lean) * Math.min(1, dt * 5); const fp = flightPose(G.desc ? -0.4 : f.speed / 24 * 0.3, G.lean);
      tr.root.position.set(f.x, G.y, f.z); tr.root.rotation.set(fp.pitch, f.heading, 0, 'YXZ'); tr.root.scale.setScalar(3.2); tr.lean.rotation.z = fp.bank; tr.update(dt, (f.speed / TRIKE_LEN) * wheelSpinScale(G.wing.u));
      const bulge = wings.update(G.wing, G.time, Math.min(1, f.speed / 18), G.reduced); tr.lean.scale.set(TRIKE_LEN * (1 + bulge), TRIKE_LEN, TRIKE_LEN);
      // the camera: world-fixed, looking north and down; the focus sits ahead of the flier up the screen (the flier low in the frame, the thumb area free)
      const fa = 1 - Math.exp(-dt / SKYCAM.lag); G.focus.x += (f.x - G.focus.x) * fa; G.focus.z += (f.z - SKYCAM.ahead - G.focus.z) * fa; G.focus.y += (G.y - G.focus.y) * fa;
      const pr = (SKYCAM.pitchDeg * Math.PI) / 180; camera.position.set(G.focus.x, G.focus.y + Math.sin(pr) * SKYCAM.dist, G.focus.z + Math.cos(pr) * SKYCAM.dist); camera.lookAt(G.focus); if (Math.abs(camera.fov - SKYCAM.fov) > 1e-3) { camera.fov = SKYCAM.fov; camera.updateProjectionMatrix(); }
      BEND.uBend.value = 0.0021; BEND.uFocus.value.set(f.x, f.z); world.update({ time: G.time, cam: camera, fx: f.x, fz: f.z, courses: G.live, awake: awakeOf, stage: (g) => G.stage[g] ?? 0, oshi: (g) => G.oshi.includes(g), calm: G.reduced, tier: tx.tier });
      // Bluena: rear-right of the flier in the camera's frame (a per-scene constant; lib/follower has no flight-offset hook)
      { const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0); const tgt = new THREE.Vector3(f.x, G.y + 4.2, f.z).addScaledVector(right, 4.6).add(new THREE.Vector3(0, 0, 4.2)); if (!G.bl) G.bl = tgt.clone(); G.bl.lerp(tgt, 1 - Math.exp(-4 * dt)); bluena.update(dt, { x: f.x, y: G.y, z: f.z, yaw: f.heading, scale: 2.0 }); bluena.group.position.copy(G.bl); bluena.group.scale.setScalar(5.2);
        bluenaScreen = (() => { const c = bluena.centre(); const v = new THREE.Vector3(c.x, c.y, c.z).project(camera); const r = el.getBoundingClientRect(); return v.z < 1 ? { x: (v.x * 0.5 + 0.5) * r.width, y: (-v.y * 0.5 + 0.5) * r.height } : null; })(); }
      G.uiAt += dt; if (G.uiAt > 0.08) { G.uiAt = 0; pushUi(); }
      void flapAngle; void v3;
    };
    const draw = () => { renderer.render(world.scene, camera); const i = renderer.info.render; stats.frames++; stats.maxCalls = Math.max(stats.maxCalls, i.calls); stats.maxTris = Math.max(stats.maxTris, i.triangles); };
    let prev = performance.now(); const probe = createProbe(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const raw = (now - prev) / 1000, dt = Math.min(0.05, Math.max(0, raw)); prev = now; if (pushFrame(probe, raw) === 'down') { const lo = lowerTier(tx.tier); if (lo) { tx.setTier(lo); rememberTier(lo); renderer.setPixelRatio(Math.min(dpr, DPR_CAP[lo])); resize(); } } tick(dt); draw(); };
    if (!p.manual) raf = requestAnimationFrame(loop); else { tick(1 / 60); draw(); }
    // ---- input: drag = a direction (the thumb anchors where it lands); a tap on a course = autopilot; the chips / buttons are DOM ----
    let down: { x: number; y: number } | null = null; let dragged = false; const rect = () => el.getBoundingClientRect();
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('[data-ui]')) return; if (G.desc || G.homeT >= 0) return; down = { x: e.clientX, y: e.clientY }; dragged = false; };
    const onMove = (e: PointerEvent) => { if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 14) { dragged = true; G.hint = false; G.genreFlying = null; const m = Math.min(1, Math.hypot(dx, dy) / 70); G.stick = { x: (dx / Math.hypot(dx, dy)) * m, z: (dy / Math.hypot(dx, dy)) * m }; } };
    const onUp = (e: PointerEvent) => {
      if (!down) return; const r = rect(); const wasDrag = dragged; down = null; G.stick = null; if (wasDrag) return;
      if (bluenaScreen && Math.hypot(e.clientX - r.left - bluenaScreen.x, e.clientY - r.top - bluenaScreen.y) < BLUENA_PICK_PX * 1.6) { openBluena(); return; }
      let best: SkyCourse | null = null, bd = 64 * 64; for (const c of G.live) { v3.set(c.x, SKY.courseY, c.z).project(camera); if (v3.z > 1) continue; const dx = (v3.x * 0.5 + 0.5) * r.width - (e.clientX - r.left), dy = (-v3.y * 0.5 + 0.5) * r.height - (e.clientY - r.top); const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = c; } }
      if (best) { const g = gateWorld(best); flyTo(G.flight, (best.x + g.x) / 2, (best.z + g.z) / 2 + 14); G.hint = false; }
    };
    const onCancel = () => { down = null; G.stick = null; };
    const noScroll = (e: TouchEvent) => { if (!(e.target as HTMLElement).closest('[data-scroll]')) e.preventDefault(); }; el.addEventListener('touchmove', noScroll, { passive: false }); el.style.overscrollBehavior = 'none';
    el.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onCancel);
    const chip = (g: GenreId) => { if (G.desc || G.homeT >= 0) return; const c = nearestOfGenre(G.flight.x, G.flight.z, g, 14, G.oshi); if (c) { const gw = gateWorld(c); flyTo(G.flight, (c.x + gw.x) / 2, (c.z + gw.z) / 2 + 14); G.genreFlying = g; G.hint = false; } };
    const press = (k: string, a?: unknown) => { if (k === 'down') startDescend(); else if (k === 'home') startHome(); else if (k === 'back') p.onBack?.(); else if (k === 'reduced') G.reduced = !!a; else if (k === 'chip') chip(a as GenreId); pushUi(); };
    api.current = { press };
    const w = window as unknown as { __saturn?: SkyApi; __saturnScene?: THREE.Scene }; if (p.manual) w.__saturnScene = world.scene;
    w.__saturn = {
      step(sec, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n; i++) tick(1 / hz); draw(); pushUi(); },
      state: () => ({ kind: 'sky', x: G.flight.x, z: G.flight.z, heading: G.flight.heading, speed: G.flight.speed, auto: !!G.flight.auto, arrived: G.flight.arrived, near: G.near?.id ?? null, nearSleeping: G.near ? !awakeOf(G.near.genre) : null, live: G.live.map((c) => c.id), liveDraws: world.liveCount(), awake: G.awake, desc: G.desc ? G.desc.t : null, homeT: G.homeT, wingU: G.wing.u, veil: G.veil, reduced: G.reduced, riderReady: !!tr.rider, trike: tr.kind(), time: G.time, y: G.y }),
      stick: (x, z) => { G.stick = Math.hypot(x, z) > 0.01 ? { x, z } : null; }, chip, descend: startDescend, home: startHome, setReduced: (b) => press('reduced', b), teleport: (x, z) => { G.flight.x = x; G.flight.z = z; G.focus.set(x, SKY.flyY, z - SKYCAM.ahead); },
      stats: () => ({ top: (() => { const l: [string, number][] = []; world.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; const n = (g.index ? g.index.count : g.attributes.position.count) / 3; l.push([m.name || m.type, Math.round(n * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1))]); } }); return l.sort((a, b) => b[1] - a[1]).slice(0, 14); })(), ...stats, draws: renderer.info.render.calls, tris: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, dpr }),
      flush: () => new Promise((r) => setTimeout(r, 30)),
    };
    return () => { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('touchmove', noScroll); el.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onCancel); bluena.dispose(); tr.dispose(); wings.dispose(); world.dispose(); disposeSkyGeometries(); tx.dispose(); renderer.dispose(); renderer.forceContextLoss(); cv.remove(); delete w.__saturn; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const P = (k: string, a?: unknown) => api.current?.press(k, a);
  const btn = 'pointer-events-auto select-none rounded-full px-5 py-2 text-[15px] font-bold tracking-wide shadow-[0_6px_18px_rgba(90,60,120,0.25)] active:scale-95 transition-transform'; const pill = { background: 'rgba(255,250,236,0.94)', color: '#6a5384', border: '2px solid #e8d3a0' } as const;
  return (
    <div ref={host} data-testid="saturn-sky" className="relative h-full w-full overflow-hidden" style={{ touchAction: 'none', background: '#f6d6bf', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div className="pointer-events-none absolute inset-0" style={{ background: '#fff4e0', opacity: ui.veil, zIndex: 3 }} aria-hidden />
      <div className="absolute left-3 flex gap-2" style={{ top: 'max(12px, env(safe-area-inset-top))', zIndex: 4 }}>
        {p.onBack && <button data-ui data-testid="sky-back" className={`${btn} !px-4 !py-2`} style={pill} onClick={() => P('back')} aria-label={T.back}>‹</button>}
        <button data-ui data-testid="sky-home" className={`${btn} !py-2`} style={{ ...pill, opacity: ui.busy ? 0.5 : 1 }} onClick={() => P('home')}>{T.home}</button>
      </div>
      <div className="pointer-events-none absolute right-3" style={{ top: 'max(12px, env(safe-area-inset-top))', zIndex: 4 }}><button data-ui data-testid="calm" className={`${btn} !px-4 !py-2 !text-[14px]`} style={{ ...pill, opacity: ui.reduced ? 1 : 0.7 }} onClick={() => P('reduced', !ui.reduced)} aria-pressed={ui.reduced}>{T.calm}{ui.reduced ? ' ✓' : ''}</button></div>
      {ui.near && !ui.near.sleeping && !ui.busy && <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 74px)', zIndex: 4 }}><button data-ui data-testid="sky-down" className={`${btn} !px-8 !py-3 !text-[18px]`} style={{ background: '#f4a6c0', color: '#fff', border: '3px solid #fff4e0' }} onClick={() => P('down')}>{T.down}</button></div>}
      {ui.near && ui.near.sleeping && <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 74px)', zIndex: 4 }}><div className="rounded-full px-5 py-2 text-[14px]" style={pill} data-testid="sky-sleeping">{T.sleeping}</div></div>}
      <div data-ui data-scroll data-testid="sky-chips" className="absolute inset-x-0 flex gap-2 overflow-x-auto px-3 pb-1" style={{ bottom: 'max(14px, env(safe-area-inset-bottom))', zIndex: 4, scrollbarWidth: 'none' }}>
        {PUBLIC_GENRES.map((g) => { const gi = genreOf(g)!; const sl = ui.awake[g] === false; return <button key={g} data-testid={`chip-${g}`} className="shrink-0 select-none rounded-full px-4 py-2 text-[14px] font-bold" style={{ background: sl ? 'rgba(236,230,240,0.92)' : 'rgba(255,250,236,0.96)', color: sl ? '#9a8fa8' : '#6a5384', border: `2px solid ${sl ? '#c9c0d3' : gi.hex}`, boxShadow: '0 4px 12px rgba(90,60,120,0.18)' }} onClick={() => P('chip', g)}>{gi.label}</button>; })}
      </div>
      {ui.hint && !ui.busy && <div className="pointer-events-none absolute inset-x-0 text-center text-[15px]" style={{ bottom: '28%', color: 'rgba(255,248,230,0.9)', textShadow: '0 2px 8px rgba(90,60,120,0.5)', zIndex: 2 }} aria-hidden>ゆびで とんでみよう</div>}
      {showBluena && <BluenaButton shared hideButton />}
    </div>
  );
}
