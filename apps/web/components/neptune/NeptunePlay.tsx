'use client';
// My Neptune, v0 lab scene (NEPTUNE-DESIGN-V2): swim the sea-going Bati through the drifting sea-snow, dock at an oshi bubble (a fan of up to 8 game capsules of that genre opens: tap = taste card, tap the same capsule again = keep), or swim to My Bubble's door.
// One WebGL canvas + a thin DOM overlay. State is pure (lib/neptune/*) and advanced by tick(dt); ?manual=1 hands the clock to window.__neptune.step (deterministic QA). Procedural stand-ins: the look is decided by the concept rounds.
// The sea floor is a small SPHERE-style planet: the shared globe bend (components/meadow/look.ts BEND) is set here, focus = the camera target, and restored on unmount.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import type { PlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import { MakerFace } from '@/components/planet/plaza/PlazaCard';
import { createPlazaRocket } from '@/components/planet/plaza/rocket';
import { PlanetJump } from '@/components/moon3d/PlanetJump';
import type { Destination } from '@/lib/moon3d/destinations';
import { useSeats } from '@/components/planet/plaza/PlazaShow';
import type { ShowPool } from '@/lib/planet/plaza/show';
import { NeptuneShow } from './NeptuneShow';
import { usePlazaCard } from '@/lib/planet/plaza/usePlazaCard';
import { PlazaHud } from '@/components/planet/plaza/PlazaHud';
import { readGame } from '@/lib/neptune/work';
import { ALL_SITES, GLOBE, NEPTUNE_GENRES, MOVE, MY_SITE, RIDER_H, START, genreOf, hasDoor, siteById } from '@/lib/neptune/config';
import { groundHeight } from '@/lib/neptune/terrain';
import { bendDrop } from '@/lib/neptune/terrain';
import { createSwim, goalOf, leave, setTarget, stepSwim } from '@/lib/neptune/ride';
import { placeAround, placeAroundSite, type Floating } from '@/lib/neptune/around';
import { closedShellThumb, shellTintOf, tintOfGame } from './closedShellThumb';
import type { NeptuneGame, NeptuneSource } from '@/lib/neptune/types';
import { neptuneTierSettings } from '@/lib/neptune/tier';
import { reportGlOk } from '@/lib/gl/report';
import { BEND } from '@/components/meadow/look';
import { createWorld } from './world';
import { loadWhaleBati } from './whale';
import { ShellConsole } from './ShellConsole';
import NeptuneInterior from './NeptuneInterior';

export type NeptunePlayProps = {
  source: NeptuneSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; stage?: number; visit?: PlazaVisit;
  /** QA start: swim (outside), dock (parked at the first oshi bubble), door (parked at My Bubble's door) */ start?: 'swim' | 'dock' | 'door'; reducedMotion?: boolean; noRider?: boolean;
  /** the Bati reached My Bubble's door: the host shows the inside */ onHouse?: () => void; onExit?: () => void;
  anchorRef?: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
};
type Ui = { mode: string; site: string | null; door: boolean; ready: boolean; reduced: boolean };
export type NeptuneApi = {
  step(sec: number, hz?: number): void; state(): Record<string, unknown>; stats(): Record<string, unknown>; go(x: number, z: number): void; tp(x: number, z: number, heading?: number): void; enter(id?: string): void; leave(): void; buildingAt(): number[] | null; sit(): boolean; fly(d: Destination): boolean | void; rocketState(): unknown; inside(id?: string): void; stage(n: number): void; setReduced(b: boolean): void; door(): boolean;
  tapGame(i: number): string; openShell(): boolean; flush(): Promise<void>;
};
const T = { enter: 'はいる', kept: 'ブルーナに入れた', keepHint: 'もういちど タップで ブルーナへ', empty: 'まだゲームがないよ', play: 'あそぶ', shellKept: 'ブルーナに入れた', inside: 'なかは まだ つくってないよ' };

