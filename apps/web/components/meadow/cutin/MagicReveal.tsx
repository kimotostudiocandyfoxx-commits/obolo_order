'use client';

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { glyphPath, polyPath, ringPath, rng } from '@/lib/meadow/brushPath';
import type { CardStyle } from '@/lib/meadow/cardStyle';
import { FOIL_CSS, FoilReveal } from './MagicFoil';

/**
 * The tap card's six BRUSH + MAGIC reveals (client 2026-12-18: hand-painted 錬成陣 language). The friend's back circle is the SOURCE in all of
 * them: it flares up (a small painted ring with a few marks, no bloom) and a dotted brush trail projects the big circle to where the card
 * appears; then each style draws itself:
 *  1 alchemy transmutation circle: rune ring + hexagram draw on, layers rotate at different speeds, the picture is summoned in the centre
 *  2 constellation circle: star points join with brush lines round the picture, which fades up at the star-map centre
 *  3 lotus / mandala bloom: petal rings open outward in layers, the picture in the middle
 *  4 talisman orbit: four paper charms orbit, slow and snap into the frame's corners
 *  5 sun-moon dial: a sun arc and a moon arc sweep round, an eclipse disc slides off the picture
 *  6 ink seal circle: one fast brush circle, inner runes stamp in one by one, then the picture
 * Gold / champagne + deep ink + a touch of the category accent; tiny silver / gold paint dabs rise. Plain SVG / DOM / CSS (stroke-dashoffset,
 * transform, opacity, clip-path), normal blending, no glow, ~100 small nodes once per tap. Reduced motion: the final state. The picture sits at
 * 84 % of the card size so the circle's rings fit round it inside the card's footprint.
 */
const INK = '#20150c';
const G1 = '#B77F24';
const G2 = '#D9A94B';
const G3 = '#F0D58C';
const CREAM = '#FFF3C8';
const PAD = 0.1;

export const MAGIC_CSS = FOIL_CSS + `
@media (prefers-reduced-motion: reduce){.mgc,.mgc *{animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important}}
@keyframes mg-draw{from{stroke-dashoffset:var(--len)}to{stroke-dashoffset:0}}
@keyframes mg-fade{from{opacity:0}to{opacity:1}}
@keyframes mg-pop{0%{transform:scale(0);opacity:0}60%{transform:scale(1.25);opacity:1}100%{transform:scale(1);opacity:1}}
@keyframes mg-iris{from{clip-path:circle(0% at 50% 50%);transform:rotate(-40deg) scale(.85)}to{clip-path:circle(72% at 50% 50%);transform:none}}
@keyframes mg-irisflat{from{clip-path:circle(0% at 50% 50%)}to{clip-path:circle(72% at 50% 50%)}}
@keyframes mg-fadepic{from{opacity:0;transform:scale(.9)}to{opacity:1;transform:none}}
@keyframes mg-spin{to{transform:rotate(360deg)}}
@keyframes mg-spinr{to{transform:rotate(-360deg)}}
@keyframes mg-rise{0%{transform:translate(0,0) scale(.4);opacity:0}25%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(1);opacity:0}}
@keyframes mg-tw{0%,100%{transform:scale(.5) rotate(0);opacity:.25}50%{transform:scale(1) rotate(25deg);opacity:1}}
@keyframes mg-src{0%{transform:scale(.3);opacity:0}30%{opacity:1}60%{transform:scale(1.4);opacity:1}100%{transform:scale(1.8);opacity:0}}
@keyframes mg-petal{from{transform:rotate(var(--a)) scaleY(0)}to{transform:rotate(var(--a)) scaleY(1)}}
@keyframes mg-orbit{0%{transform:rotate(calc(var(--a) - 540deg));opacity:0}15%{opacity:1}100%{transform:rotate(var(--a));opacity:1}}
@keyframes mg-snap{0%{transform:translateY(calc(var(--R) * -1.18)) scale(.9)}70%{transform:translateY(calc(var(--R) * -1.18)) scale(.9)}85%{transform:translateY(calc(var(--R) * -.98)) scale(1.12)}100%{transform:translateY(calc(var(--R) * -1)) scale(1)}}
@keyframes mg-eclipse{from{transform:translateX(0)}to{transform:translateX(112%)}}
@keyframes mg-stamp{0%{transform:scale(1.8);opacity:0}55%{transform:scale(.92);opacity:1}100%{transform:scale(1);opacity:1}}
`;

