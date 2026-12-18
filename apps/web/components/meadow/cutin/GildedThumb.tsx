'use client';

import { useMemo, type CSSProperties } from 'react';
import { ringPath, rng } from '@/lib/meadow/brushPath';

/**
 * The tap card's round thumbnail with a hand-painted gilded frame (client 2026-12-18, replaces the plain cream ring): layered gold brush rings
 * (a dark honey base, a lighter stroke, a champagne highlight in dry-brush dashes, a thin rope of ticks), thin ink outlines inside and out,
 * a ring in the friend's tree accent just inside the picture, paper petals round the outside. Every ring is a CLOSED path (no loose stroke
 * end). The appear: the card pops from the friend with an overshoot, the rings are drawn on, the picture wipes in with a circle reveal while a
 * pale paper-white brush stroke sweeps across it, dozens of flat gold / silver dabs burst out and settle round the frame (twinkling by
 * scale / alpha), a few petals in the accent colour fly out and fall. Plain DOM / SVG / CSS (about 60 small nodes, only transform / opacity
 * animate), normal alpha blending, no glow.
 */
const PAD = 0.1;
const GOLD = { base: '#B77F24', mid: '#D9A94B', light: '#F0D58C', hi: '#FFF3C8' };
const INK = '#3a2410';

export const GILD_CSS = `
@keyframes gt-pop{0%{transform:translate(var(--fx),var(--fy)) scale(.12) rotate(-16deg);opacity:0}38%{opacity:1}58%{transform:translate(0,0) scale(1.1) rotate(2.5deg)}78%{transform:scale(.97) rotate(-.8deg)}100%{transform:none;opacity:1}}
@keyframes gt-reveal{from{clip-path:circle(0% at 50% 50%)}to{clip-path:circle(72% at 50% 50%)}}
@keyframes gt-sweep{from{transform:translateX(-135%) skewX(-18deg)}to{transform:translateX(135%) skewX(-18deg)}}
@keyframes gt-draw{from{stroke-dashoffset:var(--len)}to{stroke-dashoffset:0}}
@keyframes gt-petal{0%{transform:rotate(var(--rot)) translateY(0) scale(0)}60%{transform:rotate(var(--rot)) translateY(0) scale(1.25)}100%{transform:rotate(var(--rot)) translateY(0) scale(1)}}
@keyframes gt-burst{0%{transform:translate(0,0) scale(0)}30%{transform:translate(var(--bx),var(--by)) scale(1)}100%{transform:translate(var(--ex),var(--ey)) scale(.85)}}
@keyframes gt-tw{0%,100%{transform:scale(.5) rotate(0);opacity:.15}50%{transform:scale(1) rotate(28deg);opacity:1}}
@keyframes gt-conf{0%{transform:translate(0,0) rotate(0) scale(0);opacity:0}15%{opacity:1;transform:translate(calc(var(--cx)*.35),calc(var(--cy)*.35)) rotate(120deg) scale(1)}70%{opacity:1}100%{transform:translate(var(--cx),calc(var(--cy) + 90px)) rotate(var(--cr)) scale(.9);opacity:0}}
`;

const leaf = 'M0 0 C7 -6 8 -17 0 -26 C-8 -17 -7 -6 0 0Z';

