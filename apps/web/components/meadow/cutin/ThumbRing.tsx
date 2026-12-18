'use client';

import { useMemo, type CSSProperties } from 'react';

export const THUMB_CSS = `
@keyframes cg-tw{0%,100%{transform:scale(.4) rotate(0);opacity:0}45%{transform:scale(1) rotate(25deg);opacity:.95}}
@keyframes cg-pop{0%{transform:translate(-50%,-50%) scale(.2);opacity:0}60%{transform:translate(-50%,-50%) scale(1.08);opacity:1}100%{transform:translate(-50%,-50%) scale(1);opacity:1}}
@keyframes cg-fly{0%{transform:translate(calc(-50% + var(--fx)),calc(-50% + var(--fy))) scale(.2);opacity:0}35%{opacity:1}75%{transform:translate(-50%,-50%) scale(1.08)}100%{transform:translate(-50%,-50%) scale(1);opacity:1}}
@keyframes cg-draw{from{stroke-dashoffset:var(--len)}to{stroke-dashoffset:0}}
`;
const THUMB_SRC = '/planets/cast/ebi/art.webp';

function rnd(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** dozens of tiny flat white / silver brush dabs, twinkling by scale and alpha only (normal blending, no glow) */
export function BrushDabs({ cx, cy, r, n = 26, seed = 7 }: { cx: number; cy: number; r: number; n?: number; seed?: number }) {
  const dabs = useMemo(() => {
    const R = rnd(seed);
    return Array.from({ length: n }, () => {
      const a = R() * Math.PI * 2;
      const rr = r * (0.9 + R() * 0.55);
      return { x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr, s: 3 + R() * 5, rot: R() * 180, d: R() * 1.6, t: 1.1 + R() * 0.9, c: R() > 0.5 ? '#ffffff' : '#dfe6f2' };
    });
  }, [cx, cy, r, n, seed]);
  return (
    <>
      {dabs.map((d, i) => (
        <span key={i} aria-hidden style={{ position: 'absolute', left: d.x, top: d.y, width: d.s * 2.4, height: d.s, marginLeft: -d.s * 1.2, marginTop: -d.s / 2, borderRadius: '60% 40% 55% 45%', background: d.c, rotate: `${d.rot}deg`, animation: `cg-tw ${d.t}s ${d.d}s ease-in-out infinite`, pointerEvents: 'none' }} />
      ))}
    </>
  );
}

/** the round work thumbnail in a hand-painted brush ring (an uneven stroke, drawn on; no glow) */
export function ThumbRing({ cx, cy, d, src = THUMB_SRC, from, out = false }: { cx: number; cy: number; d: number; src?: string; from?: { x: number; y: number }; out?: boolean }) {
  const ring = d + 14;
  return (
    <div style={{ position: 'absolute', left: cx, top: cy, width: ring, height: ring, animation: from ? 'cg-fly .55s .05s cubic-bezier(.2,1.2,.4,1) both' : 'cg-pop .45s .1s cubic-bezier(.2,1.5,.4,1) both', pointerEvents: 'none', ...(from ? { ['--fx' as string]: `${from.x - cx}px`, ['--fy' as string]: `${from.y - cy}px` } : {}), ...(out ? { opacity: 0, transition: 'opacity .3s ease-in', animation: 'none', transform: 'translate(-50%,-50%)' } : {}) }} data-testid="cutin-thumb">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" style={{ position: 'absolute', inset: 7, width: d, height: d, borderRadius: '50%', objectFit: 'cover' }} />
      <svg viewBox="0 0 100 100" width={ring} height={ring} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>
        <path d="M50 3.5 C77 2 97.5 23 96.5 51 C95.5 78 74 97.5 47 96 C21 94.5 3 73 4.5 47 C6 22 26 5 52 4.2" fill="none" stroke="#fff6e6" strokeWidth="6.5" strokeLinecap="round" style={{ ['--len' as string]: 330, strokeDasharray: 330, animation: 'cg-draw .5s .12s ease-out both' } as CSSProperties} />
        <path d="M49 7.5 C73 6.5 92.5 25 91.5 50 C90.5 74 71 92 47 91 C24 90 8.5 71 9.5 48" fill="none" stroke="#d99a4e" strokeWidth="2.6" strokeLinecap="round" opacity=".85" style={{ ['--len' as string]: 300, strokeDasharray: 300, animation: 'cg-draw .5s .2s ease-out both' } as CSSProperties} />
      </svg>
    </div>
  );
}

