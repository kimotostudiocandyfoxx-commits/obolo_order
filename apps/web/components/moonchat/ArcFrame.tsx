'use client';

import { useId } from 'react';

/**
 * What sits BEHIND the sticker arc while you choose: one hand-painted treatment (owner 12/20: the dashed rounded rectangle looked cheap; of five candidates
 * the soft wash was picked). Flat, no glow, no outline: nothing at rest, a soft lavender dry-brush arch fades in on touch, warmer while the mic is held,
 * rose in the cancel band. The ends are kept inside the container so the wash never clips at the screen edge on narrow phones.
 */
export type ArcState = 'idle' | 'swipe' | 'hold' | 'cancel';

const LAV = '#c9bff0';
const CREAM = '#fff6de';
const ROSE = '#e7a9bd';

export type ArcPoint = { x: number; y: number; size: number };

const poly = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
/** the polyline of `pts` pushed sideways by `d` px */
const offset = (pts: { x: number; y: number }[], d: number) =>
  pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: p.x + (-dy / l) * d, y: p.y + (dx / l) * d };
  });

export function ArcFrame({ w, h, line, items, state, active }: { w: number; h: number; /** the arc through the sticker centres (container pixels) */ line: { x: number; y: number }[]; /** the stickers on the arc now */ items: { x: number; y: number; size: number; o: number }[]; state: ArcState; active: boolean }) {
  const uid = useId().replace(/:/g, '');
  const hold = state === 'hold' || state === 'cancel';
  const tone = state === 'cancel' ? ROSE : hold ? '#f1d9b8' : LAV;
  const centre = items.reduce<typeof items[number] | null>((m, it) => (!m || Math.abs(it.o) < Math.abs(m.o) ? it : m), null);
  const thick = Math.min((centre?.size ?? 90) + 26, w * 0.3);
  const width = thick + (hold ? 14 : 0);
  // keep the round caps (half the stroke + the rough edge) inside the container
  const inset = width / 2 + 6;
  const pts = line.filter((p) => p.x >= inset && p.x <= w - inset);
  const use = pts.length > 1 ? pts : line;
  return (
    <svg width={w} height={h} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible', opacity: active ? 1 : 0, transition: 'opacity 360ms ease' }} aria-hidden data-arcframe="wash">
      <defs>
        <filter id={`r${uid}`} filterUnits="userSpaceOnUse" x={-12} y={-40} width={w + 24} height={h + 80}>
          <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="7" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale={9} />
        </filter>
      </defs>
      <g filter={`url(#r${uid})`}>
        <path d={poly(use)} fill="none" stroke={tone} strokeOpacity={hold ? 0.5 : 0.36} strokeWidth={width} strokeLinecap="round" style={{ transition: 'stroke-width 300ms, stroke 300ms' }} />
        <path d={poly(offset(use, -width * 0.18))} fill="none" stroke={CREAM} strokeOpacity="0.22" strokeWidth={width * 0.35} strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** the cancel band: a painted cloud swell above the arc — faint while you hold, hand-lettered 「はなして とりけし」 only when the finger is in it */
export function CancelCloud({ w, armed }: { w: number; armed: boolean }) {
  const h = 56;
  return (
    <div data-cancel-zone data-armed={armed ? 1 : 0} style={{ position: 'relative', width: w, height: h, pointerEvents: 'none' }}>
      <svg width={w} height={h} viewBox="0 0 240 56" style={{ position: 'absolute', inset: 0, overflow: 'visible', opacity: armed ? 1 : 0.32, transition: 'opacity 200ms' }} aria-hidden>
        <path d="M14 44 C2 44 2 26 18 26 C18 12 38 8 48 18 C56 4 84 4 92 18 C104 6 134 6 144 20 C156 8 186 10 192 24 C214 20 232 30 226 44 C232 52 214 54 200 52 L28 52 C16 52 10 50 14 44 Z" fill={armed ? '#e7a9bd' : '#d9d1f0'} stroke={armed ? '#b4647c' : '#9d8fd8'} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M30 40 Q60 34 100 40" stroke="#fff6de" strokeWidth="3" strokeLinecap="round" fill="none" strokeOpacity="0.7" />
      </svg>
      {armed && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 16, color: '#3a1a2a', fontWeight: 800, paddingTop: 6 }}>はなして とりけし</div>}
    </div>
  );
}
