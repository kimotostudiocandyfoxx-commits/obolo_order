'use client';

import { useId } from 'react';

/**
 * What sits BEHIND the sticker arc while you choose (owner 12/20: the dashed rounded rectangle looked cheap). Five hand-painted treatments, flat, no glow,
 * no dashed UI lines, soft lavender / cream / silver; they tell the zones apart by STATE, not by outlines:
 *   idle      the arc rests            swipe   a finger is rotating the arc          hold   the mic is held: the sticker over it speaks
 *   cancel    the finger is in the cancel band: everything turns a quiet rose, the cloud above says 「はなして とりけし」
 *  1 wash    a soft arch-shaped dry-brush wash (semi-transparent lavender) that fades in on touch
 *  2 brush   a thick dry-brush arc the stickers sit on; thicker and warmer by zone
 *  3 garland the stickers hang from a thin painted string with tiny clips; the string sways while you swipe
 *  4 quilt   a quilted ribbon along the arc with thread-like, irregular cream stitches (as on the quilted floor and sofa)
 *  5 cradle  a crescent-moon cradle under the centre sticker and cloud puffs under the others
 * Default: 1 (the wash): the calmest and the clearest — nothing at rest, a soft lavender arch on touch, warmer while the mic is held, rose in the cancel band.
 */
export type ArcState = 'idle' | 'swipe' | 'hold' | 'cancel';
export type FrameKind = 1 | 2 | 3 | 4 | 5;
export const DEFAULT_FRAME: FrameKind = 1;
export const parseFrame = (v: string | null | undefined): FrameKind => { const n = Number(v); return n >= 1 && n <= 5 && Number.isInteger(n) ? (n as FrameKind) : DEFAULT_FRAME; };

const LAV = '#c9bff0';
const LAV_D = '#9d8fd8';
const CREAM = '#fff6de';
const SILVER = '#dfe4f2';
const ROSE = '#e7a9bd';
const INK = '#2a1a3a';

export type ArcPoint = { x: number; y: number; size: number };

/** a rough painted edge: a tiny turbulence displacement (dry-brush), not a blur or a glow */
function Rough({ id, scale = 5, freq = 0.04 }: { id: string; scale?: number; freq?: number }) {
  return (
    <filter id={id} x="-10%" y="-30%" width="120%" height="160%">
      <feTurbulence type="fractalNoise" baseFrequency={freq} numOctaves="2" seed="7" result="n" />
      <feDisplacementMap in="SourceGraphic" in2="n" scale={scale} />
    </filter>
  );
}
const poly = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
/** the polyline of `pts` pushed sideways by `d` px (to draw the two stitch rows of a ribbon) */
const offset = (pts: { x: number; y: number }[], d: number) =>
  pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    return { x: p.x + (-dy / l) * d, y: p.y + (dx / l) * d };
  });

