'use client';

import { useEffect, useRef, useState } from 'react';
import { SceneWipe, WIPE_PALETTES, wipeModeOf } from '@/components/transition/SceneWipe';

/**
 * The one scene wipe of the sky exploration (client: the descent and the lift-off were cut abruptly, and the in-between clouds looked
 * cheap): the gold brush bands of the oshi tree's door (the trip's InkWipe look, /brushui/band-0.webp with the gold inks) sweep in,
 * hold while the next scene gets ready (its first frames drawn: no bare sky, no pop-in), then sweep on out. Used for the descent onto an
 * island / home, the lift-off (home / island -> sky) and the way home. `run` is a counter: each change plays one wipe; `onCovered` swaps
 * the scene; `ready` is polled after that (at most HOLD_MAX); `onDone` when the bands have left.
 */
export const WIPE_GOLD = ['#d9a94b', '#fff1d0', '#c98a4e'];
const CALM = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const IN_MS = CALM ? 380 : 560;
const OUT_MS = CALM ? 420 : 640;
const HOLD_MIN = 140;
const HOLD_MAX = 2600;
const BANDS = 9;

type Handle = { renderer: { info: { render: { frame: number } } }; ready?: boolean };
const handleOf = (kind: 'sky' | 'meadow') => (window as unknown as Record<string, Handle | undefined>)[kind === 'sky' ? '__sky' : '__meadow'];
/**
 * readiness of the next scene: a NEW renderer of that kind (not the one there at `since`, see rendererOf) has drawn a few frames
 * (the window.__sky / __meadow handles the canvases set)
 */
export function sceneReady(kind: 'sky' | 'meadow', since: unknown): boolean {
  const h = handleOf(kind);
  return !!h && h.renderer !== since && h.renderer.info.render.frame > 3 && h.ready !== false;
}
export const rendererOf = (kind: 'sky' | 'meadow'): unknown => handleOf(kind)?.renderer;

export function SkyWipe(props: { run: number; onCovered: () => void; ready?: () => boolean; onDone?: () => void }) {
  // the default is the shared brush-stroke wipe (components/transition/SceneWipe); ?wipe=bands keeps the old flat bands below
  return wipeModeOf(typeof window === 'undefined' ? '' : window.location.search) === 'bands' ? <BandsWipe {...props} /> : <SceneWipe {...props} palette={[...WIPE_PALETTES.gold, '#c9b8e8']} />;
}

function BandsWipe({ run, onCovered, ready, onDone }: { run: number; onCovered: () => void; ready?: () => boolean; onDone?: () => void }) {
  const [phase, setPhase] = useState<'idle' | 'in' | 'out'>('idle');
  const first = useRef(true);
  const cb = useRef({ onCovered, ready, onDone });
  cb.current = { onCovered, ready, onDone };
  useEffect(() => {
    if (first.current) return void (first.current = false);
    setPhase('in');
    const timers: number[] = [];
    let alive = true;
    timers.push(
      window.setTimeout(() => {
        cb.current.onCovered();
        const t0 = performance.now();
        const wait = () => {
          if (!alive) return;
          const dt = performance.now() - t0;
          if (dt >= HOLD_MIN && (dt >= HOLD_MAX || !cb.current.ready || cb.current.ready())) {
            setPhase('out');
            timers.push(window.setTimeout(() => (setPhase('idle'), cb.current.onDone?.()), OUT_MS + BANDS * 30));
          } else timers.push(window.setTimeout(wait, 60));
        };
        wait();
      }, IN_MS),
    );
    return () => ((alive = false), timers.forEach((t) => window.clearTimeout(t)));
  }, [run]);
  if (phase === 'idle') return null;
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 50, overflow: 'hidden', pointerEvents: 'auto' }} aria-hidden data-sky-wipe={phase}>
      {Array.from({ length: BANDS }, (_, i) => {
        const dir = i % 2 ? 1 : -1;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: '-8%',
              width: '116%',
              top: `${(i / BANDS) * 100 - 2}%`,
              height: `${100 / BANDS + 5}%`,
              background: WIPE_GOLD[i % 3],
              WebkitMaskImage: 'url(/brushui/band-0.webp)',
              maskImage: 'url(/brushui/band-0.webp)',
              WebkitMaskSize: '100% 100%',
              maskSize: '100% 100%',
              // in: from the sides to cover; out: on across to the other side (a sweep, not a reverse)
              transform: phase === 'in' ? 'translateX(0)' : `translateX(${-dir * 112}%)`,
              animation: phase === 'in' ? `skywipe-in-${dir > 0 ? 'r' : 'l'} ${IN_MS - 60}ms cubic-bezier(.5,0,.3,1) ${i * 30}ms both` : undefined,
              transition: phase === 'out' ? `transform ${OUT_MS - 60}ms cubic-bezier(.5,0,.3,1) ${i * 30}ms` : undefined,
            }}
          />
        );
      })}
      <style>{'@keyframes skywipe-in-r{from{transform:translateX(112%)}to{transform:translateX(0)}}@keyframes skywipe-in-l{from{transform:translateX(-112%)}to{transform:translateX(0)}}'}</style>
    </div>
  );
}
