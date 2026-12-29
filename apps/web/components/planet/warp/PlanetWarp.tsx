'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { SceneWipe } from '@/components/transition/SceneWipe';
import { rendererOf, sceneReady } from '@/components/sky/SkyWipe';
import { PaintedEmpty } from '@/components/sky/ui';
import { playSe } from '@/lib/brushui/sound';
import { setCurrentPlanet } from '@/lib/planet/current';
import { PLANETS, type PlanetConfig, type PlanetId } from '@/lib/planet/planets';
import { getPlazaProvider } from '@/lib/planet/plazas';
import { currentHost, openPlanets, setWarpBusy, setWarpHost, visitPlanet, warpNext, warpUrl, type Confirm, type WarpState } from '@/lib/planet/warp';
import { CoreGate } from '@/components/core/CoreGate';
import { PlanetCarousel } from './PlanetCarousel';
import { WarpHint } from './WarpHint';
import { preloadPlanet } from './preload';
import { rocketDepartOn } from '@/lib/moon3d/departure';

/**
 * Moving between planets inside ONE page session (design/spec/planet-warp.md): the host keeps the planet the plaza shows and swaps it
 * under the Van Gogh wipe.
 *
 *   'planet:skyTap' (MeadowLab, a tap on the planet in the sky) -> PlanetCarousel -> confirm -> the chosen icon swells, the wipe paints
 *   itself in the DESTINATION's colours -> covered: setCurrentPlanet(to), the old plaza unmounts (its renderer, textures, geometries and
 *   WebGL context are disposed by MeadowCanvas's cleanup), the URL becomes /lab/planet/<to> (history.replaceState), the new plaza mounts
 *   at its own start spot -> the wipe holds until the new scene has drawn (sceneReady, at most 2.6 s) -> peels off.
 * State that lives in storage (Bluena's kept list and count, the pushed ring, the hints seen) carries over by itself; the place in the sky
 * (sessionStorage) is cleared so the arrival is always the new planet's plaza (マイ＜惑星名＞).
 * Preloading: the centred open planet in the carousel, and the other open planets in idle time once the plaza has settled.
 */
/** the planet a URL path shows: /lab/planet/<id>, or /lab/trip-jupiter (Jupiter) */
export const planetOfPath = (path: string): string | null => path.match(/\/lab\/planet\/([a-z]+)/)?.[1] ?? (/\/lab\/trip-jupiter/.test(path) ? 'jupiter' : null);
type WarpLog = { from: PlanetId; to: PlanetId; tGo: number; tCovered?: number; tReady?: number; tDone?: number; /** the new scene became ready only after the wipe gave up waiting (2.6 s) */ tReadyLate?: number };
const PLACE_KEY = 'sky-place-v1';