export function GildedThumb({ cx, cy, d, src, accent = '#E8C468', from, out = false, seed = 1 }: { cx: number; cy: number; d: number; src: string; accent?: string; from?: { x: number; y: number }; out?: boolean; seed?: number }) {
  const S = d * (1 + PAD * 2);
  const c = S / 2;
  const r0 = d / 2;
  const rim = d * 0.07;
  const rr = r0 + rim / 2;
  const circ = (r: number) => Math.round(2 * Math.PI * r) + 4;
  const paths = useMemo(
    () => ({
      base: ringPath(c, c, rr, seed * 5 + 1, 0.01),
      mid: ringPath(c, c, rr - rim * 0.06, seed * 5 + 2, 0.012),
      light: ringPath(c, c, rr - rim * 0.2, seed * 5 + 3, 0.012),
      rope: ringPath(c, c, rr + rim * 0.2, seed * 5 + 4, 0.006),
      outerInk: ringPath(c, c, r0 + rim + 1, seed * 5 + 5, 0.006),
      innerInk: ringPath(c, c, r0 + 1, seed * 5 + 6, 0.004),
      accent: ringPath(c, c, r0 - 4, seed * 5 + 7, 0.004),
    }),
    [c, rr, rim, r0, seed],
  );
  const parts = useMemo(() => {
    const R = rng(seed * 101 + 3);
    const petals = Array.from({ length: 10 }, (_, i) => ({ a: (i / 10) * 360 + R() * 8, k: i % 3, s: 0.75 + R() * 0.5 }));
    const dabs = Array.from({ length: 34 }, (_, i) => {
      const a = (i / 34) * Math.PI * 2 + R() * 0.3;
      const rb = S * (0.62 + R() * 0.2), re = r0 + rim + 8 + R() * 14;
      return { bx: Math.cos(a) * rb, by: Math.sin(a) * rb, ex: Math.cos(a + 0.5) * re, ey: Math.sin(a + 0.5) * re, s: 3 + R() * 5, rot: R() * 180, d: R() * 0.25, t: 1.2 + R() * 1.1, col: ['#fff', '#e9eef7', '#f6e3a4', '#fff'][i % 4] };
    });
    const conf = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2 + R();
      return { cx: Math.cos(a) * S * (0.5 + R() * 0.25), cy: Math.sin(a) * S * (0.4 + R() * 0.2) - 20, cr: (R() - 0.5) * 900, s: 8 + R() * 8, col: i % 2 ? accent : '#F0D58C', d: 0.18 + R() * 0.2 };
    });
    return { petals, dabs, conf };
  }, [seed, S, r0, rim, accent]);
  const pc = [GOLD.mid, accent, '#fff6e6'];
  const draw = (len: number, delay: number): CSSProperties => ({ ['--len' as string]: len, strokeDasharray: len, animation: `gt-draw .55s ${delay}s cubic-bezier(.3,.6,.3,1) both` } as CSSProperties);
  return (
    <div
      key={`${src}${seed}`}
      style={{ position: 'absolute', left: cx - S / 2, top: cy - S / 2, width: S, height: S, pointerEvents: 'none', animation: from ? 'gt-pop .72s cubic-bezier(.25,.9,.3,1) both' : 'gt-pop .6s cubic-bezier(.25,.9,.3,1) both', ...({ ['--fx']: `${(from?.x ?? cx) - cx}px`, ['--fy']: `${(from?.y ?? cy) - cy}px` } as CSSProperties), ...(out ? { opacity: 0, transition: 'opacity .3s ease-in', animation: 'none' } : {}) }}
      data-testid="tapcard-thumb"
    >
      {/* the picture, wiped in by a growing circle, a pale brush stroke sweeping across it once */}
      <div style={{ position: 'absolute', left: c - r0, top: c - r0, width: d, height: d, borderRadius: '50%', overflow: 'hidden', animation: 'gt-reveal .5s .1s ease-out both', background: '#2b2218' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', maxWidth: 'none' }} />
        <span style={{ position: 'absolute', top: '-10%', bottom: '-10%', left: 0, width: '46%', background: 'linear-gradient(90deg, #fff8e000, #fff8e0cc 45%, #fff8e0ee 60%, #fff8e000)', animation: 'gt-sweep .5s .32s ease-in-out both' }} />
      </div>
      <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>
        <path d={paths.accent} fill="none" stroke={accent} strokeWidth={3} opacity={0.9} style={draw(circ(r0 - 4), 0.2)} />
        <path d={paths.base} fill="none" stroke={GOLD.base} strokeWidth={rim} strokeLinecap="round" style={draw(circ(rr), 0.05)} />
        <path d={paths.mid} fill="none" stroke={GOLD.mid} strokeWidth={rim * 0.72} strokeLinecap="round" style={draw(circ(rr), 0.12)} />
        <path d={paths.light} fill="none" stroke={GOLD.light} strokeWidth={rim * 0.3} strokeLinecap="round" strokeDasharray="34 8 14 6 52 10" opacity={0.95} />
        <path d={paths.rope} fill="none" stroke="#7a4f14" strokeWidth={1.6} strokeLinecap="round" strokeDasharray="1.5 7" opacity={0.7} />
        <path d={paths.outerInk} fill="none" stroke={INK} strokeWidth={2} opacity={0.85} style={draw(circ(r0 + rim), 0.3)} />
        <path d={paths.innerInk} fill="none" stroke={INK} strokeWidth={1.6} opacity={0.8} />
        {/* paper petals round the outside */}
        {parts.petals.map((p, i) => (
          <g key={i} transform={`translate(${c} ${c})`}>
            <g style={{ ['--rot' as string]: `${p.a}deg`, transformOrigin: '0 0', animation: `gt-petal .45s ${0.28 + i * 0.03}s cubic-bezier(.3,1.5,.5,1) both` } as CSSProperties}>
              <path d={leaf} transform={`translate(0 ${-(r0 + rim + 1)}) scale(${p.s * (d / 300 + 0.4)})`} fill={pc[p.k]} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
            </g>
          </g>
        ))}
      </svg>
      {/* a burst of flat gold / silver dabs: out, then settled round the frame, twinkling by scale and alpha */}
      {parts.dabs.map((p, i) => (
        <span key={i} aria-hidden style={{ position: 'absolute', left: c, top: c, width: 0, height: 0, ['--bx' as string]: `${p.bx}px`, ['--by' as string]: `${p.by}px`, ['--ex' as string]: `${p.ex}px`, ['--ey' as string]: `${p.ey}px`, animation: `gt-burst .85s ${0.1 + p.d}s cubic-bezier(.2,.8,.3,1) both` } as CSSProperties}>
          <span style={{ position: 'absolute', width: p.s * 2.4, height: p.s, left: -p.s * 1.2, top: -p.s / 2, borderRadius: '60% 40% 55% 45%', background: p.col, rotate: `${p.rot}deg`, animation: `gt-tw ${p.t}s ${1 + p.d}s ease-in-out infinite` }} />
        </span>
      ))}
      {/* petals in the accent colour fly out and fall */}
      {parts.conf.map((p, i) => (
        <span key={`c${i}`} aria-hidden style={{ position: 'absolute', left: c, top: c, width: p.s, height: p.s * 1.5, marginLeft: -p.s / 2, borderRadius: '70% 30% 70% 30%', background: p.col, border: `1px solid ${INK}66`, ['--cx' as string]: `${p.cx}px`, ['--cy' as string]: `${p.cy}px`, ['--cr' as string]: `${p.cr}deg`, animation: `gt-conf 1.35s ${p.d}s cubic-bezier(.2,.7,.4,1) both` } as CSSProperties} />
      ))}
    </div>
  );
}
