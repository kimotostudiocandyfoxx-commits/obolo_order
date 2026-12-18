'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MeadowLab } from '@/components/meadow/MeadowLab';
import { playSe } from '@/lib/brushui/sound';
import { BrushWipe } from './BrushWipe';
import { startWind } from './skySound';
import { ISLANDS, ISLAND_BY_ID, bearingDeg, compassWord } from '@/lib/sky/islands';
import { flowNext, startFlow, validPlace, type Flow, type FlowEvent } from '@/lib/sky/flow';
import { flyTo, startDescend, startSky, type SkyInput, type SkyState } from '@/lib/sky/sky';
import { buildIslandScene, type IslandScene } from '@/lib/sky/island';
import { firstTime, loadRing, loadVisited, markVisited, saveRing } from '@/lib/sky/store';
import type { RingTree } from '@/lib/sky/ring';
import { SkyCanvas, skyLook, type SkyView } from './SkyCanvas';
import { IslandLab } from './IslandLab';
import { LiftClouds } from './LiftClouds';
import { SkyMap } from './SkyMap';
import { Compass, FONT, Icon, INK, PAPER, round, stop, token, useHoldSteer, BOTTOM, TOP } from './ui';

/**
 * /lab/trip-jupiter?world=meadow with the sky exploration (phase 1; design/spec/sky-explore.md; `?sky=off` turns it off and leaves the
 * meadow as it was). One 3D scene at a time: the home meadow, the sky, or one island. The flow (lib/sky/flow.ts):
 * home --(gate / last stepping cloud)--> lift-off clouds --> sky --(降りる)--> descent + ink wipe --> island --(gate / そら token)--> lift
 * --> sky ... ; the home token: island -> lift -> home, sky -> autopilot home -> descent -> home.
 * Lab: `?start=sky`, `?start=ramen|kpop|game|cat`, `?debug=1`.
 */
type Scene = { kind: 'home'; n: number } | { kind: 'sky'; st: SkyState; intro: boolean } | { kind: 'island'; sc: IslandScene };

