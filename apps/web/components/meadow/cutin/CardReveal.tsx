'use client';

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { ringPath, rng } from '@/lib/meadow/brushPath';
import type { CardStyle } from '@/lib/meadow/cardStyle';
import { GildedThumb } from './GildedThumb';

/**
 * The tap card's six reveal styles (see lib/meadow/cardStyle.ts): each has its own motion language, frame and particles, but the same
 * round picture, size, placement and touch behaviour (MeadowTapCard). 1 = GildedThumb (the baseline); 2-6 are here. All DOM / SVG / CSS with
 * transform / opacity / clip-path animation, normal blending (no glow), pooled by nature (a few dozen small nodes, once per tap). Reduced
 * motion: the animations collapse to their end state.
 */
const PAD = 0.1;
const INK = '#20150c';
const GOLD = '#E8C468';
const GOLD_D = '#B77F24';

export const FX_CSS = `
@media (prefers-reduced-motion: reduce){.cfx,.cfx *{animation-duration:.01ms!important;animation-delay:0s!important}}
@keyframes fx2-in{from{transform:scale(.94);opacity:0}to{transform:none;opacity:1}}
@keyframes fx2-blot{0%{transform:scale(.05);opacity:1}42%{transform:scale(1.02);opacity:1}100%{transform:scale(1.14);opacity:0}}
@keyframes fx2-pic{from{clip-path:circle(0% at 50% 50%)}to{clip-path:circle(72% at 50% 50%)}}
@keyframes fx2-splat{0%{transform:translate(0,0) scale(0)}35%{transform:translate(var(--ex),var(--ey)) scale(1.15)}100%{transform:translate(calc(var(--ex)*1.08),calc(var(--ey)*1.08)) scale(1);opacity:.9}}
@keyframes fx3-pic{from{clip-path:inset(0 50% 0 50%)}to{clip-path:inset(0 0 0 0)}}
@keyframes fx3-rodL{from{transform:translateX(0)}to{transform:translateX(calc(var(--w) * -1))}}
@keyframes fx3-rodR{from{transform:translateX(0)}to{transform:translateX(var(--w))}}
@keyframes fx3-rodOut{to{opacity:0}}
@keyframes fx3-ring{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}
@keyframes fx3-petal{0%{transform:translate(var(--sx),-30px) rotate(0);opacity:0}15%{opacity:1}100%{transform:translate(calc(var(--sx)*1.3),var(--fy)) rotate(var(--rot));opacity:0}}
@keyframes fx4-slam{0%{transform:scale(1.7);opacity:0}28%{transform:scale(.88,1.14);opacity:1}48%{transform:scale(1.1,.9)}68%{transform:scale(.98,1.03)}100%{transform:none;opacity:1}}
@keyframes fx4-star{0%{transform:scale(.3) rotate(-24deg);opacity:0}30%{transform:scale(1.04) rotate(2deg);opacity:1}100%{transform:scale(1) rotate(0);opacity:0}}
@keyframes fx4-lines{0%{opacity:0;transform:scale(.7)}25%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.08)}}
@keyframes fx4-pon{0%{transform:rotate(-10deg) scale(0)}55%{transform:rotate(-10deg) scale(1.35)}100%{transform:rotate(-10deg) scale(1)}}
@keyframes fx5-swirl{0%{transform:rotate(calc(var(--a) + 260deg)) translateX(var(--r0)) scale(.3);opacity:0}35%{opacity:1}100%{transform:rotate(var(--a)) translateX(var(--r1)) scale(1);opacity:1}}
@keyframes fx5-pic{0%{clip-path:circle(0% at 50% 50%);transform:scale(.86);opacity:0}100%{clip-path:circle(72% at 50% 50%);transform:none;opacity:1}}
@keyframes fx5-ring{from{opacity:0}to{opacity:1}}
@keyframes fx6-stamp{0%{transform:scale(1.8);opacity:0}30%{opacity:1}52%{transform:scale(.93)}68%{transform:scale(1.03)}100%{transform:none;opacity:1}}
@keyframes fx6-shock{0%{transform:scale(1);opacity:.75}100%{transform:scale(1.6);opacity:0}}
@keyframes fx6-seal{0%{transform:rotate(-9deg) scale(2.3);opacity:0}60%{opacity:1;transform:rotate(-9deg) scale(.9,1.1)}100%{transform:rotate(-9deg) scale(1);opacity:1}}
@keyframes fx6-fleck{0%{transform:translate(0,0) scale(0)}30%{transform:translate(var(--ex),var(--ey)) scale(1)}100%{transform:translate(calc(var(--ex)*1.2),calc(var(--ey)*1.2 + 30px)) scale(.7);opacity:0}}
@keyframes fx-tw{0%,100%{transform:scale(.5) rotate(0);opacity:.2}50%{transform:scale(1) rotate(25deg);opacity:1}}
`;