export function NeptunePlay(p: NeptunePlayProps) {
  const host = useRef<HTMLDivElement>(null);
  const [ui, setUi] = useState<Ui>({ mode: 'swim', site: null, door: (p.stage ?? 8) >= 2, ready: false, reduced: !!p.reducedMotion });
  const [fan, setFan] = useState<{ site: string; games: NeptuneGame[] } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [insideId, setInsideId] = useState('my'); const [inside, setInside] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('inside') === '1'); // the inside of My Bubble is open
  const [shell, setShell] = useState<NeptuneGame | null>(null); // the seashell console is open on this game
  const api = useRef<{ press: (k: string, a?: unknown) => void; tapGame: (i: number) => string } | null>(null);
  const fanRef = useRef<typeof fan>(null); fanRef.current = fan;
  useEffect(() => { let off = false; for (const g of fan?.games ?? []) { const tint = shellTintOf(genreOf(g.genre)?.hex ?? '#c9b6ea'); void closedShellThumb(tint, 128).then((u) => { if (u && !off) setThumbs((t) => (t[tint] ? t : { ...t, [tint]: u })); }); } return () => { off = true; }; }, [fan]);
  const shellRef = useRef<NeptuneGame | null>(null); shellRef.current = shell;
  const floatRef = useRef<Floating[]>([]); const [thumbs, setThumbs] = useState<Record<string, string>>({});
  /** keep is the shared rule (lib/planet/plaza): the opened shell takes the place of the card; kept after 3 s, or when it closes after playing; a swipe throws it away */
  const card = usePlazaCard<NeptuneGame>({ planet: 'neptune', read: readGame, onKeep: (g) => { void p.source.keep(g.id); } });
  /** Showtime: a tap on the rider sitting at an oshi bench (or at My Bubble's door) = sit; the fresh games then come as open shells (NeptuneShow) */
  const seats = useSeats<NeptuneGame>(readGame); const [pool, setPool] = useState<ShowPool<NeptuneGame> | null>(null); const [jump, setJump] = useState(false); const sitRef = useRef<() => boolean>(() => false); const poolRef = useRef(pool); poolRef.current = pool;
  sitRef.current = () => {
    if (pool || shell || inside) return false;
    if (ui.mode === 'dock' && ui.site) { const st = siteById(ui.site), f = fanRef.current, r = seats.sit({ oshi: f && f.site === ui.site ? f.games : [] }, st?.genre ? genreOf(st.genre)?.word : undefined); if (r) { setPool(r); return true; } return false; }
    if (ui.mode === 'door') { const r = seats.sit({ friends: floatRef.current.map((x) => x.game).filter((g) => !g.mine) }); if (r) { setPool(r); return true; } }
    return false;
  };
  const cardRef = useRef(card); cardRef.current = card; const x0Ref = useRef<number | null>(null); const playedRef = useRef(false);
  useEffect(() => {
    if (!shell) return; playedRef.current = false; cardRef.current.open(shell);
    return () => { cardRef.current.hold('content', false); cardRef.current.leave(); };
  }, [shell]);
  useEffect(() => {
    const el = host.current!; let disposed = false; let raf = 0; const tierS = neptuneTierSettings();
    const prevBend = { k: BEND.uBend.value, x: BEND.uFocus.value.x, y: BEND.uFocus.value.y }; BEND.uBend.value = GLOBE.bend; BEND.uFocus.value.set(START.x, START.z);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!p.manual }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tierS.maxDpr)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.prepend(renderer.domElement); const cv = renderer.domElement; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    const world = createWorld({ stage: p.stage ?? 8 }); const camera = new THREE.PerspectiveCamera(38, 0.46, 0.3, 1800);
    const bati = loadWhaleBati(p.avatar.animal, p.avatar.colour, p.avatar.look ?? null, !!p.noRider); world.scene.add(bati.root);
    let around: NeptuneGame[] = []; void p.source.around(tierS.capsules).then((g) => { around = g; }).catch(() => undefined);
    const swim = createSwim(START.x, START.z, START.heading);
    const G = { time: 0, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, cx: START.x as number, cy: 0, cz: START.z as number, orbit: 0, uiAt: 0, lastKey: '', houseFired: false, fanFor: null as string | null, stage: p.stage ?? 8 };
    // the rocket lands on free sea floor left of the path and leaves from where the visitor swims (the shared play, in this planet's size)
    const rocket = createPlazaRocket({ planet: 'neptune', scene: world.scene, camera, renderer, figH: RIDER_H, site: { x: -8.6, z: 18.6 }, spec: p.avatar, reduced: !!p.reducedMotion || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, stay: !!p.manual, place: (x, z) => { swim.x = x; swim.z = z; swim.target = null; swim.speed = 0; G.cx = x; G.cz = z; } });
    const stats = { frames: 0, maxCalls: 0, maxTris: 0 }; let glOk = false;
    if (p.start === 'door') { swim.x = 0; swim.z = 20; swim.heading = Math.PI; setTarget(swim, 0, 0); for (let i = 0; i < 60 * 14 && swim.mode !== 'door'; i++) stepSwim(swim, 1 / 60, { stage: G.stage }); swim.doorDone = false; G.houseFired = true; }
    if (p.start === 'dock') { const s = ALL_SITES[Math.min(ALL_SITES.length - 1, Math.max(1, Number(new URLSearchParams(window.location.search).get('dock') ?? 1) || 1))]; swim.x = s.cx; swim.z = s.cz + s.R + 6; swim.heading = Math.PI; setTarget(swim, s.cx, s.cz); for (let i = 0; i < 60 * 20 && swim.mode !== 'dock'; i++) stepSwim(swim, 1 / 60, { stage: G.stage }); }
    G.cx = swim.x; G.cz = swim.z;
    const resize = () => { const r = el.getBoundingClientRect(); const w = Math.max(1, r.width), h = Math.max(1, r.height); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    const toastNow = (s: string) => { setToast(s); window.setTimeout(() => setToast((t) => (t === s ? null : t)), 2200); };
    const zoomQ = Math.max(0.15, Math.min(2, Number(new URLSearchParams(window.location.search).get('zoom')) || 1)); // QA: ?zoom=0.3 = camera 3x closer (glasses / model checks)
    const topQ = new URLSearchParams(window.location.search).get('view') === 'top'; /* QA: the whole ring seen from above */ const frontQ = new URLSearchParams(window.location.search).get('view') === 'front'; // QA: the camera in front of the Bati (its face, the glasses)
    const tick = (dt: number) => {
      G.time += dt; stepSwim(swim, dt, { stage: G.stage, reduced: G.reduced });
      const kk = 1 - Math.exp(-dt * (G.reduced ? 40 : 4)); const nook = swim.mode === 'dock' ? siteById(swim.site) : null; const pull = (swim.mode === 'swim' ? 1.02 : 1.05) * zoomQ;
      const tx = nook ? nook.cx : swim.x, tz = nook ? nook.cz + 1.5 : swim.z; G.cx += (tx - G.cx) * kk; G.cz += (tz - G.cz) * kk;
      BEND.uFocus.value.set(G.cx, G.cz); // the globe rolls away from where the camera looks
      const bob = G.reduced ? 0 : Math.sin(G.time * 1.3) * MOVE.bob; const gy = groundHeight(swim.x, swim.z); const by = gy + MOVE.height + bob + bendDrop(BEND.uBend.value, swim.x, swim.z, G.cx, G.cz);
      bati.root.position.set(swim.x, by, swim.z); bati.root.rotation.set(0, swim.heading, 0); bati.lean(Math.max(-1, Math.min(1, -swim.yawRate / 0.9)) * 0.1); bati.update(dt);
      G.cy += (by - G.cy) * kk; bati.root.visible = !rocket.riderHidden();
      floatRef.current = placeAround(around, G.time, tierS.capsules, G.reduced); { const dk = swim.mode === 'dock' ? siteById(swim.site) : null, fg = fanRef.current; if (dk && fg && fg.site === dk.id) floatRef.current = [...floatRef.current, ...placeAroundSite(fg.games, G.time, 8, G.reduced, dk)]; }  world.setFloating(floatRef.current, { hide: shellRef.current?.id ?? null, t: G.time });
      if (swim.doorDone && !G.houseFired) { G.houseFired = true; p.onHouse?.(); setInsideId('my'); setInside(true); }
      if (topQ) { camera.position.set(0, 120, 28); camera.lookAt(0, 0, 0); BEND.uFocus.value.set(0, 0); } else if (frontQ) { camera.position.set(G.cx, G.cy + 11 * pull, G.cz - 22 * pull); camera.lookAt(G.cx, G.cy + 2.5, G.cz + 10); } else { const orbT = nook ? (swim.mode === 'dock' && nook.kind === 'oshi' ? Math.atan2(-nook.cx, -nook.cz) : (nook.cx >= 0 ? 1 : -1) * (nook.cz < 8 ? 1.15 : 0.7)) : 0; { let dO = orbT - G.orbit; dO -= Math.round(dO / (Math.PI * 2)) * Math.PI * 2; G.orbit += dO * kk; } /* docked: look from the door side, so the entrance faces the camera */ const so = Math.sin(G.orbit), co = Math.cos(G.orbit); const dkS = swim.mode === 'dock' ? siteById(swim.site) : null, fx = dkS ? G.cx * 0.15 + dkS.cx * 0.85 : G.cx, fz = dkS ? G.cz * 0.15 + dkS.cz * 0.85 : G.cz; /* docked: the building is the middle of the picture */ camera.position.set(fx + so * 22 * pull, G.cy + 13 * pull, fz + co * 22 * pull); if (dkS) camera.lookAt(fx, G.cy + 3.4, fz); else camera.lookAt(G.cx - so * 12, G.cy + 2, G.cz - co * 12); } world.fog.near = topQ ? 900 : 40; if (topQ) world.fog.far = 2400; world.update(G.time, camera, G.reduced, topQ ? { x: 0, z: 0 } : { x: G.cx, z: G.cz });
      rocket.frame(dt);
      const want = swim.mode === 'dock' ? swim.site : null;
      if (want !== G.fanFor) { G.fanFor = want; if (!want) { setFan(null); } else { const genre = siteById(want)?.genre; if (genre) void p.source.shelf(genre, 8).then((games) => { if (!disposed && G.fanFor === want) setFan({ site: want, games }); }).catch(() => { if (!disposed) setFan({ site: want, games: [] }); }); } }
      if (!glOk) { glOk = true; reportGlOk('neptune'); }
      G.uiAt += dt; if (G.uiAt > 0.08) { G.uiAt = 0; const u: Ui = { mode: swim.mode, site: swim.site, door: hasDoor(G.stage), ready: p.noRider || !!bati.rider, reduced: G.reduced }; const key = JSON.stringify(u); if (key !== G.lastKey) { G.lastKey = key; setUi(u); } }
    };
    const draw = () => { renderer.render(world.scene, camera); const i = renderer.info.render; stats.frames++; stats.maxCalls = Math.max(stats.maxCalls, i.calls); stats.maxTris = Math.max(stats.maxTris, i.triangles); };
    let prev = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now; tick(dt); draw(); };
    if (!p.manual) raf = requestAnimationFrame(loop); else { tick(1 / 60); draw(); }
    const rect = () => el.getBoundingClientRect();
    // a tap on the screen = a point on the flat map: ray to the plane y = 0 (the bend is gentle near the focus, where the thumb points)
    const groundAt = (cx: number, cy: number) => { const r = rect(); const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, camera); const t = -(rc.ray.origin.y - G.cy) / rc.ray.direction.y; return t > 0 ? { x: rc.ray.origin.x + rc.ray.direction.x * t, z: rc.ray.origin.z + rc.ray.direction.z * t } : null; };
    let down = false;
    const steer = (x: number, y: number) => { if (swim.mode !== 'swim' || rocket.busy()) return; const gp = groundAt(x, y); if (gp) setTarget(swim, gp.x, gp.z); };
    let tapAt: { x: number; y: number; t: number } | null = null;
    /** the floating game shell under a tap (nearest on screen within reach), if any */
    const shellAt = (cx: number, cy: number): NeptuneGame | null => {
      const r = rect(); let best: NeptuneGame | null = null, bd = 1e9; const v = new THREE.Vector3();
      for (const f of floatRef.current) { if (shellRef.current?.id === f.game.id) continue; const gy = f.y + groundHeight(f.x, f.z) + bendDrop(BEND.uBend.value, f.x, f.z, G.cx, G.cz); v.set(f.x, gy, f.z).project(camera); if (v.z > 1) continue; const sx = (v.x * 0.5 + 0.5) * r.width + r.left, sy = (-v.y * 0.5 + 0.5) * r.height + r.top; const d = Math.hypot(sx - cx, sy - cy); if (d < bd && d < (swim.mode === 'dock' ? 30 : 54)) { bd = d; best = f.game; } }
      return best;
    };
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('[data-ui]') || poolRef.current || rocket.busy()) return; tapAt = { x: e.clientX, y: e.clientY, t: performance.now() }; if (shellAt(e.clientX, e.clientY)) return; down = true; steer(e.clientX, e.clientY); };
    const onMove = (e: PointerEvent) => { if (down) steer(e.clientX, e.clientY); };
    const onUp = (e: PointerEvent) => { down = false; const t = tapAt; tapAt = null; if (poolRef.current) return; if (t && performance.now() - t.t < 450 && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 12) { const g = shellAt(t.x, t.y); const an = p.anchorRef?.current?.(); if (!g && an && (swim.mode === 'dock' || swim.mode === 'door') && Math.hypot(t.x - an.x, t.y - (an.y - an.h * 0.5)) < 60 && sitRef.current()) { /* sat down: Showtime */ } else if (g && !shellRef.current) setShell(g); else if (!g && !shellRef.current && swim.mode === 'swim') { const st = MY_SITE, r = rect(), v = new THREE.Vector3(st.cx, groundHeight(st.cx, st.cz) + 3, st.cz).project(camera), sx = (v.x * 0.5 + 0.5) * r.width + r.left, sy = (-v.y * 0.5 + 0.5) * r.height + r.top; if (v.z < 1 && Math.hypot(sx - t.x, sy - t.y) < 90) setTarget(swim, st.cx, st.cz); } else if (!g && swim.mode === 'dock' && !shellRef.current) { const st = siteById(swim.site); if (st) { const r = rect(), v = new THREE.Vector3(st.cx, groundHeight(st.cx, st.cz) + 3, st.cz).project(camera), sx = (v.x * 0.5 + 0.5) * r.width + r.left, sy = (-v.y * 0.5 + 0.5) * r.height + r.top; if (Math.hypot(sx - t.x, sy - t.y) < 130) { setInsideId(st.id); setInside(true); } else { leave(swim); G.houseFired = false; steer(t.x, t.y); } } } } };
    const noScroll = (e: TouchEvent) => e.preventDefault(); el.addEventListener('touchmove', noScroll, { passive: false }); el.style.overscrollBehavior = 'none';
    el.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    const tapGame = (i: number): string => {
      const f = fanRef.current; if (!f) return 'none';
      const g = f.games[i]; if (!g) return 'none';
      setShell(g); return 'open'; // the tapped shell comes to the front, opens on its hinge and is played there
    };
    api.current = { press: (k, a) => { if (k === 'leave') { leave(swim); G.houseFired = false; } else if (k === 'home') { if (swim.mode !== 'swim') { leave(swim); G.houseFired = false; } setTarget(swim, START.x, START.z); } else if (k === 'door') setTarget(swim, MY_SITE.cx, MY_SITE.cz); else if (k === 'reduced') G.reduced = !!a; tick(0); }, tapGame };
    if (p.anchorRef) p.anchorRef.current = () => { const r = rect(); const q = new THREE.Vector3(swim.x, by0(), swim.z).project(camera); const h = new THREE.Vector3(swim.x, by0() + RIDER_H * 1.4, swim.z).project(camera); return { x: r.left + (q.x * 0.5 + 0.5) * r.width, y: r.top + (-q.y * 0.5 + 0.5) * r.height, h: Math.abs(((q.y - h.y) * 0.5) * r.height) }; };
    function by0() { return bati.root.position.y; }
    const w = window as unknown as { __neptune?: NeptuneApi; __neptuneScene?: THREE.Scene };
    if (p.manual) w.__neptuneScene = world.scene;
    const api2: NeptuneApi = {
      step(sec, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n; i++) tick(1 / hz); draw(); },
      state: () => ({ mode: swim.mode, site: swim.site, x: swim.x, z: swim.z, heading: swim.heading, speed: swim.speed, fan: fanRef.current?.games.length ?? 0, stage: world.stage, riderReady: p.noRider || !!bati.rider, bati: bati.kind(), glasses: bati.hasGlasses(), bend: BEND.uBend.value }),
      stats: () => ({ capsules: Math.min(tierS.capsules, 99), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, maxCalls: stats.maxCalls, maxTris: stats.maxTris, world: world.tris(), bati: bati.tris(), tier: world.tier }),
      go: (x, z) => setTarget(swim, x, z), tp: (x, z, h) => { swim.x = x; swim.z = z; if (h !== undefined) swim.heading = h; G.cx = x; G.cz = z; },
      enter: (id) => { const s = id ? siteById(id) : MY_SITE; if (!s || !goalOf(s, G.stage)) return; swim.mode = 'swim'; swim.x = s.cx; swim.z = s.cz + s.R + 6; swim.heading = Math.PI; swim.target = null; swim.cool = 0; G.cx = swim.x; G.cz = swim.z; setTarget(swim, s.cx, s.cz); },
      buildingAt: () => { const dk = swim.mode === 'dock' ? siteById(swim.site) : null; if (!dk) return null; const r = rect(), v = new THREE.Vector3(dk.cx, groundHeight(dk.cx, dk.cz) + 3, dk.cz).project(camera); return [(v.x * 0.5 + 0.5) * r.width + r.left, (-v.y * 0.5 + 0.5) * r.height + r.top]; },
      sit: () => sitRef.current(), fly: (d: Destination) => { if (swim.mode !== 'swim') { leave(swim); G.houseFired = false; } rocket.depart(d, { x: swim.x, z: swim.z }); },
      rocketState: () => rocket.state(),
      inside: (id) => { const st = id ? siteById(id) : MY_SITE; if (!st) return; setInsideId(st.id); setInside(true); },
      leave: () => leave(swim), stage: (n) => { G.stage = Math.max(0, Math.min(8, Math.round(n))); world.setStage(G.stage); }, setReduced: (b) => { G.reduced = b; }, door: () => { if (!hasDoor(G.stage)) return false; setTarget(swim, MY_SITE.cx, MY_SITE.cz); return true; },
      tapGame, openShell: () => { const g = fanRef.current?.games[0]; if (!g) return false; setShell(g); return true; }, flush: () => new Promise((r) => setTimeout(r, 30)),
    };
    w.__neptune = api2;
    return () => { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('touchmove', noScroll); el.removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); bati.dispose(); world.dispose(); renderer.dispose(); cv.remove(); BEND.uBend.value = prevBend.k; BEND.uFocus.value.set(prevBend.x, prevBend.y); delete w.__neptune; delete w.__neptuneScene; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const P = (k: string, a?: unknown) => api.current?.press(k, a);
  const btn: React.CSSProperties = { pointerEvents: 'auto', border: '2px solid #bfe3ea', background: 'rgba(244,252,253,0.95)', color: '#3f6f86', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '12px 26px', boxShadow: '0 6px 18px rgba(50,110,140,0.18)' };
  const site = ui.site ? siteById(ui.site) : null; const word = site?.genre ? genreOf(site.genre)?.word : null;
  return (
    <div ref={host} data-testid="neptune-play" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', touchAction: 'none', background: '#8fc6e4', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      {!shell && p.onExit && <button data-ui style={{ ...btn, position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', padding: '6px 16px' }} onClick={p.onExit} aria-label="もどる">‹</button>}
      {!shell && word && ui.mode !== 'swim' && <div style={{ position: 'absolute', left: 0, right: 0, top: 'max(58px, calc(env(safe-area-inset-top) + 46px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(244,252,253,0.9)', color: '#3f6f86', borderRadius: 999, padding: '4px 16px', fontWeight: 700 }}>{word}</div></div>}
      {toast && <div style={{ position: 'absolute', left: 0, right: 0, top: '38%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(244,252,253,0.96)', color: '#3f6f86', borderRadius: 999, padding: '8px 20px', fontWeight: 700 }}>{toast}</div></div>}
      {inside && !shell && <NeptuneInterior site={insideId} avatar={p.avatar} source={p.source} manual={p.manual} onExit={() => { setInside(false); api.current?.press('leave'); }} />}
      {shell && <div key={shell.id} data-testid="shell-swipe" onPointerDown={(e) => { x0Ref.current = e.clientX; }} onPointerUp={(e) => { const x0 = x0Ref.current; x0Ref.current = null; if (x0 !== null && !playedRef.current && Math.abs(e.clientX - x0) > 90) { cardRef.current.swipe(e.clientX - x0, 0); setShell(null); } }} style={{ position: 'absolute', inset: 0, zIndex: 6 }}><ShellConsole tint={tintOfGame(shell, (g) => genreOf(g)?.hex)} avatar={p.avatar} game={shell} manual={p.manual} reduced={ui.reduced} onPlay={() => { playedRef.current = true; cardRef.current.hold('content', true); }} onClose={() => setShell(null)} />{p.visit && !shell.mine && shell.author.userId !== p.visit.at && <button data-ui data-testid="shell-maker" aria-label={`${shell.author.displayName}さんのバブルへ`} onPointerDown={(e) => e.stopPropagation()} onClick={() => { const fx = p.visit?.tapMaker(shell.author.userId, 'settle'); if (fx?.wipe) setShell(null); }} style={{ position: 'absolute', right: 12, top: 'max(12px, env(safe-area-inset-top))', width: 56, height: 56, border: 'none', background: 'transparent', padding: 0 }}><MakerFace spec={null} size={52} tint="#bfe3ea" /></button>}</div>}
      {seats.note}
      {jump ? <div data-ui style={{ position: 'absolute', inset: 0, zIndex: 40 }}><PlanetJump id="moon" mode="trial" compact rocket={{ here: 'neptune', onGo: (d) => { setJump(false); (window as unknown as { __neptune?: { fly(d: Destination): void } }).__neptune?.fly(d); } }} onClose={() => setJump(false)} /></div> : null}
      {pool && <NeptuneShow pool={pool} avatar={p.avatar} manual={p.manual} onStood={() => setPool(null)} />}
      {!shell && !inside && !pool && <PlazaHud onRocket={() => setJump(true)} pouch={card.pouch} map={() => ({ radius: 70, me: { x: api.current ? (window as unknown as { __neptune?: { state(): { x: number; z: number } } }).__neptune?.state().x ?? 0 : 0, z: (window as unknown as { __neptune?: { state(): { x: number; z: number } } }).__neptune?.state().z ?? 0 }, places: ALL_SITES.map((st) => ({ x: st.cx, z: st.cz, colour: st.genre ? genreOf(st.genre)?.hex ?? '#c9b6ea' : '#f4a3bd', my: st.kind === 'my' })) })} onHome={() => { if (p.visit?.at) p.visit.home(); else api.current?.press('home'); }} />}
    </div>
  );
}
