'use client';

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { ensoSegments, ringPath, rng } from '@/lib/meadow/brushPath';
import { SPRITES, spriteUrl, type SpriteName } from '@/lib/brushui/sprites';

/**
 * The brush + magic card reveals, third pass (client 2026-12-18: 「金の太い輪が安い / 葉っぱは筆で描いた感じに / 習字は細く / 線でスパッと切れる」).
 * Restraint and painted softness: NO heavy gold band. The picture sits on a deckled, watercolour-soft edge (a displaced, feathered mask: never a perfect
 * circle or a straight cut), with only a thin irregular ink line round it and a barely-there gold dry-brush wash on one side; gold is an accent (a few flat
 * leaf flakes, the edge wash). Petals are painted: translucent pigment with tonal variation, brush streaks inside, soft watercolour edges (a turbulence
 * filter + a soft blur), multiplied so overlaps deepen like wet washes. The ensō is thin: a hairline entry, a controlled body, a long dry tail, bristle gaps
 * and ink density variation, drawn on segment by segment. Every reveal uses ragged ink-blot masks (the kit's blot sprites, expanding with their own jagged
 * edge) or soft feathered masks; the exit dissolves the same way (the blot shrinks, the rest fades with a little blur). DOM / SVG / CSS only,
 * normal blending (multiply for washes), no glow. Styles: 1 alchemy circle, 3 lotus bloom, 6 ensō seal. Reduced motion = final state.
 */
export const FOIL = 'linear-gradient(118deg,#7d4e14 0%,#c98f2e 18%,#f6e2a0 34%,#d9a94b 50%,#a8701c 68%,#f0d48a 84%,#b77f24 100%)';
const GRAIN = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' seed='4'/><feColorMatrix values='0 0 0 0 .3 0 0 0 0 .18 0 0 0 0 .05 0 0 0 .6 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;
const INK = '#20150c';
const INK_FILL = 'linear-gradient(180deg,#2d1d10,#150f09)';
const VERM = '#c93a2b';
const PAD = 0.1;

export const FOIL_CSS = `
@property --sw{syntax:'<angle>';inherits:false;initial-value:0deg}
@property --tp{syntax:'<percentage>';inherits:false;initial-value:-30%}
@media (prefers-reduced-motion: reduce){.cfoil,.cfoil *{animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important}}
@keyframes ft-in{from{opacity:0;transform:scale(.88) rotate(var(--r0,-30deg))}to{opacity:var(--o,1);transform:rotate(var(--r1,0deg))}}
@keyframes ft-spin{to{transform:rotate(360deg)}}
@keyframes ft-blot{from{-webkit-mask-size:2% 2%,100% 100%;mask-size:2% 2%,100% 100%;transform:rotate(-12deg) scale(.94)}to{-webkit-mask-size:250% 250%,100% 100%;mask-size:250% 250%,100% 100%;transform:none}}
@keyframes ft-unblot{from{-webkit-mask-size:250% 250%,100% 100%;mask-size:250% 250%,100% 100%}to{-webkit-mask-size:2% 2%,100% 100%;mask-size:2% 2%,100% 100%}}
@keyframes ft-out{to{opacity:0;transform:scale(1.05);filter:blur(2.5px)}}
@keyframes ft-thunk{0%{transform:scale(1)}40%{transform:scale(1.03)}100%{transform:scale(1)}}
@keyframes ft-ripple{from{transform:scale(.97);opacity:.32}to{transform:scale(1.3);opacity:0}}
@keyframes ft-flake{0%{transform:translate(0,0) rotate(0) scale(.4);opacity:0}20%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--rot)) scale(1);opacity:0}}
@keyframes ft-wash{from{opacity:0;transform:scale(.7) rotate(var(--r0,0deg))}to{opacity:var(--o,.3);transform:scale(1) rotate(var(--r1,0deg))}}
@keyframes ft-petal{0%{transform:rotate(calc(var(--a) - 14deg)) scaleY(0);opacity:0}60%{opacity:1}100%{transform:rotate(var(--a)) scaleY(1);opacity:1}}
@keyframes ft-stamp{0%{transform:rotate(var(--r)) scale(1.7);opacity:0}55%{opacity:.9;transform:rotate(var(--r)) scale(.93)}100%{transform:rotate(var(--r)) scale(1);opacity:.88}}
@keyframes ft-bleed{from{transform:scale(.2);opacity:.8}to{transform:scale(1);opacity:.4}}
@keyframes ft-fade{from{opacity:0}to{opacity:var(--o,1)}}
@keyframes ft-seg{from{opacity:0}to{opacity:var(--o,.9)}}
@keyframes ft-draw{from{stroke-dashoffset:var(--len)}to{stroke-dashoffset:0}}
.cfoil.out{animation:ft-out .5s ease-in forwards}
.cfoil.out .pic-in{animation:ft-unblot .45s ease-in forwards!important}
`;