function useGeo(d: number) {
  const S = d * (1 + PAD * 2);
  return { S, c: S / 2, r0: d / 2 };
}
const circ = (r: number) => Math.round(2 * Math.PI * r) + 4;
const Dab = ({ x, y, s, rot, col, t, delay }: { x: number; y: number; s: number; rot: number; col: string; t: number; delay: number }) => (
  <span aria-hidden style={{ position: 'absolute', left: x - s * 1.2, top: y - s / 2, width: s * 2.4, height: s, borderRadius: '60% 40% 55% 45%', background: col, rotate: `${rot}deg`, animation: `fx-tw ${t}s ${delay}s ease-in-out infinite` }} />
);

function Frame({ S, c, r0, seed, rim, base, inner, innerW = 3, accent, outline = true }: { S: number; c: number; r0: number; seed: number; rim: number; base: string; inner?: string; innerW?: number; accent?: string; outline?: boolean }) {
  const p = useMemo(() => ({ a: ringPath(c, c, r0 + rim / 2, seed + 1, 0.008), b: ringPath(c, c, r0 + rim + 1, seed + 2, 0.006), i: ringPath(c, c, r0 - 3, seed + 3, 0.004), ink: ringPath(c, c, r0 + 1, seed + 4, 0.004) }), [c, r0, rim, seed]);
  return (
    <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>
      <path d={p.a} fill="none" stroke={base} strokeWidth={rim} strokeLinecap="round" />
      {inner && <path d={p.i} fill="none" stroke={inner} strokeWidth={innerW} />}
      {accent && <path d={p.i} fill="none" stroke={accent} strokeWidth={2.2} opacity={0.9} transform={`rotate(0 ${c} ${c})`} strokeDasharray="0" />}
      {outline && <path d={p.b} fill="none" stroke={INK} strokeWidth={2} opacity={0.85} />}
      <path d={p.ink} fill="none" stroke={INK} strokeWidth={1.6} opacity={0.8} />
    </svg>
  );
}

function Pic({ src, d, c, style }: { src: string; d: number; c: number; style?: CSSProperties }) {
  return (
    <div style={{ position: 'absolute', left: c - d / 2, top: c - d / 2, width: d, height: d, borderRadius: '50%', overflow: 'hidden', background: '#2b2218', ...style }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', maxWidth: 'none' }} />
    </div>
  );
}

function Wrap({ cx, cy, S, anim, out, children }: { cx: number; cy: number; S: number; anim?: string; out?: boolean; children: ReactNode }) {
  return (
    <div className="cfx" style={{ position: 'absolute', left: cx - S / 2, top: cy - S / 2, width: S, height: S, pointerEvents: 'none', animation: anim, ...(out ? { opacity: 0, transition: 'opacity .3s ease-in', animation: 'none' } : {}) }} data-testid="tapcard-thumb">
      {children}
    </div>
  );
}

const star = (cx: number, cy: number, ro: number, ri: number, n: number, rot = 0) =>
  'M' + Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * Math.PI * 2 + rot; const r = i % 2 ? ri : ro; return `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`; }).join('L') + 'Z';

