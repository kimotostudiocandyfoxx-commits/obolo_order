'use client';
// My Neptune, v0 lab scene (NEPTUNE-DESIGN-V2): swim the sea-going Bati through the drifting sea-snow, dock at an oshi bubble (a fan of up to 8 game capsules of that genre opens: tap = taste card, tap the same capsule again = keep), or swim to My Bubble's door.
// One WebGL canvas + a thin DOM overlay. State is pure (lib/neptune/*) and advanced by tick(dt); ?manual=1 hands the clock to window.__neptune.step (deterministic QA). Procedural stand-ins: the look is decided by the concept rounds.
// The sea floor is a small SPHERE-style planet: the shared globe bend (components/meadow/look.ts BEND) is set here, focus = the camera target, and restored on unmount.
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { ProfileAnimalId } from '@/lib/profile/defaultProfile';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { LookId } from '@/lib/profile/looksOverlay';
import { ALL_SITES, GLOBE, NEPTUNE_GENRES, MOVE, MY_SITE, RIDER_H, START, genreOf, hasDoor, siteById } from '@/lib/neptune/config';
import { groundHeight } from '@/lib/neptune/terrain';
import { bendDrop } from '@/lib/neptune/terrain';
import { createSwim, goalOf, leave, setTarget, stepSwim } from '@/lib/neptune/ride';
import { coverCell, placeAround } from '@/lib/neptune/around';
import type { NeptuneGame, NeptuneSource } from '@/lib/neptune/types';
import { neptuneTierSettings } from '@/lib/neptune/tier';
import { reportGlOk } from '@/lib/gl/report';
import { BEND } from '@/components/meadow/look';
import { createWorld } from './world';
import { loadWhaleBati } from './whale';
import { ShellConsole } from './ShellConsole';
import NeptuneInterior from './NeptuneInterior';

export type NeptunePlayProps = {
  source: NeptuneSource; avatar: { animal: ProfileAnimalId; colour: MemberColorId; look?: LookId | null }; manual?: boolean; stage?: number;
  /** QA start: swim (outside), dock (parked at the first oshi bubble), door (parked at My Bubble's door) */ start?: 'swim' | 'dock' | 'door'; reducedMotion?: boolean; noRider?: boolean;
  /** the Bati reached My Bubble's door: the host shows the inside */ onHouse?: () => void; onExit?: () => void;
  anchorRef?: MutableRefObject<(() => { x: number; y: number; h: number } | null) | null>;
};
type Ui = { mode: string; site: string | null; door: boolean; ready: boolean; reduced: boolean };
export type NeptuneApi = {
  step(sec: number, hz?: number): void; state(): Record<string, unknown>; stats(): Record<string, unknown>; go(x: number, z: number): void; tp(x: number, z: number, heading?: number): void; enter(id?: string): void; leave(): void; stage(n: number): void; setReduced(b: boolean): void; door(): boolean;
  tapGame(i: number): string; openShell(): boolean; flush(): Promise<void>;
};
const T = { house: 'バブルへ', swim: 'およぐ', calm: 'ゆったり', kept: 'ブルーナに入れた', keepHint: 'もういちど タップで ブルーナへ', empty: 'まだゲームがないよ', play: 'あそぶ', shellKept: 'ブルーナに入れた', inside: 'なかは まだ つくってないよ' };

