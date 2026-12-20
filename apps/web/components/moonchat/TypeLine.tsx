'use client';

import { useMemo, type CSSProperties } from 'react';
import { brushPhrases } from '@/lib/talk/brushType';
import type { RenderPlan } from '@/lib/moonchat/adapter';

/**
 * One line of typography (not a bubble): the manga runs (kanji big, kana small, ！？ big and tilted, moved words) laid out by phrase,
 * each character coming in with the voice's pace (pure CSS delays: no per-frame React work), the line's text effect (pop / shake /
 * fade / rune / sparkle / confetti) on top. Flat colours and a cream outline for legibility: no glow, no emoji.
 * The line is sized from its length so a long one still fits.
 */
export const FONT = "'Kaisei Decol', 'M PLUS Rounded 1c', system-ui, sans-serif";
const INK = '#5a3a22';

export const TYPE_CSS = `
@keyframes mc-in{0%{opacity:0;transform:translateY(.35em) scale(1.5)}60%{opacity:1;transform:translateY(-.05em) scale(.96)}100%{opacity:1;transform:none}}
@keyframes mc-fade{0%{opacity:0;filter:blur(3px)}100%{opacity:1;filter:none}}
@keyframes mc-rune{0%{opacity:0;transform:rotate(-14deg) scale(.6)}100%{opacity:1;transform:none}}
@keyframes mc-shake{0%,100%{transform:translate(0,0)}25%{transform:translate(-.04em,.02em) rotate(-1.2deg)}75%{transform:translate(.04em,-.02em) rotate(1.2deg)}}
@keyframes mc-bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-.14em)}}
@keyframes mc-jit{0%,100%{transform:translate(0,0)}33%{transform:translate(.03em,-.03em)}66%{transform:translate(-.03em,.03em)}}
@keyframes mc-fall{0%{transform:translateY(-30px) rotate(0);opacity:0}15%{opacity:1}100%{transform:translateY(110px) rotate(300deg);opacity:0}}
@keyframes mc-float{0%{transform:translateY(20px) scale(.5);opacity:0}20%{opacity:.95}100%{transform:translateY(-110px) scale(1);opacity:0}}
@keyframes mc-dab{0%,100%{opacity:0;transform:scale(.4)}40%,60%{opacity:1;transform:scale(1)}}
@media (prefers-reduced-motion: reduce){[data-mc-char]{animation:mc-fade .3s both!important}[data-mc-anim]{animation:none!important}}
`;

type Cell = { ch: string; run: number };
export function TypeLine({ plan, base, calm }: { plan: RenderPlan; base: number; calm?: boolean }) {
  const { cells, groups } = useMemo(() => {
    const cells: Cell[] = [];
    plan.runs.forEach((r, ri) => [...r.text].forEach((ch) => cells.push({ ch, run: ri })));
    // phrases (BudouX): a line breaks only between them
    const ph = brushPhrases(plan.text);
    const groups: number[][] = [];
    if (ph.reduce((a, p) => a + [...p].length, 0) === cells.length) {
      let i = 0;
      for (const p of ph) groups.push(Array.from({ length: [...p].length }, () => i++));
    } else groups.push(cells.map((_, i) => i));
    return { cells, groups };
  }, [plan]);
  const n = cells.length || 1;
  const per = Math.min(0.14, plan.seconds / n);
  const anim = calm ? 'mc-fade' : plan.textFx === 'fade' ? 'mc-fade' : plan.textFx === 'rune' ? 'mc-rune' : 'mc-in';
  const dur = plan.textFx === 'fade' ? 520 : 300;
  const lineStyle: CSSProperties = { fontFamily: FONT, color: INK, lineHeight: 1.32, letterSpacing: plan.textFx === 'rune' ? '0.12em' : '0.02em', textAlign: 'left', wordBreak: 'keep-all', overflowWrap: 'anywhere' };
  const shake = plan.textFx === 'shake' && !calm;
  return (
    <div data-typeline data-mood={plan.mood} data-fx={plan.textFx ?? ''} style={{ position: 'relative', fontSize: base, ...lineStyle }}>
      <div data-mc-anim style={shake ? { animation: `mc-shake .12s linear ${Math.min(2.5, plan.seconds)}s 1`, animationIterationCount: Math.round(Math.min(2.5, plan.seconds) / 0.12) } : undefined}>
        {groups.map((g, gi) => (
          <span key={gi} style={{ whiteSpace: 'nowrap', display: 'inline-block' }}>
            {g.map((ci) => {
              const c = cells[ci];
              const run = plan.runs[c.run];
              const word = run.fx && !calm ? run.fx : null;
              const st: CSSProperties = {
                display: 'inline-block',
                fontSize: `${run.scale}em`,
                fontWeight: run.weight,
                transform: run.tilt ? `rotate(${run.tilt}deg)` : undefined,
                animation: `${anim} ${dur}ms cubic-bezier(.2,1.2,.4,1) ${(ci * per).toFixed(3)}s both`,
                WebkitTextStroke: '0.16em #fff6de',
                paintOrder: 'stroke fill',
                color: word === 'impact' ? '#c4452a' : word === 'bounce' ? '#d9822b' : word === 'shake' ? '#b8322a' : word === 'glow' ? '#c4607a' : word === 'sparkle' ? '#7a58c4' : INK,
                textDecoration: word === 'glow' ? 'underline wavy #f2b8c6 0.09em' : undefined,
                textUnderlineOffset: '0.18em',
              };
              const inner = word && (word === 'shake' || word === 'bounce' || word === 'impact') ? (
                <span data-mc-anim style={{ display: 'inline-block', transform: word === 'impact' ? 'scale(1.22)' : undefined, animation: word === 'shake' ? 'mc-jit .18s linear infinite' : word === 'bounce' ? 'mc-bounce .7s ease-in-out infinite' : undefined }}>{c.ch === ' ' ? '\u00a0' : c.ch}</span>
              ) : c.ch === ' ' ? '\u00a0' : c.ch;
              return <span key={ci} data-mc-char style={st}>{inner}</span>;
            })}
          </span>
        ))}
      </div>
      {!calm && plan.textFx === 'sparkle' && <Dabs seed={plan.text.length} w={base * 7} h={base * 2.4} />}
      {!calm && plan.textFx === 'confetti' && <Confetti n={14} />}
    </div>
  );
}

