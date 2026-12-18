'use client';

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { rng } from '@/lib/meadow/brushPath';
import { SPRITES, spriteUrl, type SpriteName } from '@/lib/brushui/sprites';

/**
 * The polished brush + magic reveals (client 2026-12-18: 「筆の感じがない / 安い」). Instead of thin vector lines they are painted with the kit's
 * real hand-painted brush sprites (public/brushui: halo arcs, ink blots, glyph seals, dry-brush slabs) used as masks, filled with a METALLIC GOLD FOIL
 * (a champagne-to-honey gradient with a fine paper grain) or deep ink. Depth: a soft paper shadow under the picture, a double outline (ink + gold),
 * watercolour-style washes (the blot sprites, translucent) behind the circle, flat gold-leaf flakes instead of dots. Rings are drawn on by a conic
 * sweep (a registered custom property), so they read as one brush turn with a tapered start and a dry tail. A thunk at the end (a small scale
 * settle + an ink ripple). Fewer elements, each richer. DOM / CSS masks only: transform, opacity, mask sweeps; ~30 nodes; reduced motion = final state.
 * Styles: 1 alchemy circle, 3 lotus bloom, 6 ensō seal.
 */
export const FOIL = 'linear-gradient(118deg,#7d4e14 0%,#c98f2e 18%,#f6e2a0 34%,#d9a94b 50%,#a8701c 68%,#f0d48a 84%,#b77f24 100%)';
const GRAIN = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' seed='4'/><feColorMatrix values='0 0 0 0 .3 0 0 0 0 .18 0 0 0 0 .05 0 0 0 .6 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;
const INK = '#20150c';
const INK_FILL = 'linear-gradient(180deg,#2d1d10,#150f09)';
const VERM = '#c93a2b';
const PAD = 0.1;

export const FOIL_CSS = `
@property --sw{syntax:'<angle>';inherits:false;initial-value:0deg}
@media (prefers-reduced-motion: reduce){.cfoil,.cfoil *{animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important}}
@keyframes ft-sweep{from{--sw:0deg}to{--sw:362deg}}
@keyframes ft-in{from{opacity:0;transform:scale(.88) rotate(var(--r0,-30deg))}to{opacity:var(--o,1);transform:rotate(var(--r1,0deg))}}
@keyframes ft-spin{to{transform:rotate(360deg)}}
@keyframes ft-iris{from{clip-path:circle(0% at 50% 50%);transform:rotate(-34deg) scale(.86)}to{clip-path:circle(72% at 50% 50%);transform:none}}
@keyframes ft-irisf{from{clip-path:circle(0% at 50% 50%)}to{clip-path:circle(72% at 50% 50%)}}
@keyframes ft-thunk{0%{transform:scale(1)}40%{transform:scale(1.045)}100%{transform:scale(1)}}
@keyframes ft-ripple{from{transform:scale(.96);opacity:.5}to{transform:scale(1.32);opacity:0}}
@keyframes ft-flake{0%{transform:translate(0,0) rotate(0) scale(.4);opacity:0}20%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--rot)) scale(1);opacity:0}}
@keyframes ft-wash{from{opacity:0;transform:scale(.7) rotate(var(--r0,0deg))}to{opacity:var(--o,.3);transform:scale(1) rotate(var(--r1,0deg))}}
@keyframes ft-petal{from{transform:rotate(var(--a)) scaleY(0);opacity:0}to{transform:rotate(var(--a)) scaleY(1);opacity:1}}
@keyframes ft-stamp{0%{transform:rotate(var(--r)) scale(1.9);opacity:0}55%{opacity:1;transform:rotate(var(--r)) scale(.9)}100%{transform:rotate(var(--r)) scale(1);opacity:1}}
@keyframes ft-bleed{from{transform:scale(.2);opacity:.9}to{transform:scale(1);opacity:.55}}
@keyframes ft-fade{from{opacity:0}to{opacity:1}}
`;