const maskCss = (s: SpriteName): CSSProperties => ({ WebkitMaskImage: `url(${spriteUrl(s)})`, maskImage: `url(${spriteUrl(s)})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat' });

/** a brush sprite as a painted shape (foil / ink / colour) */
export function Paint({ s, x, y, w, h, rot = 0, fill = FOIL, grain = true, style }: { s: SpriteName; x: number; y: number; w: number; h?: number; rot?: number; fill?: string; grain?: boolean; style?: CSSProperties }) {
  const [sw, sh] = SPRITES[s];
  const hh = h ?? (w * sh) / sw;
  return <div aria-hidden style={{ position: 'absolute', left: x - w / 2, top: y - hh / 2, width: w, height: hh, rotate: `${rot}deg`, background: grain ? `${GRAIN}, ${fill}` : fill, backgroundBlendMode: grain ? 'multiply, normal' : undefined, ...maskCss(s), ...style }} />;
}

const mix = (a: string, b: string, t: number) => {
  const h = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const A = h(a), B = h(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const okHex = (x: string) => (/^#[0-9a-f]{6}$/i.test(x) ? x : '#D9A94B');

/** flat gold-leaf flakes drifting up (a few: gold as an accent) */
function Flakes({ c, r, n, seed, delay }: { c: number; r: number; n: number; seed: number; delay: number }) {
  const fl = useMemo(() => { const R = rng(seed * 9 + 2); return Array.from({ length: n }, () => { const a = R() * Math.PI * 2; return { x: c + Math.cos(a) * r, y: c + Math.sin(a) * r, dx: (R() - 0.5) * 36, dy: -30 - R() * 80, rot: `${(R() - 0.5) * 300}deg`, s: 4 + R() * 7, d: R() * 0.5, poly: `polygon(${[0, 1, 2, 3, 4].map((k) => `${50 + Math.cos(k * 1.26 + R()) * (28 + R() * 22)}% ${50 + Math.sin(k * 1.26 + R()) * (28 + R() * 22)}%`).join(',')})` }; }); }, [c, r, n, seed]);
  return (
    <>
      {fl.map((p, i) => (
        <span key={i} aria-hidden style={{ position: 'absolute', left: p.x, top: p.y, width: p.s, height: p.s, ['--dx' as string]: `${p.dx}px`, ['--dy' as string]: `${p.dy}px`, ['--rot' as string]: p.rot, background: `${GRAIN}, ${FOIL}`, backgroundBlendMode: 'multiply, normal', clipPath: p.poly, animation: `ft-flake 1.2s ${delay + p.d}s ease-out both` } as CSSProperties} />
      ))}
    </>
  );
}

/** the shared SVG filters of one reveal (ids unique per instance): a deckle for edges, a watercolour softening for petals / washes */
function Defs({ id }: { id: string }) {
  return (
    <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <filter id={`${id}d`} x="-12%" y="-12%" width="124%" height="124%"><feTurbulence type="fractalNoise" baseFrequency=".045 .06" numOctaves="3" seed="2" result="t" /><feDisplacementMap in="SourceGraphic" in2="t" scale="7" xChannelSelector="R" yChannelSelector="G" /></filter>
        <filter id={`${id}w`} x="-15%" y="-15%" width="130%" height="130%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="6" result="t" /><feDisplacementMap in="SourceGraphic" in2="t" scale="6" result="m" /><feGaussianBlur in="m" stdDeviation=".9" /></filter>
        <filter id={`${id}i`} x="-8%" y="-8%" width="116%" height="116%"><feTurbulence type="fractalNoise" baseFrequency=".07" numOctaves="2" seed="9" result="t" /><feDisplacementMap in="SourceGraphic" in2="t" scale="3" /></filter>
      </defs>
    </svg>
  );
}

/** the picture: a feathered, deckled edge (soft mask + displacement), revealed by an expanding ink blot with its own ragged edge */
function Picture({ src, rp, c, id, delay, blot = 'bloom-0' }: { src: string; rp: number; c: number; id: string; delay: number; blot?: SpriteName }) {
  const soft = 'radial-gradient(closest-side, #000 calc(100% - 9px), transparent 100%)';
  return (
    <>
      <span aria-hidden style={{ position: 'absolute', left: c - rp * 0.96, top: c - rp * 0.96 + 8, width: rp * 1.92, height: rp * 1.92, borderRadius: '50%', background: 'rgba(40,25,10,.3)', filter: 'blur(9px)', animation: `ft-fade .5s ${delay + 0.1}s both` }} />
      <div style={{ position: 'absolute', left: c - rp, top: c - rp, width: rp * 2, height: rp * 2, filter: `url(#${id}d)` }}>
        <div className="pic-in" style={{ position: 'absolute', inset: 0, WebkitMaskImage: `url(${spriteUrl(blot)}), ${soft}`, maskImage: `url(${spriteUrl(blot)}), ${soft}`, WebkitMaskRepeat: 'no-repeat, no-repeat', maskRepeat: 'no-repeat, no-repeat', WebkitMaskPosition: 'center, center', maskPosition: 'center, center', WebkitMaskComposite: 'source-in', maskComposite: 'intersect', WebkitMaskSize: '250% 250%, 100% 100%', maskSize: '250% 250%, 100% 100%', animation: `ft-blot .75s ${delay}s cubic-bezier(.25,.7,.3,1) both` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', maxWidth: 'none' }} />
        </div>
      </div>
    </>
  );
}

/** a thin, irregular hand-drawn ink line round the picture (a broken pair of strokes), plus a faint gold dry-brush wash on ONE side */
function InkRim({ id, c, r, seed, delay, gold = true }: { id: string; c: number; r: number; seed: number; delay: number; gold?: boolean }) {
  const p = useMemo(() => ({ a: ringPath(c, c, r + 1, seed + 1, 0.014, 36), b: ringPath(c, c, r + 3.5, seed + 2, 0.02, 30) }), [c, r, seed]);
  const L = Math.round(2 * Math.PI * r) + 8;
  const ang = 2.35;
  return (
    <>
      <svg width={c * 2} height={c * 2} viewBox={`0 0 ${c * 2} ${c * 2}`} style={{ position: 'absolute', inset: 0, overflow: 'visible', filter: `url(#${id}i)` }} aria-hidden>
        <path d={p.a} fill="none" stroke={INK} strokeWidth={1.5} strokeLinecap="round" opacity={0.78} strokeDasharray={`${L * 0.62} ${L * 0.03} ${L * 0.3} ${L}`} style={{ ['--len' as string]: L, animation: `ft-draw .8s ${delay}s cubic-bezier(.35,.1,.3,1) both` } as CSSProperties} />
        <path d={p.b} fill="none" stroke={INK} strokeWidth={0.9} strokeLinecap="round" opacity={0.45} strokeDasharray={`${L * 0.34} ${L * 0.05} ${L * 0.22} ${L * 0.06} ${L * 0.2} ${L}`} style={{ ['--len' as string]: L, animation: `ft-draw .9s ${delay + 0.1}s cubic-bezier(.35,.1,.3,1) both` } as CSSProperties} />
      </svg>
      {gold && <Paint s="dry-2" x={c + Math.cos(ang) * (r + 2)} y={c + Math.sin(ang) * (r + 2)} w={r * 1.05} rot={(ang * 180) / Math.PI + 90} style={{ opacity: 0, ['--o' as string]: 0.5, animation: `ft-fade .6s ${delay + 0.5}s both` } as CSSProperties} />}
    </>
  );
}

const Wash = ({ c, d, s, col, o, delay, r0 = -20, r1 = 10, k = 1.3 }: { c: number; d: number; s: SpriteName; col: string; o: number; delay: number; r0?: number; r1?: number; k?: number }) => (
  <Paint s={s} x={c} y={c} w={d * k} fill={col} grain={false} style={{ ['--o' as string]: o, ['--r0' as string]: `${r0}deg`, ['--r1' as string]: `${r1}deg`, animation: `ft-wash .9s ${delay}s ease-out both`, opacity: 0, mixBlendMode: 'multiply' } as CSSProperties} />
);

/** the final thunk: a faint ink ripple, hand-wobbled, not a perfect circle */
function Ripple({ id, c, r, delay, seed }: { id: string; c: number; r: number; delay: number; seed: number }) {
  const d = useMemo(() => ringPath(c, c, r, seed + 11, 0.03, 24), [c, r, seed]);
  return (
    <svg width={c * 2} height={c * 2} viewBox={`0 0 ${c * 2} ${c * 2}`} style={{ position: 'absolute', inset: 0, overflow: 'visible', filter: `url(#${id}i)` }} aria-hidden>
      <path d={d} fill="none" stroke={INK} strokeWidth={1.4} style={{ transformOrigin: `${c}px ${c}px`, opacity: 0, animation: `ft-ripple .7s ${delay}s ease-out forwards` }} />
    </svg>
  );
}

export function FoilReveal({ fx, cx, cy, d, src, accent = '#D9A94B', from, out = false, seed = 1, Source }: { fx: 1 | 3 | 6; cx: number; cy: number; d: number; src: string; accent?: string; from?: { x: number; y: number }; out?: boolean; seed?: number; Source: (p: { c: number; dx: number; dy: number; seed: number }) => ReactNode }) {
  const S = d * (1 + PAD * 2);
  const c = S / 2;
  const rp = d * 0.45;
  const dx = (from?.x ?? cx) - cx, dy = (from?.y ?? cy) - cy;
  const sv = seed * 3 + fx;
  const id = `fr${sv}x${Math.round(d)}`;
  const acc = okHex(accent);
  const petals = useMemo(() => {
    const R = rng(sv * 5 + 1);
    const cols = [mix(acc, '#F2B9A8', 0.5), mix('#E8C468', '#F6D9B8', 0.4), mix(acc, '#FFF0D0', 0.55), '#EFC9C0'];
    const mk = (n: number, off: number, len: number, pale: boolean) => Array.from({ length: n }, (_, i) => ({ a: (i / n) * 360 + off + (R() - 0.5) * 7, l: len * (0.88 + R() * 0.24), w: 0.75 + R() * 0.4, col: pale ? mix(cols[(i + 1) % 4], '#FFF6E4', 0.45) : cols[i % 4], dl: R() * 0.06, sk: (R() - 0.5) * 0.06, o: 0.5 + R() * 0.28 }));
    return { back: mk(13, 0, 0.19, false), front: mk(13, 360 / 26, 0.145, true) };
  }, [sv, acc]);
  const enso = useMemo(() => ensoSegments(c, c, d * 0.545, sv, d * 0.03, { a0: -2.3, n: 72 }), [c, d, sv]);
  const gaps = useMemo(() => { const R = rng(sv * 7 + 3); return Array.from({ length: 7 }, (_, i) => ({ r: d * 0.545 + (i - 3) * d * 0.0075 + (R() - 0.5) * 2, w: 0.7 + R() * 1.1, da: `${8 + R() * 26} ${4 + R() * 16} ${14 + R() * 30} ${5 + R() * 18}` })); }, [sv, d]);
  const stamps = useMemo(() => { const R = rng(sv * 3 + 9); return Array.from({ length: 4 }, (_, i) => ({ a: (i / 4) * Math.PI * 2 - 0.9 + (R() - 0.5) * 0.5, s: 0.8 + R() * 0.3, r: (R() - 0.5) * 60, g: (['glyph-0', 'glyph-1', 'glyph-2'] as SpriteName[])[i % 3], col: i % 2 ? INK : VERM })); }, [sv]);
  const wrap = (children: ReactNode, thunkAt: number) => (
    <div className={`cfoil${out ? ' out' : ''}`} style={{ position: 'absolute', left: cx - S / 2, top: cy - S / 2, width: S, height: S, pointerEvents: 'none' }} data-testid="tapcard-thumb">
      <Defs id={id} />
      <div style={{ position: 'absolute', inset: 0, animation: `ft-thunk .35s ${thunkAt}s ease-out both` }}>{children}</div>
    </div>
  );
  const Src = <Source c={c} dx={dx} dy={dy} seed={sv} />;

  if (fx === 1) {
    return wrap(
      <>
        {Src}
        <Wash c={c} d={d} s="bloom-0" col={mix(acc, '#E8C468', 0.5)} o={0.3} delay={0.15} />
        <Wash c={c} d={d} s="bloom-2" col="#F0D58C" o={0.34} delay={0.25} k={1.05} r0={30} r1={-15} />
        <div style={{ position: 'absolute', inset: 0, ['--r0' as string]: '-70deg', ['--o' as string]: 0.8, animation: 'ft-in .8s .25s cubic-bezier(.3,.8,.3,1) both, ft-spin 90s linear 1s infinite', filter: `url(#${id}i)` } as CSSProperties}>
          <Paint s="glyph-1" x={c} y={c} w={d * 1.2} h={d * 1.2} fill={INK_FILL} grain={false} style={{ opacity: 0.88 }} />
        </div>
        <Picture src={src} rp={rp} c={c} id={id} delay={0.95} blot="bloom-0" />
        <InkRim id={id} c={c} r={rp} seed={sv} delay={1.05} />
        <Ripple id={id} c={c} r={d * 0.6} delay={1.25} seed={sv} />
        <Flakes c={c} r={rp} n={9} seed={sv} delay={1.2} />
      </>,
      1.2,
    );
  }

  if (fx === 3) {
    const pd = (l: number, w: number, sk: number) => `M0 0C${w} ${-l * 0.26} ${w * 0.9 + sk * l} ${-l * 0.8} ${sk * l * 0.5} ${-l}C${-w * 0.8} ${-l * 0.8} ${-w * 1.05} ${-l * 0.28} 0 0Z`;
    return wrap(
      <>
        {Src}
        <Wash c={c} d={d} s="bloom-1" col={mix(acc, '#F0D58C', 0.4)} o={0.26} delay={0.15} />
        <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>
          <defs>
            {[...petals.back, ...petals.front].map((p, i) => (
              <radialGradient key={i} id={`${id}g${i}`} cx=".5" cy=".85" r=".95"><stop offset="0" stopColor={mix(p.col, '#7d4e14', 0.28)} stopOpacity=".85" /><stop offset=".6" stopColor={p.col} stopOpacity=".7" /><stop offset="1" stopColor={mix(p.col, '#ffffff', 0.4)} stopOpacity=".32" /></radialGradient>
            ))}
          </defs>
          <g filter={`url(#${id}w)`}>
            {[...petals.back.map((p) => ({ p, back: true })), ...petals.front.map((p) => ({ p, back: false }))].map(({ p, back }, i) => {
              const l = d * p.l, w = d * (back ? 0.075 : 0.06) * p.w;
              return (
                <g key={i} transform={`translate(${c} ${c})`}>
                  <g style={{ ['--a' as string]: `${p.a}deg`, animation: `ft-petal .7s ${(back ? 0.25 : 0.55) + (i % 13) * 0.032}s cubic-bezier(.3,.8,.35,1) both`, mixBlendMode: 'multiply' } as CSSProperties}>
                    <g transform={`translate(0 ${-d * 0.4})`} opacity={p.o + 0.25}>
                      <path d={pd(l, w, p.sk)} fill={`url(#${id}g${i})`} />
                      {/* brush streaks inside the petal: uneven, tapering */}
                      <path d={`M${-w * 0.35} ${-l * 0.08}Q${-w * 0.5} ${-l * 0.5} ${-w * 0.12} ${-l * 0.86}`} fill="none" stroke={mix(p.col, '#5a3a14', 0.5)} strokeWidth={2.2} strokeLinecap="round" opacity={0.2} />
                      <path d={`M${w * 0.3} ${-l * 0.1}Q${w * 0.55} ${-l * 0.5} ${w * 0.1} ${-l * 0.78}`} fill="none" stroke={mix(p.col, '#5a3a14', 0.5)} strokeWidth={1.6} strokeLinecap="round" opacity={0.17} />
                      <path d={`M0 ${-l * 0.05}Q${w * 0.05} ${-l * 0.5} ${p.sk * l * 0.4} ${-l * 0.94}`} fill="none" stroke="#fff6e4" strokeWidth={2.6} strokeLinecap="round" opacity={0.32} />
                      <path d={pd(l, w, p.sk)} fill="none" stroke={mix(p.col, '#5a3a14', 0.55)} strokeWidth={1} opacity={0.22} strokeDasharray={`${l * 0.7} ${l * 0.08} ${l * 0.5} ${l * 0.1}`} />
                    </g>
                  </g>
                </g>
              );
            })}
          </g>
        </svg>
        <Picture src={src} rp={rp} c={c} id={id} delay={0.85} blot="bloom-2" />
        <InkRim id={id} c={c} r={rp} seed={sv} delay={0.95} gold={false} />
        <Ripple id={id} c={c} r={d * 0.6} delay={1.1} seed={sv} />
        <Flakes c={c} r={rp} n={8} seed={sv} delay={1.1} />
      </>,
      1.1,
    );
  }

  // 6: ensō seal: a thin tapered brush turn, bristle gaps, ink density variation; seal stamps on it; then the picture
  const segCol = (i: number) => 0.7 + 0.28 * Math.abs(Math.sin(i * 0.37 + sv));
  return wrap(
    <>
      {Src}
      <Wash c={c} d={d} s="bloom-3" col="#F0D58C" o={0.32} delay={0.1} k={1.1} />
      <Paint s="bloom-0" x={c + Math.cos(-2.3) * d * 0.545} y={c + Math.sin(-2.3) * d * 0.545} w={d * 0.09} fill={INK_FILL} grain={false} style={{ opacity: 0, animation: 'ft-bleed .5s .16s ease-out both' }} />
      <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>
        <defs>
          <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="0" width={S} height={S}>
            <rect width={S} height={S} fill="#fff" />
            {gaps.map((g, i) => <circle key={i} cx={c} cy={c} r={g.r} fill="none" stroke="#000" strokeWidth={g.w} strokeDasharray={g.da} opacity={0.85} />)}
          </mask>
        </defs>
        <g mask={`url(#${id}m)`} filter={`url(#${id}i)`}>
          {enso.map((q, i) => <path key={i} d={q} fill={INK} style={{ ['--o' as string]: segCol(i), animation: `ft-seg .12s ${0.18 + (i / enso.length) * 0.45}s both` } as CSSProperties} />)}
        </g>
      </svg>
      {stamps.map((p, i) => (
        <Paint key={i} s={p.g} x={c + Math.cos(p.a) * d * 0.545} y={c + Math.sin(p.a) * d * 0.545} w={d * 0.1 * p.s} h={d * 0.1 * p.s} fill={p.col} grain={false} style={{ ['--r' as string]: `${p.r}deg`, opacity: 0, mixBlendMode: 'multiply', animation: `ft-stamp .28s ${0.7 + i * 0.09}s cubic-bezier(.3,1.2,.5,1) both` } as CSSProperties} />
      ))}
      <Picture src={src} rp={rp - d * 0.02} c={c} id={id} delay={1.0} blot="bloom-3" />
      <InkRim id={id} c={c} r={rp - d * 0.02} seed={sv} delay={1.1} />
      <Ripple id={id} c={c} r={d * 0.6} delay={1.2} seed={sv} />
      <Flakes c={c} r={rp} n={7} seed={sv} delay={1.2} />
    </>,
    1.15,
  );
}
