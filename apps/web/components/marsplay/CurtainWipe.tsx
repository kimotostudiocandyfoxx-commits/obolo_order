'use client';
// Going through a theatre's door on Mars: the theatre's own curtain closes over the screen, the scene changes behind it, the curtain opens. `run` is a counter, every change plays it once; `onCovered` = swap the scene now. Calm mode: a short fade.
import { useEffect, useRef, useState } from 'react';

const IN = 340, HOLD = 160, OUT = 460;
export function CurtainWipe({ run, curtain, calm, ready, onCovered }: { run: number; curtain: string; calm?: boolean; /** the new scene can be shown (asked while the curtain is closed, 3 s at most) */ ready?: () => boolean; onCovered: () => void }) {
  const [phase, setPhase] = useState<'off' | 'start' | 'in' | 'out'>('off'); const first = useRef(true), cb = useRef({ onCovered, ready }); cb.current = { onCovered, ready };
  useEffect(() => {
    if (first.current) { first.current = false; return; } let dead = false; const ids: number[] = [], later = (ms: number, f: () => void) => ids.push(window.setTimeout(() => !dead && f(), ms)); setPhase('start'); later(20, () => setPhase('in'));
    later(20 + IN, () => { cb.current.onCovered(); const t0 = performance.now(); const open = () => { if (cb.current.ready && !cb.current.ready() && performance.now() - t0 < 3000) return later(60, open); setPhase('out'); later(OUT, () => setPhase('off')); }; later(HOLD, open); });
    return () => { dead = true; ids.forEach((i) => window.clearTimeout(i)); };
  }, [run]);
  if (phase === 'off') return null; const closed = phase === 'in';
  const half = (left: boolean): React.CSSProperties => ({ position: 'absolute', top: 0, bottom: 0, [left ? 'left' : 'right']: 0, width: '51%', background: `url(${curtain}) 0 0 / auto 100% repeat-x`, transformOrigin: left ? '0 0' : '100% 0', transform: closed ? 'none' : 'scaleX(0)', transition: `transform ${closed ? IN : OUT}ms ease-in-out`, boxShadow: '0 0 16px rgba(90,40,70,.35)' });
  return <div data-testid="curtain" aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 50, overflow: 'hidden' }}>{calm ? <div style={{ position: 'absolute', inset: 0, background: '#fbe3ea', opacity: closed ? 1 : 0, transition: `opacity ${closed ? IN : OUT}ms` }} /> : <><div style={half(true)} /><div style={half(false)} /></>}</div>;
}