/** tiny flat white brush-dab sparkles over the line (the only sparkle art allowed: no glow) */
function Dabs({ seed, w, h }: { seed: number; w: number; h: number }) {
  const pts = Array.from({ length: 6 }, (_, i) => {
    const r = (q: number) => { const x = Math.sin(seed * 97 + i * 31 + q * 7) * 10000; return x - Math.floor(x); };
    return { x: r(1) * w, y: r(2) * h - h * 0.3, s: 3 + r(3) * 3.5, d: r(4) * 1.6 };
  });
  return (
    <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: -h * 0.25, pointerEvents: 'none', overflow: 'visible' }} aria-hidden>
      {pts.map((p, i) => <path key={i} data-mc-anim d={`M${p.x} ${p.y - p.s} L${p.x + p.s * 0.35} ${p.y - p.s * 0.35} L${p.x + p.s} ${p.y} L${p.x + p.s * 0.35} ${p.y + p.s * 0.35} L${p.x} ${p.y + p.s} L${p.x - p.s * 0.35} ${p.y + p.s * 0.35} L${p.x - p.s} ${p.y} L${p.x - p.s * 0.35} ${p.y - p.s * 0.35} Z`} fill="#fff" stroke="#e7c76a" strokeWidth="1" style={{ transformBox: 'fill-box', transformOrigin: 'center', animation: `mc-dab 1.6s ease-in-out ${p.d.toFixed(2)}s infinite` }} />)}
    </svg>
  );
}

const CONF = ['#f2c14e', '#ef6f86', '#5fc8ff', '#8fd28f', '#c9a0ff'];
function Confetti({ n }: { n: number }) {
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: -20, height: 0, pointerEvents: 'none' }} aria-hidden>
      {Array.from({ length: n }, (_, i) => <i key={i} data-mc-anim style={{ position: 'absolute', left: `${(i * 37) % 100}%`, width: 8, height: 12, background: CONF[i % CONF.length], animation: `mc-fall 1.6s ease-in ${(i % 5) * 0.18}s 1 both` }} />)}
    </div>
  );
}

/** drifting particles beside the figure from the recipe (flat shapes; none in light mode) */
export function Particles({ kind, n = 12 }: { kind: NonNullable<RenderPlan['particles']>; n?: number }) {
  if (kind === 'marks') return null;
  const shape = (i: number) => {
    const c = CONF[i % CONF.length];
    if (kind === 'hearts') return <svg width="22" height="22" viewBox="0 0 40 40"><path d="M20 34 C6 24 5 13 12 10 C16 8.5 19 11 20 14 C21 11 24 8.5 28 10 C35 13 34 24 20 34 Z" fill="#ef6f86" /></svg>;
    if (kind === 'sparkles') return <svg width="18" height="18" viewBox="-10 -10 20 20"><path d="M0 -9 L3 -3 L9 0 L3 3 L0 9 L-3 3 L-9 0 L-3 -3 Z" fill="#fff" stroke="#e7c76a" strokeWidth="1" /></svg>;
    if (kind === 'petals') return <svg width="16" height="12" viewBox="0 0 16 12"><ellipse cx="8" cy="6" rx="8" ry="5" fill="#f7b8c8" /></svg>;
    if (kind === 'rain') return <i style={{ display: 'block', width: 3, height: 18, background: '#7cc4ee', borderRadius: 2 }} />;
    if (kind === 'speed') return <i style={{ display: 'block', width: 3, height: 40, background: '#fff', opacity: 0.8, borderRadius: 2 }} />;
    return <i style={{ display: 'block', width: 9, height: 13, background: c }} />;
  };
  const up = kind === 'hearts' || kind === 'sparkles';
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} data-mc-anim style={{ position: 'absolute', left: `${8 + ((i * 53) % 84)}%`, top: up ? '55%' : '8%', animation: `${up ? 'mc-float' : 'mc-fall'} ${1.8 + (i % 4) * 0.3}s ease-out ${(i % 6) * 0.14}s 1 both` }}>{shape(i)}</span>
      ))}
    </div>
  );
}
