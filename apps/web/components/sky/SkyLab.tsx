'use client';

import { lightMode } from '@/lib/perf/lightMode';
import { PaintIcon, PaperCompass, PaperPlate, accentOf, tokenSize, uiVariant } from './paperUi';
import { islandLabel } from '@/lib/planet/plazas';
import { skyHomeName } from '@/lib/planet/plazas';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MeadowLab } from '@/components/meadow/MeadowLab';
import { playSe } from '@/lib/brushui/sound';
import { BrushWipe } from './BrushWipe';
import { SkyWipe, rendererOf, sceneReady } from './SkyWipe';
import { startBreeze, startSurf, startWind } from './skySound';
import { onSongPlaying } from '@/lib/planet/songPlayer';
import { currentPlanet } from '@/lib/planet/current';
import { ISLAND_BY_ID, bearingDeg, compassWord } from '@/lib/sky/islands';
import { identityOf } from '@/lib/sky/field';
import { flowNext, startFlow, validPlace, type Flow, type FlowEvent } from '@/lib/sky/flow';
import { fieldFor, flyTo, startDescend, startSky, type SkyInput, type SkyState } from '@/lib/sky/sky';
import { buildIslandScene, type IslandScene } from '@/lib/sky/island';
import { addDiscovered, firstTime, loadDiscovered, loadRing, loadVisited, markVisited, saveRing, userSeed, type Discovered } from '@/lib/sky/store';
import type { RingTree } from '@/lib/sky/ring';
import dynamic from 'next/dynamic';
import { skyCruise, skyLook } from './skyCam';
import type { SkyView } from './SkyCanvas';
// loaded when first needed (audit #10: the home meadow no longer pays for the sky renderer, the island scene and the map)
const SkyCanvas = dynamic(() => import('./SkyCanvas').then((m) => m.SkyCanvas), { ssr: false });
const IslandLab = dynamic(() => import('./IslandLab').then((m) => m.IslandLab), { ssr: false });
import { LiftClouds } from './LiftClouds';
const SkyMap = dynamic(() => import('./SkyMap').then((m) => m.SkyMap), { ssr: false });
import { Compass, FONT, Icon, INK, PAPER, Phrased, round, stop, token, useHoldSteer, useHudScale, BOTTOM, TOP } from './ui';

/**
 * /lab/trip-jupiter?world=meadow with the sky exploration (phase 1; design/spec/sky-explore.md; `?sky=off` turns it off and leaves the
 * meadow as it was). One 3D scene at a time: the home meadow, the sky, or one island. The flow (lib/sky/flow.ts):
 * home --(gate / last stepping cloud)--> lift-off clouds --> sky --(降りる)--> descent + ink wipe --> island --(gate / そら token)--> lift
 * --> sky ... ; the home token: island -> lift -> home, sky -> autopilot home -> descent -> home.
 * Lab: `?start=sky`, `?start=ramen|kpop|game|cat`, `?debug=1`.
 */
type Scene = { kind: 'home'; n: number; arrive?: boolean } | { kind: 'sky'; st: SkyState; intro: boolean } | { kind: 'island'; sc: IslandScene; at: string };

const PLACE_KEY = 'sky-place-v1';
/** the shown scene's layer, and a scene built out of sight (under the shown one, invisible, untouchable) */
const LAYER_ON: React.CSSProperties = { position: 'absolute', inset: 0 };
const LAYER_OFF: React.CSSProperties = { position: 'absolute', inset: 0, visibility: 'hidden', pointerEvents: 'none' };