export function NeptunePlay(p: NeptunePlayProps) {
  const host = useRef<HTMLDivElement>(null);
  const [ui, setUi] = useState<Ui>({ mode: 'swim', site: null, door: (p.stage ?? 8) >= 2, ready: false, reduced: !!p.reducedMotion });
  const [fan, setFan] = useState<{ site: string; games: NeptuneGame[] } | null>(null);
  const [card, setCard] = useState<{ game: NeptuneGame; kept: boolean; until: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [inside, setInside] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('inside') === '1'); // the inside of My Bubble is open
  const [shell, setShell] = useState<NeptuneGame | null>(null); // the seashell console is open on this game
  const api = useRef<{ press: (k: string, a?: unknown) => void; tapGame: (i: number) => string } | null>(null);
  const fanRef = useRef<typeof fan>(null); fanRef.current = fan;
  const cardRef = useRef<typeof card>(null); cardRef.current = card;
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
      const kk = 1 - Math.exp(-dt * (G.reduced ? 40 : 4)); const nook = swim.mode === 'dock' ? siteById(swim.site) : null; const pull = (swim.mode === 'swim' ? 1.25 : 1.5) * zoomQ;
      const tx = nook ? nook.cx : swim.x, tz = nook ? nook.cz + 1.5 : swim.z; G.cx += (tx - G.cx) * kk; G.cz += (tz - G.cz) * kk;
      BEND.uFocus.value.set(G.cx, G.cz); // the globe rolls away from where the camera looks
      const bob = G.reduced ? 0 : Math.sin(G.time * 1.3) * MOVE.bob; const gy = groundHeight(swim.x, swim.z); const by = gy + MOVE.height + bob + bendDrop(BEND.uBend.value, swim.x, swim.z, G.cx, G.cz);
      bati.root.position.set(swim.x, by, swim.z); bati.root.rotation.set(0, swim.heading, 0); bati.lean(Math.max(-1, Math.min(1, -swim.yawRate / 0.9)) * 0.1); bati.update(dt);
      G.cy += (by - G.cy) * kk;
      world.setFloating(placeAround(around, G.time, tierS.capsules, G.reduced));
      if (swim.doorDone && !G.houseFired) { G.houseFired = true; p.onHouse?.(); setInside(true); }
      if (topQ) { camera.position.set(0, 120, 28); camera.lookAt(0, 0, 0); BEND.uFocus.value.set(0, 0); } else if (frontQ) { camera.position.set(G.cx, G.cy + 11 * pull, G.cz - 22 * pull); camera.lookAt(G.cx, G.cy + 2.5, G.cz + 10); } else { const orbT = nook ? (nook.cx >= 0 ? 1 : -1) * (nook.cz < 8 ? 1.15 : 0.7) : 0; G.orbit += (orbT - G.orbit) * kk; const so = Math.sin(G.orbit), co = Math.cos(G.orbit); camera.position.set(G.cx + so * 22 * pull, G.cy + 13 * pull, G.cz + co * 22 * pull); camera.lookAt(G.cx - so * 12, G.cy + (swim.mode === 'dock' ? 0.5 : 3.5), G.cz - co * 12); } world.fog.near = topQ ? 900 : 40; if (topQ) world.fog.far = 2400; world.update(G.time, camera, G.reduced, topQ ? { x: 0, z: 0 } : { x: G.cx, z: G.cz });
      const want = swim.mode === 'dock' ? swim.site : null;
      if (want !== G.fanFor) { G.fanFor = want; if (!want) { setFan(null); setCard(null); } else { const genre = siteById(want)?.genre; if (genre) void p.source.shelf(genre, 8).then((games) => { if (!disposed && G.fanFor === want) setFan({ site: want, games }); }).catch(() => { if (!disposed) setFan({ site: want, games: [] }); }); } }
      const c = cardRef.current; if (c && G.time > c.until) setCard(null);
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
    const steer = (x: number, y: number) => { if (swim.mode !== 'swim') return; const gp = groundAt(x, y); if (gp) setTarget(swim, gp.x, gp.z); };
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('[data-ui]')) return; down = true; steer(e.clientX, e.clientY); };
    const onMove = (e: PointerEvent) => { if (down) steer(e.clientX, e.clientY); };
    const onUp = () => { down = false; };
    const noScroll = (e: TouchEvent) => e.preventDefault(); el.addEventListener('touchmove', noScroll, { passive: false }); el.style.overscrollBehavior = 'none';
    el.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    const tapGame = (i: number): string => {
      const f = fanRef.current; const c = cardRef.current; if (!f) return 'none';
      const g = f.games[i]; if (!g) return 'none';
      if (c && c.game.id === g.id) { if (c.kept) return 'kept'; setCard({ ...c, kept: true, until: G.time + 2.5 }); void p.source.keep(g.id); toastNow(T.kept); return 'kept'; }
      setCard({ game: g, kept: false, until: G.time + 6 }); return 'taste';
    };
    api.current = { press: (k, a) => { if (k === 'leave') { leave(swim); G.houseFired = false; } else if (k === 'door') setTarget(swim, MY_SITE.cx, MY_SITE.cz); else if (k === 'reduced') G.reduced = !!a; tick(0); }, tapGame };
    if (p.anchorRef) p.anchorRef.current = () => { const r = rect(); const q = new THREE.Vector3(swim.x, by0(), swim.z).project(camera); const h = new THREE.Vector3(swim.x, by0() + RIDER_H * 1.4, swim.z).project(camera); return { x: r.left + (q.x * 0.5 + 0.5) * r.width, y: r.top + (-q.y * 0.5 + 0.5) * r.height, h: Math.abs(((q.y - h.y) * 0.5) * r.height) }; };
    function by0() { return bati.root.position.y; }
    const w = window as unknown as { __neptune?: NeptuneApi; __neptuneScene?: THREE.Scene };
    if (p.manual) w.__neptuneScene = world.scene;
    const api2: NeptuneApi = {
      step(sec, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n; i++) tick(1 / hz); draw(); },
      state: () => ({ mode: swim.mode, site: swim.site, x: swim.x, z: swim.z, heading: swim.heading, speed: swim.speed, fan: fanRef.current?.games.length ?? 0, card: cardRef.current?.game.id ?? null, kept: cardRef.current?.kept ?? false, stage: world.stage, riderReady: p.noRider || !!bati.rider, bati: bati.kind(), glasses: bati.hasGlasses(), bend: BEND.uBend.value }),
      stats: () => ({ capsules: Math.min(tierS.capsules, 99), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, maxCalls: stats.maxCalls, maxTris: stats.maxTris, world: world.tris(), bati: bati.tris(), tier: world.tier }),
      go: (x, z) => setTarget(swim, x, z), tp: (x, z, h) => { swim.x = x; swim.z = z; if (h !== undefined) swim.heading = h; G.cx = x; G.cz = z; },
      enter: (id) => { const s = id ? siteById(id) : MY_SITE; if (!s || !goalOf(s, G.stage)) return; swim.mode = 'swim'; swim.x = s.cx; swim.z = s.cz + s.R + 6; swim.heading = Math.PI; swim.target = null; swim.cool = 0; G.cx = swim.x; G.cz = swim.z; setTarget(swim, s.cx, s.cz); },
      leave: () => leave(swim), stage: (n) => { G.stage = Math.max(0, Math.min(8, Math.round(n))); world.setStage(G.stage); }, setReduced: (b) => { G.reduced = b; }, door: () => { if (!hasDoor(G.stage)) return false; setTarget(swim, MY_SITE.cx, MY_SITE.cz); return true; },
      tapGame, openShell: () => { const c = cardRef.current; if (!c) return false; setShell(c.game); return true; }, flush: () => new Promise((r) => setTimeout(r, 30)),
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
      {!shell && <div style={{ position: 'absolute', right: 12, top: 'max(12px, env(safe-area-inset-top))' }}><button data-ui data-testid="calm" style={{ ...btn, padding: '6px 14px', fontSize: 14, opacity: ui.reduced ? 1 : 0.7 }} onClick={() => P('reduced', !ui.reduced)} aria-pressed={ui.reduced}>{T.calm}</button></div>}
      {!shell && word && ui.mode !== 'swim' && <div style={{ position: 'absolute', left: 0, right: 0, top: 'max(58px, calc(env(safe-area-inset-top) + 46px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(244,252,253,0.9)', color: '#3f6f86', borderRadius: 999, padding: '4px 16px', fontWeight: 700 }}>{word}</div></div>}
      {!shell && ui.mode === 'dock' && fan && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(92px, calc(env(safe-area-inset-bottom) + 80px))', display: 'flex', justifyContent: 'center', gap: 6, padding: '0 10px', pointerEvents: 'none' }}>
          {fan.games.length === 0 ? <div style={{ ...btn, pointerEvents: 'none' }}>{T.empty}</div> : fan.games.map((g, i) => { const cell = coverCell(g); return <button key={g.id} data-ui data-testid={`game-${i}`} onClick={() => api.current?.tapGame(i)} aria-label={g.title} style={{ pointerEvents: 'auto', width: 42, height: 42, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.95)', backgroundImage: 'url(/neptune/posts.webp)', backgroundSize: '400% 200%', backgroundPosition: `${(cell % 4) * 33.333}% ${Math.floor(cell / 4) * 100}%`, boxShadow: '0 4px 10px rgba(50,110,140,0.3)', transform: `translateY(${Math.abs(i - 3.5) * 5}px)` }} />; })}
          </div>
      )}
      {!shell && card && <div data-testid="card" style={{ position: 'absolute', left: 16, right: 16, bottom: 'max(190px, calc(env(safe-area-inset-bottom) + 178px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(244,252,253,0.96)', color: '#35617a', borderRadius: 18, padding: '10px 18px', minWidth: 200, boxShadow: '0 8px 22px rgba(50,110,140,0.22)' }}><div style={{ width: 48, height: 48, borderRadius: 12, background: `linear-gradient(135deg, #ffffff, ${genreOf(card.game.genre)?.hex ?? '#cdeee4'})`, float: 'left', marginRight: 12 }} /><div style={{ fontWeight: 800 }}>{card.game.title}</div><div style={{ fontSize: 13, opacity: 0.8 }}>{card.game.author.displayName}・{genreOf(card.game.genre)?.word}</div><div style={{ fontSize: 12, opacity: 0.7, clear: 'both', paddingTop: 4 }}>{card.kept ? T.kept : T.keepHint}</div><button data-ui data-testid="play" onClick={() => setShell(card.game)} style={{ ...btn, pointerEvents: 'auto', marginTop: 6, padding: '6px 18px', fontSize: 14 }}>{T.play}</button></div></div>}
      {toast && <div style={{ position: 'absolute', left: 0, right: 0, top: '38%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(244,252,253,0.96)', color: '#3f6f86', borderRadius: 999, padding: '8px 20px', fontWeight: 700 }}>{toast}</div></div>}
      {inside && !shell && <NeptuneInterior avatar={p.avatar} source={p.source} manual={p.manual} onExit={() => { setInside(false); api.current?.press('leave'); }} />}
      {shell && <ShellConsole avatar={p.avatar} game={shell} manual={p.manual} reduced={ui.reduced} onClose={() => setShell(null)} onKeep={(id) => { void p.source.keep(id); setToast(T.shellKept); window.setTimeout(() => setToast(null), 2000); }} />}
      {!shell && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(24px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 10, pointerEvents: 'none' }}>
        {ui.mode === 'swim' && ui.door && <button data-ui data-testid="house" style={btn} onClick={() => P('door')}>{T.house}</button>}
        {(ui.mode === 'dock' || ui.mode === 'door') && <button data-ui data-testid="swim" style={btn} onClick={() => P('leave')}>{T.swim}</button>}
      </div>}
    </div>
  );
}