const PLACE_KEY = 'sky-place-v1';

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
  const enterIsland = (id: string): Scene => {
    markVisited(id);
    setVisited(loadVisited());
    return { kind: 'island', sc: buildIslandScene(ISLAND_BY_ID.get(id)!) };
  };
  const [scene, setScene] = useState<Scene>(() => {
    const f = startFlow(window.location.search, saved);
    const resumed = !new URLSearchParams(window.location.search).get('start') && place;
    if (f.mode === 'sky') {
      const st = startSky(f.at, skyLook());
      if (resumed) (st.x = place.x), (st.z = place.z);
      return { kind: 'sky', st, intro: false };
    }
    if (f.mode === 'island') {
      markVisited(f.id);
      const sc = buildIslandScene(ISLAND_BY_ID.get(f.id)!);
      if (resumed) (sc.st.x = place.x), (sc.st.z = place.z);
      return { kind: 'island', sc };
    }
    return { kind: 'home', n: 0 };
  });
  // remember the place every second while away from home (sessionStorage: this tab only)
  useEffect(() => {
    const id = window.setInterval(() => {
      try {
        if (scene.kind === 'sky') sessionStorage.setItem(PLACE_KEY, JSON.stringify({ mode: 'sky', at: 'home', x: scene.st.x, z: scene.st.z, savedAt: Date.now() }));
        else if (scene.kind === 'island') sessionStorage.setItem(PLACE_KEY, JSON.stringify({ mode: 'island', at: scene.sc.island.id, x: scene.sc.st.x, z: scene.sc.st.z, savedAt: Date.now() }));
        else sessionStorage.removeItem(PLACE_KEY);
      } catch {
        /* storage off: no resume */
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [scene]);
  const [liftRun, setLiftRun] = useState(0);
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
    if (f.mode === 'lift') (setLiftRun((n) => n + 1), playSe('transition'));
    // the browser's back button: one history entry while away from home, popping it lifts you home
    if (f.mode === 'home' && away.current) (away.current = false), history.state?.sky && history.back();
    if ((f.mode === 'sky' || f.mode === 'island') && !away.current) (away.current = true), history.pushState({ sky: 1 }, '');
  }, []);
  const away = useRef(false);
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
    if (f.to === 'home') setScene({ kind: 'home', n: Date.now() });
    else setScene({ kind: 'sky', st: startSky(f.from, skyLook()), intro: true });
  };
  // the descent: the sky canvas flies down, then an ink wipe swaps in the island (or home)
  const onLanded = () => (setWipeRun((n) => n + 1), playSe('appear'));
  const onWipeCovered = () => {
    const f = flowRef.current;
    if (f.mode !== 'descend') return;
    setScene(f.to === 'home' ? { kind: 'home', n: Date.now() } : enterIsland(f.to));
    go({ t: 'descendDone' });
  };

  // ---- the sky HUD ----
  const skyInp = useRef<SkyInput>({ hold: false, dx: 0, dz: 0, amt: 0 });
  const skyView = useRef<SkyView | null>(null);
  const [skyHud, setSkyHud] = useState<{ over: string | null; auto: string | null; edge: boolean; pins: { id: string; x: number; y: number; a: number; on: boolean }[]; stats: string; descending: boolean }>({ over: null, auto: null, edge: false, pins: [], stats: '', descending: false });
  const [map, setMap] = useState(false);
  const skySt = scene.kind === 'sky' ? scene.st : null;
  // the wind at altitude while the sky is open; one-time hint the first time
  const [hint, setHint] = useState('');
  useEffect(() => {
    if (!skySt) return;
    const w = startWind();
    const vis = () => w.level(document.hidden ? 0 : 1);
    document.addEventListener('visibilitychange', vis);
    const t0 = window.setTimeout(() => firstTime('sky') && setHint('うちわの文字を読んで、行きたい島をえらぼう'), 2600);
    const t1 = window.setTimeout(() => setHint(''), 9000);
    return () => (w.stop(), document.removeEventListener('visibilitychange', vis), window.clearTimeout(t0), window.clearTimeout(t1));
  }, [skySt]);
  useEffect(() => {
    if (!skySt) return;
    const id = window.setInterval(() => {
      const v = skyView.current;
      if (!v) return;
      const W = window.innerWidth, H = window.innerHeight, m = 34;
      // edge pointers: an island off the screen shows a chip at the screen edge, pointing to it (its word + an arrow)
      const pins = [...ISLANDS.map((i) => i.id), 'home'].map((id) => {
        const p = v.project(id);
        const on = p.front && p.x > 20 && p.x < W - 20 && p.y > 90 && p.y < H - 40;
        let x = p.x, y = p.y;
        if (!p.front) (x = W - x), (y = H - y + H);
        // chips stay between the HUD (top) and the land chip (bottom): a box from y 118 to H - 140
        const top = 118, bot = H - 140, cx = W / 2, cy = (top + bot) / 2, dx = x - cx, dy = y - cy;
        const k = Math.min((W / 2 - m) / Math.max(1e-3, Math.abs(dx)), ((bot - top) / 2) / Math.max(1e-3, Math.abs(dy)));
        return { id, on, x: on ? p.x : cx + dx * Math.min(1, k), y: on ? p.y : cy + dy * Math.min(1, k), a: Math.atan2(dy, dx) };
      });
      const s = v.stats();
      setSkyHud({ over: skySt.over, auto: skySt.auto?.to ?? null, edge: skySt.edge, pins, stats: `${s.calls} calls / ${(s.tris / 1000).toFixed(1)}k tris / fps ${Math.round(s.fps)} / dpr ${s.dpr}`, descending: !!skySt.descend });
    }, 100);
    return () => window.clearInterval(id);
  }, [skySt]);
  const land = (to: string) => {
    if (!skySt || !startDescend(skySt, to)) return;
    go({ t: 'land', to });
  };
  const skyTouch = useHoldSteer(skyInp, () => skyView.current?.anchor() ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.7 }, (x, y) => {
    const id = skyView.current?.pick(x, y);
    if (id && skySt) {
      if (skySt.over === id) land(id);
      else if (flyTo(skySt, id)) flash(`${id === 'home' ? 'マイホーム' : ISLAND_BY_ID.get(id)!.word + 'の島'}へ飛ぶよ`);
    }
  });
  const word = (id: string) => (id === 'home' ? 'マイホーム' : `${ISLAND_BY_ID.get(id)?.word}の島`);
  const pushedIslands = useMemo(() => new Set(ring.filter((t) => t.subId && ISLAND_BY_ID.has(t.categoryId)).map((t) => t.categoryId)), [ring]);

  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#b8c6f2', touchAction: 'none', userSelect: 'none', fontFamily: FONT }} data-flow={flow.mode} data-scene={scene.kind}>
      {scene.kind === 'home' && <MeadowLab key={scene.n} onLeave={() => go({ t: 'leaveHome' })} />}
      {scene.kind === 'island' && <IslandLab key={scene.sc.island.id} sc={scene.sc} ring={ring} setRing={setRing} onLeave={() => go({ t: 'leaveIsland' })} onHome={() => go({ t: 'home' })} flash={flash} member={member} />}
      {scene.kind === 'sky' && (
        <div style={{ position: 'absolute', inset: 0 }} {...skyTouch}>
          <SkyCanvas st={scene.st} inp={skyInp} member={member} intro={scene.intro} ring={ring} onView={(v) => (skyView.current = v)} onLanded={onLanded} />
          {/* top-left: the compass and where the nearest island is */}
          <div style={{ position: 'absolute', top: TOP, left: 12, display: 'flex', alignItems: 'center', gap: 8, pointerEvents: 'none' }}>
            <Compass />
            {skySt && (() => {
              const near = [...ISLANDS].sort((a, b) => Math.hypot(a.x - skySt.x, a.z - skySt.z) - Math.hypot(b.x - skySt.x, b.z - skySt.z))[0];
              return <div style={{ ...token, fontSize: 12 }}>{compassWord(bearingDeg(skySt.x, skySt.z, near.x, near.z))}に{near.word}の島</div>;
            })()}
          </div>
          <div style={{ position: 'absolute', right: 14, top: TOP, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button aria-label="おうち" data-token="home" onPointerDown={stop} onClick={() => skySt && (skySt.over === 'home' ? land('home') : (flyTo(skySt, 'home', true), flash('マイホームへ帰るよ')))} style={{ ...round, width: 46, height: 46 }}><Icon k="home" /></button>
            <button aria-label="ちず" data-token="map" onPointerDown={stop} onClick={() => setMap(true)} style={{ ...round, width: 46, height: 46 }}><Icon k="map" /></button>
          </div>
          {/* edge pointers to the islands off the screen */}
          {skyHud.pins.filter((p) => !p.on && !skyHud.over).map((p) => (
            <div key={p.id} onPointerDown={(e) => { e.stopPropagation(); if (skySt && flyTo(skySt, p.id)) flash(`${word(p.id)}へ飛ぶよ`); }} style={{ position: 'absolute', left: p.x, top: p.y, transform: 'translate(-50%,-50%)', display: 'flex', alignItems: 'center', gap: 2, padding: 8, cursor: 'pointer' }} data-pin={p.id}>
              <div style={{ ...token, fontSize: 11, padding: '4px 8px', opacity: visited.has(p.id) || p.id === 'home' ? 0.95 : 0.8, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 3 }}>{p.id === 'home' ? 'マイホーム' : ISLAND_BY_ID.get(p.id)!.word}{visited.has(p.id) && <svg width="10" height="9" viewBox="0 0 12 10" aria-label="行った"><path d="M1 5l3.5 3.5L11 1.5" fill="none" stroke="#4f9a4a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}</div>
              <svg width="16" height="16" viewBox="0 0 16 16" style={{ transform: `rotate(${p.a}rad)`, position: 'absolute', left: '50%', top: '50%', marginLeft: Math.cos(p.a) * 34 - 8, marginTop: Math.sin(p.a) * 20 - 8 }} aria-hidden><path d="M3 3l10 5-10 5 3-5z" fill={INK} /></svg>
            </div>
          ))}
          {/* 降りる: over an island (or home) */}
          {skyHud.over && !skyHud.descending && (
            <button data-land onPointerDown={stop} onClick={() => land(skyHud.over!)} style={{ ...token, position: 'absolute', left: '50%', bottom: `calc(${BOTTOM} + 18px)`, transform: 'translateX(-50%)', fontSize: 17, padding: '14px 24px', background: '#7fb85a', color: '#fff', display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
              <span style={{ filter: 'brightness(10)' }}><Icon k="down" size={20} /></span>{word(skyHud.over)}に降りる
            </button>
          )}
          {hint && <div onPointerDown={(e) => (e.stopPropagation(), setHint(''))} data-hint style={{ ...token, position: 'absolute', top: `calc(${TOP} + 62px)`, left: '50%', transform: 'translateX(-50%)', fontSize: 13, padding: '9px 14px', width: 'min(290px, calc(100% - 120px))', whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.45, borderRadius: 16, background: '#fffaf0' }}>{hint}</div>}
          {skyHud.edge && <div style={{ ...token, position: 'absolute', top: '40%', left: '50%', transform: 'translateX(-50%)', fontSize: 13 }}>この先は雲のはてだよ</div>}
          {debug && <div style={{ ...token, position: 'absolute', left: 12, right: 70, bottom: 14, fontSize: 11, borderRadius: 10, pointerEvents: 'none' }} data-stats>{skyHud.stats}</div>}
          {map && skySt && <SkyMap me={{ x: skySt.x, z: skySt.z }} visited={visited} pushedIslands={pushedIslands} onClose={() => setMap(false)} onFly={(id) => (setMap(false), flyTo(skySt, id), flash(`${word(id)}へ飛ぶよ`))} />}
        </div>
      )}
      <LiftClouds run={liftRun} onCovered={onLiftCovered} onDone={() => go({ t: 'liftDone' })} label={flow.mode === 'lift' && flow.to === 'home' ? 'おうちへ' : 'そらへ'} />
      <BrushWipe run={wipeRun} onCovered={onWipeCovered} />
      {toast && <div style={{ ...token, position: 'absolute', top: '42%', left: '50%', transform: 'translateX(-50%)', fontSize: 13, whiteSpace: 'nowrap', zIndex: 60, background: PAPER }}>{toast}</div>}
    </div>
  );
}