export function PlanetWarp({ initial, children }: { initial: PlanetId; children: (cfg: PlanetConfig, n: number) => ReactNode }) {
  const [here, setHere] = useState<PlanetId>(initial);
  const [n, setN] = useState(0);
  const [w, setW] = useState<WarpState>({ s: 'idle' });
  const wRef = useRef(w);
  const dispatch = useCallback((ev: Parameters<typeof warpNext>[1]) => {
    const nx = warpNext(wRef.current, ev);
    if (nx !== wRef.current) (wRef.current = nx), setW(nx), setWarpBusy(nx.s !== 'idle');
    return nx;
  }, []);
  const [wipeRun, setWipeRun] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const landing = useRef<{ host: string | null; banner: string } | null>(null);
  const [banner, setBanner] = useState<{ text: string; k: number } | null>(null);
  const hereRef = useRef(here);
  hereRef.current = here;
  const since = useRef<unknown>(null);
  const log = useRef<WarpLog | null>(null);

  // the planet in the sky was tapped
  useEffect(() => {
    const h = () => {
      // owner 2026-12-29: leaving Jupiter is by ROCKET: the sky planet opens the rocket destination card (MeadowLab), not the carousel (lib/moon3d/departure.ts)
      if (rocketDepartOn(hereRef.current, window.location.search)) return void window.dispatchEvent(new CustomEvent('planet:rocketTap'));
      if (dispatch({ e: 'open' }).s === 'picking') playSe('appear');
    };
    window.addEventListener('planet:skyTap', h);
    return () => window.removeEventListener('planet:skyTap', h);
  }, [dispatch]);
  // the browser's Back after a warp can land on an entry of the planet before (the sky / a visit pushes one): this page then shows a
  // different planet than its URL, so it reloads that URL (rare; one clean load rather than a mixed scene)
  useEffect(() => {
    const pop = () => {
      const id = planetOfPath(window.location.pathname);
      if (id && id !== hereRef.current) window.location.reload();
    };
    window.addEventListener('popstate', pop);
    setWarpHost(true);
    return () => (window.removeEventListener('popstate', pop), setWarpBusy(false), setWarpHost(false));
  }, []);
  // idle prefetch of the other open planets, once the plaza has settled (a few seconds after each arrival)
  useEffect(() => {
    const win = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    const t = window.setTimeout(() => (win.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 0)))(() => openPlanets().filter((p) => p !== hereRef.current).forEach((p) => void preloadPlanet(p))), 5000);
    return () => window.clearTimeout(t);
  }, [n]);

  const onConfirm = (c: Confirm) => {
    if (c.kind === 'close') return dispatch({ e: 'close' });
    if (c.kind === 'moon') {
      // no Moon hub yet: a calm note, the carousel stays
      setNote('月は もうすぐ ひらくよ');
      window.setTimeout(() => setNote((n) => (n === '月は もうすぐ ひらくよ' ? null : n)), 2600);
      return;
    }
    if (c.kind !== 'warp') return;
    // a guest flies to the SAME host's plaza on that planet (or meets a calm ダチのみ note)
    const land = visitPlanet(currentHost(), c.to, getPlazaProvider());
    if (land.kind === 'friendsOnly') {
      setNote(land.note);
      window.setTimeout(() => setNote((n) => (n === land.note ? null : n)), 2600);
      return;
    }
    landing.current = land;
    const t = performance.now();
    if (dispatch({ e: 'go', to: c.to, here: hereRef.current, t }).s !== 'cover') return;
    log.current = { from: hereRef.current, to: c.to, tGo: t };
    void preloadPlanet(c.to);
    playSe('transition');
    setWipeRun((r) => r + 1);
  };
  const onCovered = () => {
    const cur = wRef.current;
    if (cur.s !== 'cover') return;
    const to = cur.to;
    since.current = rendererOf('meadow');
    setCurrentPlanet(to);
    try {
      sessionStorage.removeItem(PLACE_KEY);
    } catch {
      /* storage off */
    }
    // the URL follows (a reload lands on the same planet), without a navigation
    try {
      history.replaceState(history.state, '', warpUrl(to, window.location.search, landing.current?.host ?? null));
    } catch {
      /* the lab still works */
    }
    setHere(to);
    setN((x) => x + 1);
    dispatch({ e: 'covered', t: performance.now() });
    if (log.current) log.current.tCovered = performance.now();
  };
  const ready = () => {
    const ok = sceneReady('meadow', since.current);
    if (ok && wRef.current.s === 'swap') {
      dispatch({ e: 'ready', t: performance.now() });
      if (log.current) log.current.tReady = performance.now();
    }
    return ok;
  };
  const onDone = () => {
    dispatch({ e: 'done', t: performance.now() });
    // where you landed: マイ＜惑星名＞, or ＜名前＞の＜惑星名＞ as a guest
    if (landing.current) setBanner({ text: landing.current.banner, k: Date.now() }), (landing.current = null);
    const l = log.current;
    if (l) {
      l.tDone = performance.now();
      const g = window as unknown as { __warp?: { log: WarpLog[] } };
      (g.__warp ??= { log: [] }).log.push(l);
      log.current = null;
      // measuring: when did the new plaza really become ready, if the wipe stopped waiting first
      if (l.tReady == null) {
        const s0 = since.current, t0 = performance.now();
        const poll = () => (sceneReady('meadow', s0) ? (l.tReadyLate = performance.now()) : performance.now() - t0 < 20000 && window.setTimeout(poll, 100));
        poll();
      }
    }
  };
  const cfg = PLANETS[here];
  const to = w.s === 'cover' || w.s === 'swap' || w.s === 'reveal' ? w.to : null;
  return (
    <div data-planet={cfg.id} data-warp={w.s} style={{ position: 'fixed', inset: 0 }}>
      {/* (the plaza in its own fragment: its key never meets the carousel's) */}
      <CoreGate>{children(cfg, n)}</CoreGate>
      {(w.s === 'picking' || w.s === 'cover') && (
        <PlanetCarousel key={`carousel-${n}`} here={here} leaving={w.s === 'cover' ? w.to : null} onCentre={(id) => void preloadPlanet(id)} onClose={() => dispatch({ e: 'close' })} onConfirm={onConfirm} />
      )}
      {banner && (
        <div key={banner.k} data-testid="warp-banner" onAnimationEnd={() => setBanner(null)} style={{ position: 'absolute', top: 'calc(max(12px, env(safe-area-inset-top)) + 60px)', left: '50%', transform: 'translateX(-50%)', zIndex: 45, pointerEvents: 'none', whiteSpace: 'nowrap', background: '#fff6de', color: '#6b4a2e', border: '2px solid #6b4a2e33', borderRadius: 999, boxShadow: '0 2px 0 #d9c49a', padding: '8px 16px', fontSize: 14, fontFamily: "'JupiterTitle', 'Kaisei Decol', system-ui, sans-serif", fontWeight: 700, animation: 'wb-in 3.2s ease both' }}>
          <style>{'@keyframes wb-in{0%{opacity:0;transform:translate(-50%,-6px)}12%{opacity:1;transform:translate(-50%,0)}82%{opacity:1}100%{opacity:0}}@media (prefers-reduced-motion: reduce){[data-testid=warp-banner]{animation:wb-calm 3.2s steps(1) both!important}}@keyframes wb-calm{0%{opacity:1}100%{opacity:0}}'}</style>
          {banner.text}
        </div>
      )}
      {note && (
        <div data-warp-note onPointerDown={(e) => (e.stopPropagation(), setNote(null))} style={{ position: 'absolute', left: '50%', top: '30%', transform: 'translate(-50%,-50%)', zIndex: 45, background: '#fffaf0', borderRadius: 20, border: '2px solid #6b4a2e33', boxShadow: '0 2px 0 #d9c49a', padding: '10px 16px', maxWidth: 'calc(100% - 48px)' }}>
          <PaintedEmpty text={note} />
        </div>
      )}
      {w.s === 'idle' && <WarpHint n={n} />}
      <SceneWipe run={wipeRun} onCovered={onCovered} ready={ready} onDone={onDone} palette={to ? PLANETS[to].paint.wipe : undefined} />
    </div>
  );
}