const len = (r: number) => Math.round(2 * Math.PI * r) + 6;
const draw = (l: number, dur: number, delay: number): CSSProperties => ({ ['--len' as string]: l, strokeDasharray: l, animation: `mg-draw ${dur}s ${delay}s cubic-bezier(.3,.6,.3,1) both` } as CSSProperties);

function Wrap({ cx, cy, S, out, children }: { cx: number; cy: number; S: number; out?: boolean; children: ReactNode }) {
  return (
    <div className="mgc" style={{ position: 'absolute', left: cx - S / 2, top: cy - S / 2, width: S, height: S, pointerEvents: 'none', ...(out ? { opacity: 0, transition: 'opacity .3s ease-in' } : {}) }} data-testid="tapcard-thumb">
      {children}
    </div>
  );
}

/** the friend's back circle flares (a small painted ring + marks) and a dotted brush trail runs to the card; positions relative to the card's centre */
export function Source({ c, dx, dy, seed }: { c: number; dx: number; dy: number; seed: number }) {
  const sx = c + dx, sy = c + dy;
  const t = useMemo(() => ({ ring: ringPath(sx, sy, 24, seed + 3, 0.04, 20), g: [0, 1, 2, 3, 4].map((i) => glyphPath(seed + i, 9)) }), [sx, sy, seed]);
  return (
    <svg width={0} height={0} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }} aria-hidden>
      <path d={`M${sx} ${sy} Q${(sx + c) / 2 + 20} ${(sy + c) / 2 - 20} ${c} ${c}`} fill="none" stroke={CREAM} strokeWidth={5} strokeLinecap="round" strokeDasharray="1 11" style={{ animation: 'mg-fade .2s .1s both, mg-fade .3s .6s reverse both' }} />
      <g style={{ transformOrigin: `${sx}px ${sy}px`, animation: 'mg-src .6s ease-out both' }}>
        <path d={t.ring} fill="none" stroke={G2} strokeWidth={4} strokeLinecap="round" style={draw(160, 0.25, 0)} />
        <path d={t.ring} fill="none" stroke={INK} strokeWidth={1.5} transform={`translate(${sx} ${sy}) scale(1.14) translate(${-sx} ${-sy})`} />
        {t.g.map((g, i) => <path key={i} d={g} transform={`translate(${sx + Math.cos(i * 1.256) * 15} ${sy + Math.sin(i * 1.256) * 15}) scale(.7)`} fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" />)}
      </g>
    </svg>
  );
}

function Pic({ src, rp, c, anim, extra }: { src: string; rp: number; c: number; anim: string; extra?: ReactNode }) {
  return (
    <div style={{ position: 'absolute', left: c - rp, top: c - rp, width: rp * 2, height: rp * 2, borderRadius: '50%', overflow: 'hidden', background: '#2b2218', animation: anim }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', maxWidth: 'none' }} />
      {extra}
    </div>
  );
}

/** a painted ring: wobbly closed brush path drawn on (colour, width, delay), optionally rotating */
function Ring({ c, r, w, col, delay, dur = 0.55, seed, spin, dash }: { c: number; r: number; w: number; col: string; delay: number; dur?: number; seed: number; spin?: string; dash?: string }) {
  const d = useMemo(() => ringPath(c, c, r, seed, 0.006), [c, r, seed]);
  return (
    <g style={spin ? { transformOrigin: `${c}px ${c}px`, animation: spin } : undefined}>
      <path d={d} fill="none" stroke={col} strokeWidth={w} strokeLinecap="round" style={dash ? { strokeDasharray: dash, animation: `mg-fade ${dur}s ${delay}s both` } : draw(len(r), dur, delay)} />
    </g>
  );
}

/** a ring of invented rune marks, written one after another */
function GlyphRing({ c, r, n, size, delay, seed, col = INK, spin }: { c: number; r: number; n: number; size: number; delay: number; seed: number; col?: string; spin?: string }) {
  const gs = useMemo(() => Array.from({ length: n }, (_, i) => glyphPath(seed * 17 + i, size)), [n, size, seed]);
  return (
    <g style={spin ? { transformOrigin: `${c}px ${c}px`, animation: spin } : undefined}>
      {gs.map((g, i) => (
        <g key={i} transform={`translate(${c} ${c}) rotate(${(i / n) * 360}) translate(0 ${-r})`}>
          <path d={g} fill="none" stroke={col} strokeWidth={Math.max(1.6, size * 0.2)} strokeLinecap="round" strokeLinejoin="round" style={draw(Math.round(size * 5), 0.3, delay + i * 0.028)} />
        </g>
      ))}
    </g>
  );
}

function Rise({ c, r, n, seed, delay }: { c: number; r: number; n: number; seed: number; delay: number }) {
  const dabs = useMemo(() => { const R = rng(seed * 5 + 1); return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + R(); return { x: c + Math.cos(a) * r, y: c + Math.sin(a) * r * 0.9, dx: (R() - 0.5) * 30, dy: -40 - R() * 70, s: 3 + R() * 5, col: ['#fffdf5', G3, G2][i % 3], rot: R() * 180, d: R() * 0.4 }; }); }, [c, r, n, seed]);
  return (
    <>
      {dabs.map((p, i) => (
        <span key={i} aria-hidden style={{ position: 'absolute', left: p.x, top: p.y, ['--dx' as string]: `${p.dx}px`, ['--dy' as string]: `${p.dy}px`, animation: `mg-rise 1.1s ${delay + p.d}s ease-out both` } as CSSProperties}>
          <span style={{ position: 'absolute', width: p.s * 2.4, height: p.s, left: -p.s * 1.2, top: -p.s / 2, borderRadius: '60% 40% 55% 45%', background: p.col, border: '1px solid #3a241044', rotate: `${p.rot}deg` }} />
        </span>
      ))}
    </>
  );
}