const maskCss = (s: SpriteName): CSSProperties => ({ WebkitMaskImage: `url(${spriteUrl(s)})`, maskImage: `url(${spriteUrl(s)})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat' });

/** a brush sprite as a painted shape: centred at (x, y), `w` wide (height follows the sprite unless `h`), filled with foil / ink / a colour */
export function Paint({ s, x, y, w, h, rot = 0, fill = FOIL, grain = true, style }: { s: SpriteName; x: number; y: number; w: number; h?: number; rot?: number; fill?: string; grain?: boolean; style?: CSSProperties }) {
  const [sw, sh] = SPRITES[s];
  const hh = h ?? (w * sh) / sw;
  return (
    <div aria-hidden style={{ position: 'absolute', left: x - w / 2, top: y - hh / 2, width: w, height: hh, rotate: `${rot}deg`, background: grain ? `${GRAIN}, ${fill}` : fill, backgroundBlendMode: grain ? 'multiply, normal' : undefined, ...maskCss(s), ...style }} />
  );
}

/** a brush ring made of two tapered halo arcs, swept on as one turn */
function BrushRing({ c, r, th = 1, fill = FOIL, delay, dur = 0.6, rot = 0, a = 'halo-0', b = 'halo-1', style }: { c: number; r: number; th?: number; fill?: string; delay: number; dur?: number; rot?: number; a?: SpriteName; b?: SpriteName; style?: CSSProperties }) {
  void th;
  const sz = r * 2; // r = the OUTER radius: the sprite's stroke runs inward from the box edge (~14 % of the box)
  const box = sz * 1.45; // the sweep mask lives on a larger box so the rotated sprites are not clipped
  return (
    <div aria-hidden style={{ position: 'absolute', left: c - box / 2, top: c - box / 2, width: box, height: box, WebkitMaskImage: 'conic-gradient(from -90deg,#000 var(--sw),transparent var(--sw))', maskImage: 'conic-gradient(from -90deg,#000 var(--sw),transparent var(--sw))', animation: `ft-sweep ${dur}s ${delay}s cubic-bezier(.4,.1,.3,1) both`, ...style }}>
      <Paint s={a} x={box / 2} y={box / 2} w={sz} h={sz} rot={rot} fill={fill} />
      <Paint s={b} x={box / 2} y={box / 2} w={sz} h={sz} rot={rot + 185} fill={fill} />
    </div>
  );
}

/** the picture's frame: a clean metallic-foil rim (gradient + grain), swept on like one brush turn, with a hairline ink line either side */
function FoilRim({ c, r, w, delay, dur = 0.55 }: { c: number; r: number; w: number; delay: number; dur?: number }) {
  const ring = `radial-gradient(circle closest-side, transparent calc(100% - ${w}px), #000 calc(100% - ${w}px), #000 calc(100% - 0.5px), transparent 100%)`;
  const sweep = 'conic-gradient(from -90deg,#000 var(--sw),transparent var(--sw))';
  return (
    <>
      <div aria-hidden style={{ position: 'absolute', left: c - r, top: c - r, width: r * 2, height: r * 2, borderRadius: '50%', background: `${GRAIN}, ${FOIL}`, backgroundBlendMode: 'multiply, normal', WebkitMaskImage: `${ring}, ${sweep}`, maskImage: `${ring}, ${sweep}`, WebkitMaskComposite: 'source-in', maskComposite: 'intersect', animation: `ft-sweep ${dur}s ${delay}s cubic-bezier(.4,.1,.3,1) both` }} />
      <span aria-hidden style={{ position: 'absolute', left: c - r - 1.5, top: c - r - 1.5, width: r * 2 + 3, height: r * 2 + 3, borderRadius: '50% 49% 50% 51% / 49% 50% 51% 50%', border: `1.5px solid ${INK}`, opacity: 0, animation: `ft-fade .3s ${delay + dur * 0.8}s both` }} />
      <span aria-hidden style={{ position: 'absolute', left: c - r + w, top: c - r + w, width: (r - w) * 2, height: (r - w) * 2, borderRadius: '50%', border: '1px solid #7d4e14', opacity: 0, animation: `ft-fade .3s ${delay + dur * 0.8}s both` }} />
    </>
  );
}

function Flakes({ c, r, n, seed, delay }: { c: number; r: number; n: number; seed: number; delay: number }) {
  const fl = useMemo(() => { const R = rng(seed * 9 + 2); return Array.from({ length: n }, () => { const a = R() * Math.PI * 2; return { x: c + Math.cos(a) * r, y: c + Math.sin(a) * r, dx: (R() - 0.5) * 36, dy: -30 - R() * 80, rot: `${(R() - 0.5) * 300}deg`, s: 5 + R() * 8, d: R() * 0.5, poly: `polygon(${[0, 1, 2, 3, 4].map((k) => `${50 + Math.cos(k * 1.26 + R()) * (30 + R() * 20)}% ${50 + Math.sin(k * 1.26 + R()) * (30 + R() * 20)}%`).join(',')})` }; }); }, [c, r, n, seed]);
  return (
    <>
      {fl.map((p, i) => (
        <span key={i} aria-hidden style={{ position: 'absolute', left: p.x, top: p.y, width: p.s, height: p.s, ['--dx' as string]: `${p.dx}px`, ['--dy' as string]: `${p.dy}px`, ['--rot' as string]: p.rot, background: `${GRAIN}, ${FOIL}`, backgroundBlendMode: 'multiply, normal', clipPath: p.poly, animation: `ft-flake 1.2s ${delay + p.d}s ease-out both` } as CSSProperties} />
      ))}
    </>
  );
}

function Picture({ src, rp, c, anim, shadow = true }: { src: string; rp: number; c: number; anim: string; shadow?: boolean }) {
  return (
    <>
      {shadow && <span aria-hidden style={{ position: 'absolute', left: c - rp, top: c - rp + 7, width: rp * 2, height: rp * 2, borderRadius: '50%', background: 'rgba(40,25,10,.38)', filter: 'blur(7px)', animation: 'ft-fade .4s .95s both' }} />}
      <div style={{ position: 'absolute', left: c - rp, top: c - rp, width: rp * 2, height: rp * 2, borderRadius: '50%', overflow: 'hidden', background: '#2b2218', animation: anim }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', maxWidth: 'none' }} />
      </div>
      {/* a double outline: a hairline ink ring just outside the picture */}
      <span aria-hidden style={{ position: 'absolute', left: c - rp - 2, top: c - rp - 2, width: rp * 2 + 4, height: rp * 2 + 4, borderRadius: '48% 52% 50% 50% / 50% 49% 51% 50%', border: `1.6px solid ${INK}`, opacity: 0.85, animation: 'ft-fade .3s 1.1s both' }} />
    </>
  );
}

const Wash = ({ c, d, s, col, o, delay, r0 = -20, r1 = 10, k = 1.3 }: { c: number; d: number; s: SpriteName; col: string; o: number; delay: number; r0?: number; r1?: number; k?: number }) => (
  <Paint s={s} x={c} y={c} w={d * k} fill={col} grain={false} style={{ ['--o' as string]: o, ['--r0' as string]: `${r0}deg`, ['--r1' as string]: `${r1}deg`, animation: `ft-wash .8s ${delay}s ease-out both`, opacity: 0 } as CSSProperties} />
);

/** the final thunk: a hairline ink ripple (and the whole card settles) */
const Ripple = ({ c, r, delay, col = INK }: { c: number; r: number; delay: number; col?: string }) => (
  <span aria-hidden style={{ position: 'absolute', left: c - r, top: c - r, width: r * 2, height: r * 2, borderRadius: '50%', border: `2px solid ${col}`, opacity: 0, animation: `ft-ripple .6s ${delay}s ease-out forwards` }} />
);

export function FoilReveal({ fx, cx, cy, d, src, accent = '#D9A94B', from, out = false, seed = 1, Source }: { fx: 1 | 3 | 6; cx: number; cy: number; d: number; src: string; accent?: string; from?: { x: number; y: number }; out?: boolean; seed?: number; Source: (p: { c: number; dx: number; dy: number; seed: number }) => ReactNode }) {
  const S = d * (1 + PAD * 2);
  const c = S / 2;
  const rp = d * 0.42;
  const dx = (from?.x ?? cx) - cx, dy = (from?.y ?? cy) - cy;
  const sv = seed * 3 + fx;
  const petals = useMemo(() => { const R = rng(sv * 5 + 1); const mk = (n: number, off: number, len: number) => Array.from({ length: n }, (_, i) => ({ a: (i / n) * 360 + off + (R() - 0.5) * 5, l: len * (0.92 + R() * 0.16), w: 0.8 + R() * 0.3 })); return { back: mk(13, 0, 0.17), front: mk(13, 360 / 26, 0.13) }; }, [sv]);
  const stamps = useMemo(() => { const R = rng(sv * 3 + 9); return Array.from({ length: 5 }, (_, i) => ({ a: (i / 5) * Math.PI * 2 - Math.PI / 2 + (R() - 0.5) * 0.22, s: 0.9 + R() * 0.3, r: (R() - 0.5) * 50, g: (['glyph-0', 'glyph-1', 'glyph-2'] as SpriteName[])[i % 3], col: i % 2 ? INK : VERM })); }, [sv]);
  const wrap = (children: ReactNode, thunkAt: number) => (
    <div className="cfoil" style={{ position: 'absolute', left: cx - S / 2, top: cy - S / 2, width: S, height: S, pointerEvents: 'none', ...(out ? { opacity: 0, transition: 'opacity .3s ease-in' } : {}) }} data-testid="tapcard-thumb">
      <div style={{ position: 'absolute', inset: 0, animation: `ft-thunk .35s ${thunkAt}s ease-out both` }}>{children}</div>
    </div>
  );
  const Src = <Source c={c} dx={dx} dy={dy} seed={sv} />;

  if (fx === 1) {
    return wrap(
      <>
        {Src}
        <Wash c={c} d={d} s="bloom-0" col={accent} o={0.26} delay={0.15} />
        <Wash c={c} d={d} s="bloom-2" col="#F0D58C" o={0.3} delay={0.25} k={1.05} r0={30} r1={-15} />
        {/* the seal circle (hand-painted glyph sprite): swings in, then turns slowly */}
        <div style={{ position: 'absolute', inset: 0, ['--r0' as string]: '-70deg', ['--o' as string]: 0.92, animation: 'ft-in .7s .25s cubic-bezier(.3,.8,.3,1) both, ft-spin 90s linear 1s infinite' } as CSSProperties}>
          <Paint s="glyph-1" x={c} y={c} w={d * 1.2} h={d * 1.2} fill={INK_FILL} grain={false} style={{ opacity: 0.9 }} />
        </div>
        <Picture src={src} rp={rp} c={c} anim="ft-iris .55s .95s cubic-bezier(.25,.8,.3,1) both" />
        <FoilRim c={c} r={d * 0.5} w={d * 0.075} delay={0.6} dur={0.7} />
        <Ripple c={c} r={d * 0.6} delay={1.2} />
        <Flakes c={c} r={rp} n={12} seed={sv} delay={1.15} />
      </>,
      1.15,
    );
  }

  if (fx === 3) {
    const pd = (l: number, w: number) => `M0 0C${w} ${-l * 0.28} ${w * 0.85} ${-l * 0.82} 0 ${-l}C${-w * 0.85} ${-l * 0.82} ${-w} ${-l * 0.28} 0 0Z`;
    const fid = `pf${sv}`;
    return wrap(
      <>
        {Src}
        <Wash c={c} d={d} s="bloom-1" col={accent} o={0.24} delay={0.15} />
        <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>
          <defs>
            <linearGradient id={`${fid}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f6e2a0" /><stop offset=".5" stopColor="#d9a94b" /><stop offset="1" stopColor="#a8701c" /></linearGradient>
            <linearGradient id={`${fid}c`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff8e0" /><stop offset="1" stopColor="#f2dca0" /></linearGradient>
            <filter id={`${fid}r`} x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="3" result="t" /><feDisplacementMap in="SourceGraphic" in2="t" scale="3.2" /></filter>
          </defs>
          <g filter={`url(#${fid}r)`}>
            {petals.back.map((p, i) => (
              <g key={`b${i}`} transform={`translate(${c} ${c})`}><g style={{ ['--a' as string]: `${p.a}deg`, animation: `ft-petal .55s ${0.25 + i * 0.03}s cubic-bezier(.3,.9,.4,1) both` } as CSSProperties}>
                <path d={pd(d * p.l, d * 0.075 * p.w)} transform={`translate(0 ${-d * 0.4})`} fill={`url(#${fid}g)`} stroke={INK} strokeWidth={1.5} strokeLinejoin="round" />
                <path d={`M0 ${-d * 0.42}Q${d * 0.012} ${-d * 0.5} 0 ${-d * 0.4 - d * p.l * 0.82}`} fill="none" stroke="#7d4e14" strokeWidth={1.1} opacity={0.7} />
              </g></g>
            ))}
            {petals.front.map((p, i) => (
              <g key={`f${i}`} transform={`translate(${c} ${c})`}><g style={{ ['--a' as string]: `${p.a}deg`, animation: `ft-petal .55s ${0.55 + i * 0.03}s cubic-bezier(.3,.9,.4,1) both` } as CSSProperties}>
                <path d={pd(d * p.l, d * 0.06 * p.w)} transform={`translate(0 ${-d * 0.4})`} fill={`url(#${fid}c)`} stroke="#b77f24" strokeWidth={1.3} strokeLinejoin="round" />
                <path d={`M0 ${-d * 0.42}L0 ${-d * 0.4 - d * p.l * 0.55}`} stroke={accent} strokeWidth={2.4} strokeLinecap="round" opacity={0.85} />
              </g></g>
            ))}
          </g>
        </svg>
        <Picture src={src} rp={rp} c={c} anim="ft-iris .55s .85s cubic-bezier(.25,.8,.3,1) both" />
        <FoilRim c={c} r={d * 0.5} w={d * 0.075} delay={0.85} dur={0.55} />
        <Ripple c={c} r={d * 0.6} delay={1.1} />
        <Flakes c={c} r={rp} n={12} seed={sv} delay={1.05} />
      </>,
      1.05,
    );
  }

  // 6: ensō seal
  return wrap(
    <>
      {Src}
      <Wash c={c} d={d} s="bloom-3" col="#F0D58C" o={0.32} delay={0.1} k={1.1} />
      {/* ink bleed where the brush lands */}
      <Paint s="bloom-0" x={c - d * 0.36} y={c - d * 0.42} w={d * 0.2} fill={INK_FILL} grain={false} style={{ opacity: 0, animation: 'ft-bleed .5s .15s ease-out both' }} />
      <BrushRing c={c} r={d * 0.59} delay={0.18} dur={0.42} rot={-50} fill={INK_FILL} b="halo-0" style={{ opacity: 0.96 }} />
      <BrushRing c={c} r={d * 0.575} delay={0.26} dur={0.4} rot={40} fill={INK_FILL} a="halo-1" b="halo-1" style={{ opacity: 0.5 }} />
      {stamps.map((p, i) => (
        <Paint key={i} s={p.g} x={c + Math.cos(p.a) * d * 0.565} y={c + Math.sin(p.a) * d * 0.565} w={d * 0.12 * p.s} h={d * 0.12 * p.s} fill={p.col} grain={false} style={{ ['--r' as string]: `${p.r}deg`, opacity: 0, animation: `ft-stamp .26s ${0.55 + i * 0.07}s cubic-bezier(.3,1.2,.5,1) both` } as CSSProperties} />
      ))}
      <Picture src={src} rp={rp} c={c} anim="ft-irisf .42s 1.0s cubic-bezier(.25,.8,.3,1) both" />
      <FoilRim c={c} r={d * 0.5} w={d * 0.075} delay={1.0} dur={0.45} />
      <Ripple c={c} r={d * 0.6} delay={1.15} />
      <Flakes c={c} r={rp} n={10} seed={sv} delay={1.2} />
    </>,
    1.1,
  );
}