export function ArcFrame({ kind, w, h, line, items, state, active, sway }: { kind: FrameKind; w: number; h: number; /** the arc through the sticker centres (container pixels) */ line: { x: number; y: number }[]; /** the stickers on the arc now (centre x, centre y, size, offset from the centre, picture index) */ items: { x: number; y: number; size: number; o: number }[]; state: ArcState; active: boolean; sway: boolean }) {
  const uid = useId().replace(/:/g, '');
  const cancel = state === 'cancel';
  const hold = state === 'hold' || cancel;
  const tone = cancel ? ROSE : hold ? '#f1d9b8' : LAV;
  const o = (a: number, b: number) => (active ? a : b);
  const base = { position: 'absolute' as const, inset: 0, pointerEvents: 'none' as const, overflow: 'visible' as const };
  const centre = items.reduce<typeof items[number] | null>((m, it) => (!m || Math.abs(it.o) < Math.abs(m.o) ? it : m), null);
  const thick = (centre?.size ?? 90) + 26;

  if (kind === 1) {
    // a soft arch-shaped dry-brush wash that fades in on touch
    return (
      <svg width={w} height={h} style={{ ...base, opacity: o(1, 0), transition: 'opacity 360ms ease' }} aria-hidden data-arcframe="1">
        <defs><Rough id={`r${uid}`} scale={9} freq={0.03} /></defs>
        <g filter={`url(#r${uid})`}>
          <path d={poly(line)} fill="none" stroke={tone} strokeOpacity={hold ? 0.5 : 0.36} strokeWidth={thick + (hold ? 18 : 0)} strokeLinecap="round" style={{ transition: 'stroke-width 300ms, stroke 300ms' }} />
          <path d={poly(offset(line, -thick * 0.18))} fill="none" stroke={CREAM} strokeOpacity="0.22" strokeWidth={thick * 0.35} strokeLinecap="round" />
        </g>
      </svg>
    );
  }
  if (kind === 2) {
    // a thick dry-brush arc with irregular ends; thicker and warmer when held, rose in the cancel zone
    const wdt = (hold ? 34 : active ? 28 : 20);
    return (
      <svg width={w} height={h} style={base} aria-hidden data-arcframe="2">
        <defs><Rough id={`r${uid}`} scale={6} freq={0.06} /></defs>
        <g filter={`url(#r${uid})`} style={{ transition: 'opacity 300ms' }}>
          <path d={poly(offset(line, (centre?.size ?? 90) * 0.5 + 6))} fill="none" stroke={tone} strokeWidth={wdt} strokeLinecap="round" strokeOpacity="0.8" style={{ transition: 'stroke-width 300ms, stroke 300ms' }} />
          <path d={poly(offset(line, (centre?.size ?? 90) * 0.5 + 6 + wdt * 0.28))} fill="none" stroke={CREAM} strokeWidth={wdt * 0.34} strokeLinecap="round" strokeOpacity="0.55" strokeDasharray="38 12 90 16 24 20" />
          <path d={poly(offset(line, (centre?.size ?? 90) * 0.5 + 6 - wdt * 0.25))} fill="none" stroke={LAV_D} strokeWidth={wdt * 0.22} strokeLinecap="round" strokeOpacity="0.45" strokeDasharray="70 10 30 14 56 18" />
        </g>
      </svg>
    );
  }
  if (kind === 3) {
    // a thin painted string the stickers hang from, tiny clips; it sways while you swipe
    const top = offset(line, -((centre?.size ?? 90) * 0.5 + 12));
    return (
      <svg width={w} height={h} style={base} aria-hidden data-arcframe="3">
        <g data-mcc-anim style={{ transformOrigin: `${w / 2}px ${top[0]?.y ?? 0}px`, animation: sway ? 'mcc-sway 1.1s ease-in-out infinite' : undefined }}>
          <path d={poly(top)} fill="none" stroke={hold ? '#f1d9b8' : '#e7d9b6'} strokeWidth="5" strokeLinecap="round" strokeDasharray="120 3 60 2 90 4" />
          <path d={poly(top)} fill="none" stroke={LAV_D} strokeOpacity="0.5" strokeWidth="1.2" strokeLinecap="round" transform="translate(0 2.2)" />
          {items.map((it, i) => (
            <g key={i} transform={`translate(${it.x} ${it.y - it.size * 0.5 - 12})`} opacity={Math.abs(it.o) > 3 ? 0.3 : 1}>
              <line x1="0" y1="0" x2="0" y2="9" stroke="#e7d9b6" strokeWidth="2" strokeLinecap="round" />
              <rect x="-8" y="4" width="16" height="12" rx="4" fill={cancel ? ROSE : SILVER} stroke={INK} strokeWidth="1.5" />
            </g>
          ))}
        </g>
      </svg>
    );
  }
  if (kind === 4) {
    // a quilted ribbon: a soft band with two rows of irregular thread stitches and small cross stitches between them
    const band = (centre?.size ?? 90) + 30;
    const e1 = offset(line, -band * 0.36);
    const e2 = offset(line, band * 0.36);
    const mid = line.filter((_, i) => i % 3 === 0);
    return (
      <svg width={w} height={h} style={{ ...base, opacity: o(1, 0.85), transition: 'opacity 300ms' }} aria-hidden data-arcframe="4">
        <defs><Rough id={`r${uid}`} scale={3} freq={0.1} /></defs>
        <path d={poly(line)} fill="none" stroke={tone} strokeOpacity={hold ? 0.6 : 0.46} strokeWidth={band} strokeLinecap="round" style={{ transition: 'stroke 300ms' }} />
        <g filter={`url(#r${uid})`} stroke={CREAM} strokeLinecap="round" fill="none" strokeOpacity="0.92">
          <path d={poly(e1)} strokeWidth="3" strokeDasharray="9 6 6 7 11 5" />
          <path d={poly(e2)} strokeWidth="3" strokeDasharray="7 8 10 5 6 7" />
          {mid.map((p, i) => <path key={i} d={`M${p.x - 5} ${p.y - 5} L${p.x + 5} ${p.y + 5} M${p.x + 5} ${p.y - 5} L${p.x - 5} ${p.y + 5}`} strokeWidth="2.4" strokeOpacity="0.8" />)}
        </g>
      </svg>
    );
  }
  // 5: a crescent-moon cradle under the centre sticker, cloud puffs under the others
  return (
    <svg width={w} height={h} style={base} aria-hidden data-arcframe="5">
      <defs><Rough id={`r${uid}`} scale={4} freq={0.07} /></defs>
      <g filter={`url(#r${uid})`}>
        {items.filter((it) => Math.abs(it.o) >= 0.55 && Math.abs(it.o) < 3.4).map((it, i) => (
          <g key={i} transform={`translate(${it.x} ${it.y + it.size * 0.48})`} opacity={Math.max(0.3, 0.95 - Math.abs(it.o) * 0.18) * (hold ? 0.7 : 1)}>
            <ellipse cx="0" cy="3" rx={it.size * 0.74} ry={it.size * 0.26} fill={SILVER} stroke={LAV_D} strokeWidth="1.6" />
            <circle cx={-it.size * 0.26} cy="-2" r={it.size * 0.26} fill={CREAM} />
            <circle cx={it.size * 0.04} cy="-8" r={it.size * 0.33} fill={CREAM} />
            <circle cx={it.size * 0.34} cy="-1" r={it.size * 0.24} fill={CREAM} />
          </g>
        ))}
        {centre && (
          <g transform={`translate(${centre.x} ${centre.y + centre.size * 0.5})`}>
            <path d={`M${-centre.size * 0.78} ${-centre.size * 0.12} A${centre.size * 0.8} ${centre.size * 0.7} 0 0 0 ${centre.size * 0.78} ${-centre.size * 0.12} A${centre.size * 0.72} ${centre.size * 0.44} 0 0 1 ${-centre.size * 0.78} ${-centre.size * 0.12} Z`} fill={cancel ? ROSE : hold ? '#f6e4c4' : SILVER} stroke={cancel ? '#b4647c' : LAV_D} strokeWidth="2.2" strokeLinejoin="round" style={{ transition: 'fill 300ms' }} />
            <path d={`M${-centre.size * 0.55} ${centre.size * 0.02} Q0 ${centre.size * 0.26} ${centre.size * 0.55} ${centre.size * 0.02}`} fill="none" stroke={CREAM} strokeWidth="3" strokeLinecap="round" strokeOpacity="0.8" />
          </g>
        )}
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