/** a tiny four-point painted star */
const starP = (x: number, y: number, s: number) => `M${x} ${y - s}L${x + s * 0.28} ${y - s * 0.28}L${x + s} ${y}L${x + s * 0.28} ${y + s * 0.28}L${x} ${y + s}L${x - s * 0.28} ${y + s * 0.28}L${x - s} ${y}L${x - s * 0.28} ${y - s * 0.28}Z`;

export function MagicReveal({ fx, cx, cy, d, src, accent = G2, from, out = false, seed = 1 }: { fx: CardStyle; cx: number; cy: number; d: number; src: string; accent?: string; from?: { x: number; y: number }; out?: boolean; seed?: number }) {
  const S = d * (1 + PAD * 2);
  const c = S / 2;
  const rp = d * 0.42; // the picture
  const dx = (from?.x ?? cx) - cx, dy = (from?.y ?? cy) - cy;
  const sv = seed * 3 + fx;
  const svg = (children: ReactNode) => (
    <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden>{children}</svg>
  );
  const src0 = <Source c={c} dx={dx} dy={dy} seed={sv} />;
  if (fx === 1 || fx === 3 || fx === 6) return <FoilReveal fx={fx} cx={cx} cy={cy} d={d} src={src} accent={accent} from={from} out={out} seed={seed} Source={Source} />;

  if ((fx as number) === 1) {
    const hex = [polyPath(c, c, d * 0.56, 6, -Math.PI / 2, 2), polyPath(c, c, d * 0.56, 6, Math.PI / 2, 2)];
    return (
      <Wrap cx={cx} cy={cy} S={S} out={out}>
        {src0}
        {svg(<>
          <Ring c={c} r={d * 0.585} w={d * 0.012} col={G1} delay={0.2} seed={sv} />
          <GlyphRing c={c} r={d * 0.535} n={26} size={d * 0.04} delay={0.35} seed={sv} spin="mg-spin 40s linear 1.4s infinite" />
          <Ring c={c} r={d * 0.49} w={d * 0.01} col={INK} delay={0.35} seed={sv + 1} spin="mg-spinr 60s linear 1.4s infinite" dash={`${d * 0.03} ${d * 0.025}`} />
          {hex.map((h, i) => <path key={i} d={h} fill="none" stroke={i ? G1 : INK} strokeWidth={1.8} strokeLinejoin="round" opacity={0.85} style={{ ...draw(Math.round(d * 3.4), 0.55, 0.55 + i * 0.1), transformOrigin: `${c}px ${c}px` }} />)}
        </>)}
        <Pic src={src} rp={rp} c={c} anim="mg-iris .55s .95s cubic-bezier(.25,.8,.3,1) both" />
        {svg(<>
          <Ring c={c} r={rp + d * 0.012} w={d * 0.03} col={G2} delay={0.9} seed={sv + 2} />
          <Ring c={c} r={rp + d * 0.03} w={1.6} col={INK} delay={0.95} seed={sv + 3} />
          <Ring c={c} r={rp - 3} w={2.4} col={accent} delay={1.0} seed={sv + 4} />
        </>)}
        <Rise c={c} r={rp} n={22} seed={sv} delay={1.0} />
      </Wrap>
    );
  }

  if (fx === 2) {
    const pts = Array.from({ length: 13 }, (_, i) => { const a = (i / 13) * Math.PI * 2 - Math.PI / 2; const r = d * (i % 2 ? 0.5 : 0.56); return [c + Math.cos(a) * r, c + Math.sin(a) * r] as const; });
    const order = [0, 5, 10, 2, 7, 12, 4, 9, 1, 6, 11, 3, 8, 0];
    const line = 'M' + order.map((k) => `${pts[k][0].toFixed(1)} ${pts[k][1].toFixed(1)}`).join('L');
    const inner = Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2 + 0.3; return [c + Math.cos(a) * d * 0.46, c + Math.sin(a) * d * 0.46] as const; });
    return (
      <Wrap cx={cx} cy={cy} S={S} out={out}>
        {src0}
        {svg(<>
          <Ring c={c} r={d * 0.585} w={d * 0.01} col={G1} delay={0.2} seed={sv} />
          <Ring c={c} r={d * 0.46} w={1.4} col={G3} delay={0.3} seed={sv + 1} dash="2 9" />
          <path d={line} fill="none" stroke={INK} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} style={draw(Math.round(d * 14), 0.9, 0.35)} />
          <path d={line} fill="none" stroke={G2} strokeWidth={1} strokeLinecap="round" strokeLinejoin="round" style={draw(Math.round(d * 14), 0.9, 0.42)} />
          {pts.map(([x, y], i) => <path key={i} d={starP(x, y, d * (i % 3 === 0 ? 0.035 : 0.024))} fill={i % 2 ? '#fffdf5' : G3} stroke={INK} strokeWidth={0.9} style={{ transformOrigin: `${x}px ${y}px`, animation: `mg-pop .3s ${0.4 + i * 0.05}s cubic-bezier(.3,1.6,.5,1) both` }} />)}
          {inner.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.4} fill={i % 2 ? accent : '#fffdf5'} stroke={INK} strokeWidth={0.7} style={{ animation: `mg-fade .3s ${0.9 + i * 0.04}s both` }} />)}
        </>)}
        <Pic src={src} rp={rp} c={c} anim="mg-fadepic .6s 1s cubic-bezier(.25,.8,.3,1) both" />
        {svg(<>
          <Ring c={c} r={rp + d * 0.01} w={d * 0.022} col={G2} delay={1.0} seed={sv + 2} />
          <Ring c={c} r={rp + d * 0.026} w={1.6} col={INK} delay={1.05} seed={sv + 3} />
        </>)}
        <Rise c={c} r={rp} n={16} seed={sv} delay={1.05} />
      </Wrap>
    );
  }

  if ((fx as number) === 3) {
    const petal = (len2: number, w: number) => `M0 0C${w} ${-len2 * 0.3} ${w * 0.8} ${-len2 * 0.8} 0 ${-len2}C${-w * 0.8} ${-len2 * 0.8} ${-w} ${-len2 * 0.3} 0 0Z`;
    const back = Array.from({ length: 14 }, (_, i) => (i / 14) * 360);
    const front = Array.from({ length: 14 }, (_, i) => (i / 14) * 360 + 360 / 28);
    const tint = accent;
    return (
      <Wrap cx={cx} cy={cy} S={S} out={out}>
        {src0}
        {svg(<>
          {back.map((a, i) => (
            <g key={`b${i}`} transform={`translate(${c} ${c})`}><g style={{ ['--a' as string]: `${a}deg`, animation: `mg-petal .5s ${0.25 + i * 0.025}s cubic-bezier(.3,.9,.4,1) both` } as CSSProperties}>
              <path d={petal(d * 0.19, d * 0.07)} transform={`translate(0 ${-d * 0.42})`} fill={G3} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
            </g></g>
          ))}
          {front.map((a, i) => (
            <g key={`f${i}`} transform={`translate(${c} ${c})`}><g style={{ ['--a' as string]: `${a}deg`, animation: `mg-petal .5s ${0.5 + i * 0.025}s cubic-bezier(.3,.9,.4,1) both` } as CSSProperties}>
              <path d={petal(d * 0.14, d * 0.055)} transform={`translate(0 ${-d * 0.42})`} fill={CREAM} stroke={G1} strokeWidth={1.2} strokeLinejoin="round" />
              <path d={`M0 ${-d * 0.45}L0 ${-d * 0.54}`} stroke={tint} strokeWidth={2.4} strokeLinecap="round" />
            </g></g>
          ))}
          <Ring c={c} r={d * 0.6} w={1.2} col={G1} delay={0.9} seed={sv} dash="1 7" />
        </>)}
        <Pic src={src} rp={rp} c={c} anim="mg-iris .55s .8s cubic-bezier(.25,.8,.3,1) both" />
        {svg(<>
          <Ring c={c} r={rp + d * 0.012} w={d * 0.028} col={G2} delay={0.75} seed={sv + 2} />
          <Ring c={c} r={rp + d * 0.028} w={1.6} col={INK} delay={0.8} seed={sv + 3} />
        </>)}
        <Rise c={c} r={rp} n={20} seed={sv} delay={0.95} />
      </Wrap>
    );
  }

  if (fx === 4) {
    const R = d * 0.56;
    const charms = [45, 135, 225, 315];
    return (
      <Wrap cx={cx} cy={cy} S={S} out={out}>
        {src0}
        {svg(<>
          <Ring c={c} r={d * 0.585} w={d * 0.01} col={G1} delay={0.2} seed={sv} />
          <Ring c={c} r={d * 0.5} w={1.4} col={INK} delay={0.3} seed={sv + 1} spin="mg-spin 50s linear 1.2s infinite" dash={`${d * 0.025} ${d * 0.02}`} />
        </>)}
        <Pic src={src} rp={rp} c={c} anim="mg-iris .5s .85s cubic-bezier(.25,.8,.3,1) both" />
        {svg(<>
          <Ring c={c} r={rp + d * 0.012} w={d * 0.028} col={G2} delay={0.8} seed={sv + 2} />
          <Ring c={c} r={rp + d * 0.028} w={1.6} col={INK} delay={0.85} seed={sv + 3} />
        </>)}
        {charms.map((a, i) => (
          <span key={i} aria-hidden style={{ position: 'absolute', left: c, top: c, width: 0, height: 0, ['--a' as string]: `${a}deg`, ['--R' as string]: `${R}px`, animation: `mg-orbit 1s ${0.15 + i * 0.05}s cubic-bezier(.2,.7,.3,1) both` } as CSSProperties}>
            <span style={{ position: 'absolute', left: -d * 0.045, top: -d * 0.1, width: d * 0.09, height: d * 0.2, animation: 'mg-snap 1s cubic-bezier(.3,.6,.3,1) both', ...({ ['--R']: `${R}px`, animationDelay: `${0.15 + i * 0.05}s` } as CSSProperties) }}>
              <span style={{ position: 'absolute', inset: 0, background: 'linear-gradient(#fff8e6,#f2e1b4)', border: `1.5px solid ${INK}`, borderRadius: 3, boxShadow: '0 2px 0 #b98a3a55' }} />
              <svg viewBox="-6 -9 12 18" style={{ position: 'absolute', inset: '12% 8%' }} aria-hidden><path d={glyphPath(sv + i * 3, 8)} fill="none" stroke="#c93a2b" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /></svg>
              <span style={{ position: 'absolute', left: '42%', bottom: -d * 0.04, width: 2, height: d * 0.045, background: '#c93a2b' }} />
            </span>
          </span>
        ))}
        <Rise c={c} r={rp} n={16} seed={sv} delay={1.0} />
      </Wrap>
    );
  }

  if (fx === 5) {
    const r = d * 0.545;
    const arc = (a0: number, a1: number) => { const p = (a: number) => [c + Math.cos(a) * r, c + Math.sin(a) * r]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
    const rays = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2);
    return (
      <Wrap cx={cx} cy={cy} S={S} out={out}>
        {src0}
        <Pic src={src} rp={rp} c={c} anim="mg-fade .4s .1s both" extra={<span style={{ position: 'absolute', inset: 0, background: INK, animation: 'mg-eclipse .7s .85s cubic-bezier(.5,.1,.3,1) both' }}><span style={{ position: 'absolute', left: -6, top: '4%', bottom: '4%', width: 10, borderRadius: '50%', background: G3, opacity: 0.8 }} /></span>} />
        {svg(<>
          <path d={arc(-Math.PI / 2, Math.PI / 2)} fill="none" stroke={G2} strokeWidth={d * 0.022} strokeLinecap="round" style={draw(Math.round(Math.PI * r) + 4, 0.7, 0.25)} />
          <path d={arc(Math.PI / 2, (3 * Math.PI) / 2)} fill="none" stroke="#C9D3E6" strokeWidth={d * 0.022} strokeLinecap="round" style={draw(Math.round(Math.PI * r) + 4, 0.7, 0.25)} />
          <Ring c={c} r={d * 0.59} w={1.4} col={INK} delay={0.3} seed={sv + 1} />
          {rays.map((a, i) => <line key={i} x1={c + Math.cos(a) * (rp + 5)} y1={c + Math.sin(a) * (rp + 5)} x2={c + Math.cos(a) * (d * 0.5)} y2={c + Math.sin(a) * (d * 0.5)} stroke={i % 2 ? G1 : INK} strokeWidth={1.6} strokeLinecap="round" opacity={0.8} style={{ animation: `mg-fade .25s ${0.55 + i * 0.03}s both` }} />)}
          {/* the sun disc (top) and the crescent moon (bottom) */}
          <circle cx={c} cy={c - r} r={d * 0.034} fill={G2} stroke={INK} strokeWidth={1.4} style={{ transformOrigin: `${c}px ${c - r}px`, animation: 'mg-pop .35s .7s cubic-bezier(.3,1.6,.5,1) both' }} />
          <path d={`M${c + d * 0.02} ${c + r - d * 0.04}a${d * 0.04} ${d * 0.04} 0 1 0 0 ${d * 0.08}a${d * 0.03} ${d * 0.03} 0 1 1 0 ${-d * 0.08}Z`} fill="#E8EEF8" stroke={INK} strokeWidth={1.2} style={{ transformOrigin: `${c}px ${c + r}px`, animation: 'mg-pop .35s .75s cubic-bezier(.3,1.6,.5,1) both' }} />
          <Ring c={c} r={rp + d * 0.01} w={d * 0.02} col={G1} delay={0.8} seed={sv + 2} />
          <Ring c={c} r={rp - 3} w={2.4} col={accent} delay={0.95} seed={sv + 4} />
        </>)}
        <Rise c={c} r={rp} n={18} seed={sv} delay={1.2} />
      </Wrap>
    );
  }

  // 6: ink seal circle: one fast ensō, then inner runes stamp in, then the picture
  const rr = d * 0.545;
  return (
    <Wrap cx={cx} cy={cy} S={S} out={out}>
      {src0}
      {svg(<>
        <path d={ringPath(c, c, rr, sv, 0.012)} fill="none" stroke={INK} strokeWidth={d * 0.042} strokeLinecap="round" style={draw(len(rr), 0.38, 0.2)} />
        <path d={ringPath(c, c, rr + d * 0.012, sv + 5, 0.02)} fill="none" stroke={INK} strokeWidth={d * 0.016} strokeLinecap="round" strokeDasharray={`${len(rr) * 0.7} ${len(rr)}`} style={{ ['--len' as string]: len(rr), animation: 'mg-draw .45s .25s ease-out both' } as CSSProperties} opacity={0.8} />
        <path d={ringPath(c, c, rr, sv + 7, 0.004)} fill="none" stroke={G2} strokeWidth={d * 0.008} strokeLinecap="round" style={draw(len(rr), 0.42, 0.3)} />
      </>)}
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} aria-hidden style={{ position: 'absolute', left: c + Math.cos((i / 10) * 6.283 - 1.57) * d * 0.475 - d * 0.03, top: c + Math.sin((i / 10) * 6.283 - 1.57) * d * 0.475 - d * 0.03, width: d * 0.06, height: d * 0.06, animation: `mg-stamp .22s ${0.55 + i * 0.045}s cubic-bezier(.3,1.2,.5,1) both` }}>
          <svg viewBox="-6 -8 12 16" width="100%" height="100%" aria-hidden><path d={glyphPath(sv * 11 + i, 10)} fill="none" stroke={i % 3 === 0 ? '#c93a2b' : INK} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" transform={`rotate(${(i / 10) * 360})`} /></svg>
        </span>
      ))}
      <Pic src={src} rp={rp - d * 0.01} c={c} anim="mg-irisflat .4s 1.0s cubic-bezier(.25,.8,.3,1) both" />
      {svg(<>
        <Ring c={c} r={rp - d * 0.01 + d * 0.008} w={d * 0.02} col={G2} delay={0.95} seed={sv + 2} />
        <Ring c={c} r={rp - d * 0.01 - 3} w={2.2} col={accent} delay={1.05} seed={sv + 4} />
      </>)}
      <Rise c={c} r={rp} n={14} seed={sv} delay={1.1} />
    </Wrap>
  );
}
