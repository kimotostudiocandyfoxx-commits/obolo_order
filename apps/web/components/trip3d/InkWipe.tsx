'use client';

import { useEffect, useRef, useState } from 'react';
import { SceneWipe, wipeModeOf } from '@/components/transition/SceneWipe';

/**
 * The ink-wipe transition (door in, door out): brush bands sweep across the screen in ink, hold, then sweep away. `run` is a counter:
 * every change plays one full wipe; `onCovered` is called when the screen is fully inked (swap the scene there).
 */
export function InkWipe(props: { run: number; onCovered: () => void; ink?: string; /** three band colours (default: the blue inks) */ colors?: string[]; /** next scene ready? (polled after the cover, at most 2.6 s) */ ready?: () => boolean }) {
  // the default is the shared brush-stroke wipe (components/transition/SceneWipe); ?wipe=bands keeps the old flat bands below
  if (wipeModeOf(typeof window === 'undefined' ? '' : window.location.search) !== 'bands') return <SceneWipe run={props.run} onCovered={props.onCovered} ready={props.ready} palette={props.colors ?? [props.ink ?? '#1d2358', '#3b4a9a', '#8fa2e0', '#f3ead0', '#c9b8e8']} />;
  return <BandsInk {...props} />;
}

function BandsInk({ run, onCovered, ink = '#1d2358', colors }: { run: number; onCovered: () => void; ink?: string; colors?: string[] }) {
  const [phase, setPhase] = useState<'idle' | 'in' | 'out'>('idle');
  const first = useRef(true);
  const cb = useRef(onCovered);
  cb.current = onCovered;
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setPhase('in');
    const t1 = window.setTimeout(() => (cb.current(), setPhase('out')), 560);
    const t2 = window.setTimeout(() => setPhase('idle'), 1180);
    return () => (window.clearTimeout(t1), window.clearTimeout(t2));
  }, [run]);
  if (phase === 'idle') return null;
  const BANDS = 9;
  return (
    <div className="pointer-events-auto absolute inset-0 z-50 overflow-hidden" aria-hidden>
      {Array.from({ length: BANDS }, (_, i) => {
        const dir = i % 2 ? 1 : -1;
        const covered = phase === 'in';
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: '-8%',
              width: '116%',
              top: `${(i / BANDS) * 100 - 2}%`,
              height: `${100 / BANDS + 5}%`,
              background: colors ? colors[i % 3] : i % 3 === 0 ? '#2d3a8c' : i % 3 === 1 ? ink : '#4a63b8',
              WebkitMaskImage: 'url(/brushui/band-0.webp)',
              maskImage: 'url(/brushui/band-0.webp)',
              WebkitMaskSize: '100% 100%',
              maskSize: '100% 100%',
              transform: covered ? 'translateX(0)' : `translateX(${dir * 112}%)`,
              transition: `transform 0.5s cubic-bezier(.5,0,.3,1) ${i * 0.03}s`,
              ...(phase === 'in' ? { transform: 'translateX(0)' } : {}),
            }}
          />
        );
      })}
    </div>
  );
}