export function SkyLab() {
  const q = useMemo(() => new URLSearchParams(window.location.search), []);
  const member = q.get('member') ?? 'p2';
  const debug = q.get('debug') === '1';
  // after a reload: back where you were (sky / island + position, per tab), checked; anything odd starts at home
  const saved = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem(PLACE_KEY) ?? 'null');
    } catch {
      return null;
    }
  }, []);
  const place = useMemo(() => validPlace(saved), [saved]);
  const [flow, setFlow] = useState<Flow>(() => startFlow(window.location.search, saved));
  const flowRef = useRef(flow);
  flowRef.current = flow;
  const [ring, setRingS] = useState<RingTree[]>(() => loadRing());
  const setRing = useCallback((r: RingTree[]) => (saveRing(r), setRingS(r)), []);
  const [visited, setVisited] = useState(() => loadVisited());
  // the endless field: the user's seed, the parity cruise speed; where the player left the home rim (the sky starts above that point)
  const seed = useMemo(() => Number(q.get('seed')) || userSeed(), [q]);
  const speed = useMemo(() => skyCruise(), []);
  const exitDir = useRef<number | undefined>(undefined);
  const sky0 = (at: string) => startSky(at, skyLook(), { seed, speed, dir: at === 'home' ? exitDir.current : undefined });
  const [discovered, setDiscovered] = useState<Discovered[]>(() => loadDiscovered());
  /** an island scene for an instance id (or a bare identity from ?start=): visited is kept per instance */
  const enterIsland = (id: string): Scene => {
    markVisited(id);
    setVisited(loadVisited());
    return { kind: 'island', sc: buildIslandScene(identityOf(id) ?? ISLAND_BY_ID.get('ramen')!), at: id };
  };
  const [scene, setScene] = useState<Scene>(() => {
    const f = startFlow(window.location.search, saved);
    const resumed = !new URLSearchParams(window.location.search).get('start') && place;
    if (f.mode === 'sky') {
      const st = startSky(f.at, skyLook(), { seed, speed });
      if (resumed) (st.x = place.x), (st.z = place.z);
      return { kind: 'sky', st, intro: false };
    }
    if (f.mode === 'island') {
      markVisited(f.id);
      const sc = buildIslandScene(identityOf(f.id) ?? ISLAND_BY_ID.get('ramen')!);
      if (resumed) (sc.st.x = place.x), (sc.st.z = place.z);
      return { kind: 'island', sc, at: f.id };
    }
    return { kind: 'home', n: 0 };
  });
  // remember the place every second while away from home (sessionStorage: this tab only)
  useEffect(() => {
    const id = window.setInterval(() => {
      try {
        if (scene.kind === 'sky') sessionStorage.setItem(PLACE_KEY, JSON.stringify({ mode: 'sky', at: 'home', x: scene.st.x, z: scene.st.z, savedAt: Date.now() }));
        else if (scene.kind === 'island') sessionStorage.setItem(PLACE_KEY, JSON.stringify({ mode: 'island', at: scene.at, x: scene.sc.st.x, z: scene.sc.st.z, savedAt: Date.now() }));
        else sessionStorage.removeItem(PLACE_KEY);
      } catch {
        /* storage off: no resume */
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [scene]);
  const [liftRun, setLiftRun] = useState(0);
  // the gold brush wipe for every scene change (?lift=clouds keeps the painted lift-off clouds, ?wipe=cream the first cream wipe);
  // it holds until the next scene has drawn (waitFor: that scene's kind and the renderer that was there before)
  const liftClouds = q.get('lift') === 'clouds', creamWipe = q.get('wipe') === 'cream';
  // seamless (owner 12/19: no full-screen ink between the plaza and the sky): the lift-off and the landing pass through painted cloud banks
  // (LiftClouds: down the screen as you rise, up it as you come down) while the next scene is built behind them; the landing scene opens
  // with the arrival camera swooping down. ?flyfx=wipe keeps the brush wipes.
  // (light mode, lib/perf/lightMode: the classic painted cover, nothing built ahead)
  const seamless = q.get('flyfx') !== 'wipe' && !creamWipe && !lightMode();
  // the next scene, built out of sight while you approach the way out / come down (seamless: no wait under the clouds). One at most; its
  // WebGL context lives alongside the shown one only for the trip (it draws a few frames to compile, then holds), and it is dropped if
  // unused (you turned back from the gate).
  const [pre, setPre] = useState<Scene | null>(null);
  const preRef = useRef<Scene | null>(null);
  preRef.current = pre;
  const sceneKeys = useRef(new WeakMap<Scene, string>());
  const keyN = useRef(0);
  const keyOf = (s0: Scene) => {
    let k = sceneKeys.current.get(s0);
    if (!k) sceneKeys.current.set(s0, (k = `scene-${++keyN.current}`));
    return k;
  };
  const prepare = (kind: 'sky' | 'home' | 'island', at = 'home') => {
    if (!seamless || lightMode()) return;
    const p0 = preRef.current;
    if (p0 && p0.kind === kind && (kind !== 'island' || (p0.kind === 'island' && p0.at === at))) return;
    const rk = kind === 'sky' ? 'sky' : 'meadow';
    waitFor.current = { kind: rk, since: rendererOf(rk) };
    const s0: Scene = kind === 'sky' ? { kind: 'sky', st: sky0(at), intro: true } : kind === 'home' ? { kind: 'home', n: Date.now(), arrive: true } : { kind: 'island', sc: buildIslandScene(identityOf(at) ?? ISLAND_BY_ID.get('ramen')!), at };
    preRef.current = s0;
    setPre(s0);
  };
  const promote = (s0: Scene) => {
    preRef.current = null;
    setPre(null);
    setScene(s0);
  };
  const waitFor = useRef<{ kind: 'sky' | 'meadow'; since: unknown } | null>(null);
  const nextReady = useCallback(() => !waitFor.current || sceneReady(waitFor.current.kind, waitFor.current.since), []);
  const hs = useHudScale();
  const [wipeRun, setWipeRun] = useState(0);
  const [toast, setToast] = useState('');
  const flash = useCallback((s: string) => {
    setToast(s);
    window.setTimeout(() => setToast((t) => (t === s ? '' : t)), 2000);
  }, []);
  const go = useCallback((e: FlowEvent) => {
    const f0 = flowRef.current, f = flowNext(f0, e);
    if (f === f0) return;
    flowRef.current = f;
    setFlow(f);
    if (f.mode === 'lift') (setLiftRun((n) => n + 1), playSe('transition'), prepareRef.current(f.to === 'home' ? 'home' : 'sky', f.from));
    // the browser's back button: one history entry while away from home, popping it lifts you home
    if (f.mode === 'home' && away.current) (away.current = false), history.state?.sky && history.back();
    if ((f.mode === 'sky' || f.mode === 'island') && !away.current) (away.current = true), history.pushState({ sky: 1 }, '');
  }, []);
  const away = useRef(false);
  const prepareRef = useRef<(kind: 'sky' | 'home' | 'island', at?: string) => void>(() => undefined);
  // warm the sky and island code a few seconds after the page settles (idle), so the first lift-off does not wait for the download
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    if (lightMode()) return;
    const t = window.setTimeout(() => (w.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 0)))(() => void Promise.all([import('./SkyCanvas'), import('./IslandLab')]).catch(() => undefined)), 6000);
    return () => window.clearTimeout(t);
  }, []);
  // starting away from home (?start=sky|<island>, or the reload resume): the same one history entry, so Back lifts you home instead of
  // leaving the lab (audit #14); after a reload the entry is already there (its state survives)
  useEffect(() => {
    if (flowRef.current.mode === 'home' || away.current) return;
    away.current = true;
    if (!history.state?.sky) history.pushState({ sky: 1 }, '');
  }, []);
  useEffect(() => {
    const pop = () => {
      if (!away.current) return;
      away.current = false;
      go({ t: 'back' });
    };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, [go]);
  // the lift: the scene below is swapped while the clouds cover the screen
  const onLiftCovered = () => {
    const f = flowRef.current;
    if (f.mode !== 'lift') return;
    // seamless: the next scene was built under the clouds (preload); it is shown as it is (the sky placed at the real exit point)
    const pr = preRef.current;
    if (pr && (f.to === 'home' ? pr.kind === 'home' : pr.kind === 'sky')) {
      if (pr.kind === 'sky') Object.assign(pr.st, sky0(f.from));
      promote(pr);
      return;
    }
    const kind = f.to === 'home' ? 'meadow' : 'sky';
    waitFor.current = { kind, since: rendererOf(kind) };
    if (f.to === 'home') setScene({ kind: 'home', n: Date.now() });
    else setScene({ kind: 'sky', st: sky0(f.from), intro: true });
  };
  // the descent: the sky canvas flies down, then an ink wipe swaps in the island (or home)
  // (an autopilot landing - the home token flies home and lands by itself - starts its descent inside the sky step, not through land():
  // the flow joins it here, or the wipe ran and the sky stayed: found by the 12/19 end-to-end trip check)
  const onLanded = (to: string) => {
    if (flowRef.current.mode !== 'descend') go({ t: 'land', to });
    setWipeRun((n) => n + 1);
    playSe('appear');
  };
  const onWipeCovered = () => {
    const f = flowRef.current;
    if (f.mode !== 'descend') return;
    const pr = preRef.current;
    if (pr && (f.to === 'home' ? pr.kind === 'home' : pr.kind === 'island' && pr.at === f.to)) {
      if (pr.kind === 'island') (markVisited(pr.at), setVisited(loadVisited()));
      promote(pr);
      go({ t: 'descendDone' });
      return;
    }
    waitFor.current = { kind: 'meadow', since: rendererOf('meadow') };
    setScene(f.to === 'home' ? { kind: 'home', n: Date.now(), arrive: true } : enterIsland(f.to));
    go({ t: 'descendDone' });
  };

  // ---- the sky HUD ----
  const skyInp = useRef<SkyInput>({ hold: false, dx: 0, dz: 0, amt: 0 });
  const skyView = useRef<SkyView | null>(null);
  const [skyHud, setSkyHud] = useState<{ over: string | null; auto: string | null; edge: boolean; pins: { id: string; x: number; y: number; a: number; on: boolean }[]; nearest: { word: string; dir: string } | null; homeDir: string; stats: string; descending: boolean }>({ over: null, auto: null, edge: false, pins: [], nearest: null, homeDir: '', stats: '', descending: false });
  const [map, setMap] = useState(false);
  const skySt = scene.kind === 'sky' ? scene.st : null;
  prepareRef.current = prepare;
  // coming down (the land button, or the home token's autopilot landing): build the place below while the sky dives
  const descTo = skySt?.descend?.to ?? null;
  useEffect(() => {
    if (skyHud.descending && skySt?.descend) prepare(skySt.descend.to === 'home' ? 'home' : 'island', skySt.descend.to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skyHud.descending, descTo]);
  // a scene built for a way out you did not take (you turned back from the gate): dropped after a while
  useEffect(() => {
    if (!pre) return;
    const id = window.setTimeout(() => {
      const m = flowRef.current.mode;
      if (preRef.current === pre && m !== 'lift' && m !== 'descend') (preRef.current = null), setPre(null);
    }, 12000);
    return () => window.clearTimeout(id);
  }, [pre]);
  const discoveredIds = useRef(new Set(loadDiscovered().map((d) => d.id)));
  // the wind at altitude while the sky is open; one-time hint the first time
  const [hint, setHint] = useState('');
  // the plaza's own ambience (owner 12/19): Mercury's sea plaza a soft surf, Jupiter's meadow a very quiet breeze; both step down under
  // a playing song (lib/planet/songPlayer) and go silent while the page is hidden
  const onHome = scene.kind === 'home';
  useEffect(() => {
    if (!onHome) return;
    const w = currentPlanet().world.style === 'reef' ? startSurf() : startBreeze();
    let song = false, edgeK = 0;
    // the forgiving edge's grace (lib/meadow/edgeGrace.ts): the air rises as you lean out past the rim
    const apply = () => w.level(document.hidden ? 0 : (song ? 0.3 : 1) * (1 + 2.5 * edgeK));
    const onEdge = (e: Event) => ((edgeK = (e as CustomEvent<{ k: number }>).detail?.k ?? 0), apply());
    const unsub = onSongPlaying((on) => ((song = on), apply()));
    document.addEventListener('visibilitychange', apply);
    window.addEventListener('meadow:edge', onEdge);
    return () => (w.stop(), unsub(), document.removeEventListener('visibilitychange', apply), window.removeEventListener('meadow:edge', onEdge));
  }, [onHome]);
  useEffect(() => {
    if (!skySt) return;
    // the sea trip (Mercury) hears the surf, the sky (Jupiter) the wind at altitude
    const w = currentPlanet().world.sky?.style === 'sea' ? startSurf() : startWind();
    const vis = () => w.level(document.hidden ? 0 : 1);
    document.addEventListener('visibilitychange', vis);
    const t0 = window.setTimeout(() => firstTime('sky') && setHint('島をタップで、そこへ飛ぶよ'), 2600);
    const t1 = window.setTimeout(() => setHint(''), 9000);
    return () => (w.stop(), document.removeEventListener('visibilitychange', vis), window.clearTimeout(t0), window.clearTimeout(t1));
  }, [skySt]);
  const hudKey = useRef('');
  useEffect(() => {
    if (!skySt) return;
    const id = window.setInterval(() => {
      const v = skyView.current;
      if (!v) return;
      const W = window.innerWidth, H = window.innerHeight, m = 58;
      // edge pointers: the nearest few islands off the screen (and home, always) show a chip at the screen edge, pointing to them
      const near = fieldFor(seed).near(skySt.x, skySt.z, 1400);
      // islands you fly near are 'discovered' (the sky map shows them)
      const seen = near.filter((i) => i.d < 700).map((i) => ({ id: i.id, identity: i.identity, x: Math.round(i.x), z: Math.round(i.z) }));
      if (seen.some((d) => !discoveredIds.current.has(d.id))) {
        const all = addDiscovered(seen);
        discoveredIds.current = new Set(all.map((d) => d.id));
        setDiscovered(all);
      }
      const targets = [{ id: 'home', x: 0, z: 0 }, ...near.map((i) => ({ id: i.id, x: i.x, z: i.z }))];
      // chips stay between the HUD (top) and the land chip (bottom), scaled with the HUD
      const top = 72 + 56 * hs, bot = H - 140 * hs, cx = W / 2, cy = (top + bot) / 2;
      const pins = targets.map((tg) => {
        const p = v.project(tg.x, 40, tg.z);
        const on = p.front && p.x > 20 && p.x < W - 20 && p.y > 90 && p.y < H - 40;
        let x = p.x, y = p.y;
        if (!p.front) (x = W - x), (y = H - y + H);
        const dx = x - cx, dy = y - cy;
        const k = Math.min((W / 2 - m * hs) / Math.max(1e-3, Math.abs(dx)), ((bot - top) / 2) / Math.max(1e-3, Math.abs(dy)));
        return { id: tg.id, on, x: on ? p.x : cx + dx * Math.min(1, k), y: on ? p.y : cy + dy * Math.min(1, k), a: Math.atan2(dy, dx) };
      });
      // client: chips overlapped (「ホーム」 over 「ねこ」) and were too many: home + the 2 nearest islands off the screen, placed in
      // that order; a chip that would touch one already placed slides along its edge, or is left out
      const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
      const shown: typeof pins = [];
      let nIsl = 0;
      for (const p of pins) {
        if (p.on || (p.id !== 'home' && nIsl >= 2)) continue;
        const label = p.id === 'home' ? homeName : identityOf(p.id)?.word ?? '';
        const w = ((label.length + (visited.has(p.id) ? 1 : 0)) * 11 + 30) * hs, h = 30 * hs;
        const sideways = Math.abs(p.x - cx) >= W / 2 - m * hs - 1;
        let ok: (typeof pins)[number] | null = null;
        for (const o of [0, 1, -1, 2, -2]) {
          const q = sideways ? { ...p, y: Math.min(bot, Math.max(top, p.y + o * (h + 6))) } : { ...p, x: Math.min(W - w / 2 - 6, Math.max(w / 2 + 6, p.x + o * (w * 0.6 + 6))) };
          const b = { x0: q.x - w / 2 - 4, y0: q.y - h / 2 - 4, x1: q.x + w / 2 + 4, y1: q.y + h / 2 + 4 };
          if (!placed.some((c) => b.x0 < c.x1 && b.x1 > c.x0 && b.y0 < c.y1 && b.y1 > c.y0)) {
            placed.push(b);
            ok = q;
            break;
          }
        }
        if (!ok) continue;
        shown.push(ok);
        if (p.id !== 'home') nIsl++;
      }
      // the direction banner only while no island is on the screen (client: 「北東にKポップの島」 with one right below)
      const islandOn = pins.some((p) => p.on && p.id !== 'home');
      const nearest = near[0] && !islandOn ? { word: identityOf(near[0].id)?.word ?? '', dir: compassWord(bearingDeg(skySt.x, skySt.z, near[0].x, near[0].z)) } : null;
      const s = debug ? v.stats() : null;
      // re-render only when something shown changed (audit #3: a new object 10 times a second re-rendered the HUD while hovering still)
      const next = { over: skySt.over, auto: skySt.auto?.to ?? null, edge: skySt.edge, pins: shown.map((p) => ({ ...p, x: Math.round(p.x), y: Math.round(p.y), a: Math.round(p.a * 20) / 20 })), nearest, homeDir: compassWord(bearingDeg(skySt.x, skySt.z, 0, 0)), stats: s ? `${s.calls} calls / ${(s.tris / 1000).toFixed(1)}k tris / fps ${Math.round(s.fps)} / dpr ${s.dpr}` : '', descending: !!skySt.descend };
      const key = JSON.stringify(next);
      if (key !== hudKey.current) (hudKey.current = key), setSkyHud(next);
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skySt, hs]);
  const land = (to: string) => {
    if (!skySt || !startDescend(skySt, to)) return;
    prepare(to === 'home' ? 'home' : 'island', to);
    go({ t: 'land', to });
  };
  const skyTouch = useHoldSteer(skyInp, () => skyView.current?.anchor() ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.7 }, (x, y) => {
    const id = skyView.current?.pick(x, y);
    if (id && skySt) {
      if (skySt.over === id) land(id);
      else if (flyTo(skySt, id)) flash(`${word(id)}へ飛ぶよ`);
    }
  });
  const homeName = skyHomeName(currentPlanet().id);
  const word = (id: string) => (id === 'home' ? homeName : islandLabel(identityOf(id)?.word ?? '', currentPlanet().id));
  const pushedIslands = useMemo(() => new Set(ring.filter((t) => t.subId && ISLAND_BY_ID.has(t.categoryId)).map((t) => t.categoryId)), [ring]);

  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#b8c6f2', touchAction: 'none', userSelect: 'none', fontFamily: FONT }} data-flow={flow.mode} data-scene={scene.kind}>
      {/* the shown scene and (seamless trips) the next one built out of sight: the same keyed layer, so it is shown as it was built */}
      {[pre, scene].map((s0) => s0 && (
        <div key={keyOf(s0)} style={s0 === scene ? LAYER_ON : LAYER_OFF} aria-hidden={s0 === scene ? undefined : true}>
      {s0.kind === 'home' && <MeadowLab key={s0.n} hold={s0 !== scene} arrive={!!s0.arrive && seamless} onPrepare={() => prepare('sky', 'home')} onLeave={(dir) => ((exitDir.current = dir), go({ t: 'leaveHome' }))} />}
      {s0.kind === 'island' && <IslandLab key={s0.at} hold={s0 !== scene} sc={s0.sc} ring={ring} setRing={setRing} onLeave={() => go({ t: 'leaveIsland' })} onHome={() => go({ t: 'home' })} flash={flash} member={member} />}
      {s0.kind === 'sky' && (
        <div style={{ position: 'absolute', inset: 0 }} {...(s0 === scene ? skyTouch : {})}>
          <SkyCanvas st={s0.st} hold={s0 !== scene} inp={skyInp} member={member} intro={s0.intro} ring={ring} onView={(v) => (skyView.current = v)} onLanded={onLanded} />
          {s0 === scene && (<>
          {/* top-left: the compass and where the nearest island is */}
          <div style={{ position: 'absolute', top: TOP, left: 12, display: 'flex', alignItems: 'center', gap: 8, pointerEvents: 'none', transform: `scale(${hs})`, transformOrigin: '0 0' }}>
            {uiVariant() === 'old' ? <Compass /> : <PaperCompass accent={accentOf(member)} />}
            {!skyHud.over && skyHud.nearest && (uiVariant() === 'old' ? <div style={{ ...token, fontSize: 12 }} data-banner>{skyHud.nearest.dir}に{skyHud.nearest.word}</div> : <PaperPlate size="s" data-banner>{skyHud.nearest.dir}に{skyHud.nearest.word}</PaperPlate>)}
          </div>
          <div style={{ position: 'absolute', right: 14, top: TOP, display: 'flex', flexDirection: 'column', gap: 10, transform: `scale(${hs})`, transformOrigin: '100% 0' }}>
            <button aria-label="おうち" data-token="home" onPointerDown={stop} onClick={() => skySt && (skySt.over === 'home' ? land('home') : (flyTo(skySt, 'home', true), flash(`${homeName}へ帰るよ`)))} style={{ ...round, width: tokenSize(46), height: tokenSize(46) }}><Icon k="home" /></button>
            <button aria-label="ちず" data-token="map" onPointerDown={stop} onClick={() => setMap(true)} style={{ ...round, width: tokenSize(46), height: tokenSize(46) }}><Icon k="map" /></button>
          </div>
          {/* edge pointers to the islands off the screen */}
          {skyHud.pins.filter((p) => !p.on && !skyHud.over).map((p) => (
            <div key={p.id} onPointerDown={(e) => { e.stopPropagation(); if (skySt && flyTo(skySt, p.id)) flash(`${word(p.id)}へ飛ぶよ`); }} style={{ position: 'absolute', left: p.x, top: p.y, transform: `translate(-50%,-50%) scale(${hs})`, display: 'flex', alignItems: 'center', gap: 2, padding: 8, cursor: 'pointer' }} data-pin={p.id}>
              {uiVariant() === 'old' ? (
                <div style={{ ...token, fontSize: 11, padding: '4px 8px', opacity: visited.has(p.id) || p.id === 'home' ? 0.95 : 0.8, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 3 }}>{p.id === 'home' ? (<><Icon k="home" size={13} />ホーム</>) : identityOf(p.id)?.word}{visited.has(p.id) && <svg width="10" height="9" viewBox="0 0 12 10" aria-label="行った"><path d="M1 5l3.5 3.5L11 1.5" fill="none" stroke="#4f9a4a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}</div>
              ) : (
                <div style={{ opacity: visited.has(p.id) || p.id === 'home' ? 1 : 0.9 }}><PaperPlate size="s" hit icon={p.id === 'home' ? <PaintIcon k="home" size={16} /> : undefined}>{p.id === 'home' ? homeName : identityOf(p.id)?.word}{visited.has(p.id) && <svg width="11" height="10" viewBox="0 0 12 10" aria-label="行った"><path d="M1 5l3.5 3.5L11 1.5" fill="none" stroke="#6f9a5a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}</PaperPlate></div>
              )}
              <svg width="16" height="16" viewBox="0 0 16 16" style={{ transform: `rotate(${p.a}rad)`, position: 'absolute', left: '50%', top: '50%', marginLeft: Math.cos(p.a) * 34 - 8, marginTop: Math.sin(p.a) * 20 - 8 }} aria-hidden><path d="M3 3l10 5-10 5 3-5z" fill={INK} /></svg>
            </div>
          ))}
          {/* 降りる: over an island (or home) */}
          {skyHud.over && !skyHud.descending && (
            uiVariant() === 'old' ? (
            <button data-land onPointerDown={stop} onClick={() => land(skyHud.over!)} style={{ ...token, position: 'absolute', left: '50%', bottom: `calc(${BOTTOM} + 18px)`, transform: `translateX(-50%) scale(${hs})`, transformOrigin: '50% 100%', fontSize: 17, padding: '14px 24px', background: '#7fb85a', color: '#fff', display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
              <span style={{ filter: 'brightness(10)' }}><Icon k="down" size={20} /></span>{word(skyHud.over)}に降りる
            </button>
            ) : (
            <button data-land onPointerDown={stop} onClick={() => land(skyHud.over!)} style={{ position: 'absolute', left: '50%', bottom: `calc(${BOTTOM} + 18px)`, transform: `translateX(-50%) scale(${hs})`, transformOrigin: '50% 100%', background: 'none', border: 0, padding: 0, cursor: 'pointer' }}>
              <PaperPlate size="l" hit accent={accentOf(member)} icon={<PaintIcon k={skyHud.over === 'home' ? 'treeHome' : 'cloudDown'} size={26} />}>{word(skyHud.over)}に降りる</PaperPlate>
            </button>
            )
          )}
          {hint && <div onPointerDown={(e) => (e.stopPropagation(), setHint(''))} data-hint style={{ ...token, position: 'absolute', top: `calc(${TOP} + ${66 * hs}px)`, left: '50%', transform: 'translateX(-50%)', fontSize: 13 * hs, padding: '9px 14px', maxWidth: 'calc(100% - 130px)', whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.5, borderRadius: 16, background: '#fffaf0' }}><Phrased text={hint} /></div>}
          {debug && <div style={{ ...token, position: 'absolute', left: 12, right: 70, bottom: 14, fontSize: 11, borderRadius: 10, pointerEvents: 'none' }} data-stats>{skyHud.stats}</div>}
          {map && skySt && <SkyMap me={{ x: skySt.x, z: skySt.z }} speed={speed} discovered={discovered} visited={visited} pushedIslands={pushedIslands} onClose={() => setMap(false)} onFly={(id) => (setMap(false), flyTo(skySt, id), flash(`${word(id)}へ飛ぶよ`))} />}
          </>)}
        </div>
      )}
        </div>
      ))}
      {liftClouds || seamless ? <LiftClouds run={liftRun} onCovered={onLiftCovered} ready={nextReady} onDone={() => go({ t: 'liftDone' })} label={flow.mode === 'lift' && flow.to === 'home' ? homeName : 'そらへ'} /> : <SkyWipe run={liftRun} onCovered={onLiftCovered} ready={nextReady} onDone={() => go({ t: 'liftDone' })} />}
      {seamless ? <LiftClouds run={wipeRun} dir="up" onCovered={onWipeCovered} ready={nextReady} onDone={() => undefined} label={flow.mode === 'descend' ? word(flow.to) : ''} /> : creamWipe ? <BrushWipe run={wipeRun} onCovered={onWipeCovered} /> : <SkyWipe run={wipeRun} onCovered={onWipeCovered} ready={nextReady} />}
      {toast && <div style={{ ...token, position: 'absolute', top: '42%', left: '50%', transform: `translateX(-50%) scale(${hs})`, fontSize: 13, whiteSpace: 'nowrap', zIndex: 60, background: PAPER }}>{toast}</div>}
    </div>
  );
}