export function CardReveal({ fx, cx, cy, d, src, accent = GOLD, from, out = false, seed = 1 }: { fx: CardStyle; cx: number; cy: number; d: number; src: string; accent?: string; from?: { x: number; y: number }; out?: boolean; seed?: number }) {
  const { S, c, r0 } = useGeo(d);
  const R = useMemo(() => rng(seed * 77 + fx), [seed, fx]);
  const parts = useMemo(() => {
    const r = rng(seed * 77 + fx * 13);
    return {
      splat: Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2 + r() * 0.3; const e = S * (0.5 + r() * 0.12); return { ex: Math.cos(a) * e, ey: Math.sin(a) * e, s: 4 + r() * 9, d: r() * 0.12 }; }),
      swirl: Array.from({ length: 46 }, (_, i) => ({ a: (i / 46) * 360, s: 4 + r() * 5, rot: r() * 180, col: i % 3 === 0 ? '#fffdf5' : i % 3 === 1 ? '#E8C468' : '#d9a94b', d: r() * 0.25, t: 1.2 + r() * 1.1 })),
      petals: Array.from({ length: 12 }, (_, i) => ({ sx: (r() - 0.5) * S * 0.9, fy: S * (0.55 + r() * 0.4), rot: `${(r() - 0.5) * 700}deg`, col: ['#F4A6B8', '#FFF3C8', accent, '#F0D58C'][i % 4], s: 9 + r() * 6, d: 0.55 + r() * 0.45 })),
      lines: Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2 + r() * 0.12; return { a, w: 2 + r() * 3.5, l: S * (0.52 + r() * 0.08) }; }),
      flecks: Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2 + r(); const e = S * (0.52 + r() * 0.1); return { ex: Math.cos(a) * e, ey: Math.sin(a) * e, s: 3 + r() * 6 }; }),
    };
  }, [seed, fx, S, accent]);
  void R;
  if (fx === 1) return <GildedThumb cx={cx} cy={cy} d={d} src={src} accent={accent} from={from} out={out} seed={seed} />;
  const rim2 = d * 0.06;

  if (fx === 2) {
    const blot = ringPath(c, c, r0 * 1.12, seed + 9, 0.1, 26);
    return (
      <Wrap cx={cx} cy={cy} S={S} anim="fx2-in .3s ease-out both" out={out}>
        <Pic src={src} d={d} c={c} style={{ animation: 'fx2-pic .5s .22s ease-out both' }} />
        <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>
          <path d={blot} fill={INK} style={{ transformOrigin: `${c}px ${c}px`, animation: 'fx2-blot .75s ease-out both' }} />
        </svg>
        <div style={{ animation: 'fx3-ring .35s .5s both' }}>
          <Frame S={S} c={c} r0={r0} seed={seed * 9} rim={d * 0.055} base="#1a110a" inner={GOLD} innerW={2.6} accent={accent} />
        </div>
        {parts.splat.map((p, i) => (
          <span key={i} aria-hidden style={{ position: 'absolute', left: c, top: c, ['--ex' as string]: `${p.ex}px`, ['--ey' as string]: `${p.ey}px`, animation: `fx2-splat .7s ${0.08 + p.d}s cubic-bezier(.2,.8,.3,1) both` } as CSSProperties}>
            <span style={{ position: 'absolute', width: p.s, height: p.s * 0.8, left: -p.s / 2, top: -p.s / 2, borderRadius: '55% 45% 60% 40%', background: INK }} />
          </span>
        ))}
        {parts.swirl.slice(0, 18).map((p, i) => <Dab key={i} x={c + Math.cos((i / 18) * 6.28) * (r0 + d * 0.1)} y={c + Math.sin((i / 18) * 6.28) * (r0 + d * 0.1)} s={p.s} rot={p.rot} col={i % 2 ? GOLD : '#f6e3a4'} t={p.t} delay={0.9 + p.d} />)}
      </Wrap>
    );
  }

  if (fx === 3) {
    const w = d / 2 + 6;
    return (
      <Wrap cx={cx} cy={cy} S={S} anim="fx2-in .2s ease-out both" out={out}>
        <Pic src={src} d={d} c={c} style={{ animation: 'fx3-pic .6s .1s cubic-bezier(.3,.7,.3,1) both' }} />
        {[-1, 1].map((k) => (
          <span key={k} aria-hidden style={{ position: 'absolute', left: c - 7, top: c - d * 0.54, width: 14, height: d * 1.08, borderRadius: 7, background: 'linear-gradient(90deg,#8a5a2a,#d9b074 45%,#8a5a2a)', border: `1.5px solid ${INK}`, ['--w' as string]: `${w}px`, animation: `${k < 0 ? 'fx3-rodL' : 'fx3-rodR'} .6s .1s cubic-bezier(.3,.7,.3,1) both, fx3-rodOut .3s .75s both` } as CSSProperties}>
            <span style={{ position: 'absolute', left: -3, right: -3, top: -4, height: 7, borderRadius: 4, background: GOLD_D }} />
            <span style={{ position: 'absolute', left: -3, right: -3, bottom: -4, height: 7, borderRadius: 4, background: GOLD_D }} />
          </span>
        ))}
        <div style={{ animation: 'fx3-ring .4s .7s both' }}>
          <Frame S={S} c={c} r0={r0} seed={seed * 11} rim={d * 0.05} base="#f4e6c4" inner="#c8a25a" innerW={2.2} accent={accent} />
          {Array.from({ length: 8 }, (_, i) => <span key={i} aria-hidden style={{ position: 'absolute', left: c + Math.cos((i / 8) * 6.28) * (r0 + d * 0.025) - 3, top: c + Math.sin((i / 8) * 6.28) * (r0 + d * 0.025) - 3, width: 6, height: 6, borderRadius: '50%', background: GOLD_D, border: `1px solid ${INK}` }} />)}
        </div>
        {parts.petals.map((p, i) => (
          <span key={i} aria-hidden style={{ position: 'absolute', left: c, top: 0, width: p.s, height: p.s * 1.5, borderRadius: '70% 30% 70% 30%', background: p.col, border: `1px solid ${INK}66`, ['--sx' as string]: `${p.sx}px`, ['--fy' as string]: `${p.fy}px`, ['--rot' as string]: p.rot, animation: `fx3-petal 1.4s ${p.d}s ease-out both` } as CSSProperties} />
        ))}
      </Wrap>
    );
  }

  if (fx === 4) {
    return (
      <Wrap cx={cx} cy={cy} S={S} anim="fx4-slam .62s cubic-bezier(.3,.8,.3,1) both" out={out}>
        <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>
          <g style={{ transformOrigin: `${c}px ${c}px`, animation: 'fx4-star 1.1s ease-out both' }}>
            <path d={star(c, c, S * 0.62, S * 0.5, 14, 0.1)} fill={INK} />
            <path d={star(c, c, S * 0.57, S * 0.485, 14, 0.1)} fill="#ffd84a" />
          </g>
          <g style={{ transformOrigin: `${c}px ${c}px`, animation: 'fx4-lines 1s ease-out both' }}>
            {parts.lines.map((l, i) => <line key={i} x1={c + Math.cos(l.a) * (r0 + 12)} y1={c + Math.sin(l.a) * (r0 + 12)} x2={c + Math.cos(l.a) * l.l} y2={c + Math.sin(l.a) * l.l} stroke={INK} strokeWidth={l.w} strokeLinecap="round" />)}
          </g>
        </svg>
        <Pic src={src} d={d} c={c} />
        <Frame S={S} c={c} r0={r0} seed={seed * 13} rim={d * 0.05} base="#14100a" inner="#f2c14e" innerW={d * 0.035} accent={accent} />
        <span aria-hidden style={{ position: 'absolute', left: c + r0 * 0.62, top: c - r0 * 1.05, font: `900 ${Math.round(d * 0.12)}px 'Zen Maru Gothic','Hiragino Maru Gothic ProN',sans-serif`, color: '#fff', WebkitTextStroke: `${Math.max(4, d * 0.02)}px ${INK}`, paintOrder: 'stroke fill', animation: 'fx4-pon .45s .22s cubic-bezier(.3,1.6,.5,1) both', whiteSpace: 'nowrap' }}>ポン！</span>
      </Wrap>
    );
  }

  if (fx === 5) {
    const r1 = r0 + d * 0.035;
    return (
      <Wrap cx={cx} cy={cy} S={S} out={out}>
        <Pic src={src} d={d} c={c} style={{ animation: 'fx5-pic .7s .55s cubic-bezier(.25,.8,.3,1) both' }} />
        <div style={{ animation: 'fx5-ring .5s .85s both' }}>
          <Frame S={S} c={c} r0={r0} seed={seed * 15} rim={d * 0.03} base="#D9BC6A" inner="#fff6dc" innerW={1.6} accent={accent} />
        </div>
        {parts.swirl.map((p, i) => (
          <span key={i} aria-hidden style={{ position: 'absolute', left: c, top: c, width: 0, height: 0, ['--a' as string]: `${p.a}deg`, ['--r0' as string]: `${S * 0.78}px`, ['--r1' as string]: `${r1 + (i % 2 ? 4 : -2)}px`, animation: `fx5-swirl .85s ${p.d * 0.5}s cubic-bezier(.3,.6,.3,1) both` } as CSSProperties}>
            <span style={{ position: 'absolute', width: p.s * 2.4, height: p.s, left: -p.s * 1.2, top: -p.s / 2, borderRadius: '60% 40% 55% 45%', background: p.col, border: '1px solid #3a241055', rotate: `${p.rot}deg`, animation: `fx-tw ${p.t}s ${1.1 + p.d}s ease-in-out infinite` }} />
          </span>
        ))}
      </Wrap>
    );
  }

  // 6: the hanko stamp
  return (
    <Wrap cx={cx} cy={cy} S={S} anim="fx6-stamp .6s cubic-bezier(.3,.8,.3,1) both" out={out}>
      <Pic src={src} d={d} c={c} />
      <Frame S={S} c={c} r0={r0} seed={seed * 17} rim={rim2} base="#2a1a10" inner="#c93a2b" innerW={3.4} accent={accent} />
      {[0, 0.14].map((dl, i) => (
        <svg key={i} width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>
          <circle cx={c} cy={c} r={r0 + rim2} fill="none" stroke={INK} strokeWidth={4 - i * 1.5} style={{ transformOrigin: `${c}px ${c}px`, animation: `fx6-shock .55s ${0.3 + dl}s ease-out both` }} />
        </svg>
      ))}
      <span aria-hidden style={{ position: 'absolute', left: c + r0 * 0.58, top: c + r0 * 0.5, width: d * 0.2, height: d * 0.2, display: 'grid', placeItems: 'center', background: '#c93a2b', color: '#fff4e0', border: '2px solid #8a2418', borderRadius: '8% 14% 9% 12%', font: `900 ${Math.round(d * 0.14)}px 'Noto Serif JP','Hiragino Mincho ProN',serif`, animation: 'fx6-seal .35s .42s cubic-bezier(.3,1.3,.5,1) both' }}>推</span>
      {parts.flecks.map((p, i) => (
        <span key={i} aria-hidden style={{ position: 'absolute', left: c, top: c, ['--ex' as string]: `${p.ex}px`, ['--ey' as string]: `${p.ey}px`, animation: `fx6-fleck .8s ${0.3 + (i % 4) * 0.02}s ease-out both` } as CSSProperties}>
          <span style={{ position: 'absolute', width: p.s, height: p.s * 0.7, left: -p.s / 2, top: -p.s / 2, borderRadius: '50%', background: i % 3 ? INK : '#c93a2b' }} />
        </span>
      ))}
    </Wrap>
  );
}
