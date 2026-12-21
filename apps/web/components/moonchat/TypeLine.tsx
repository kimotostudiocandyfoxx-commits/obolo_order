'use client';

import { useMemo, type CSSProperties } from 'react';
import { brushPhrases } from '@/lib/talk/brushType';
import type { RenderPlan } from '@/lib/moonchat/adapter';
import { DEFAULT_REVEAL, SPEED_DEFAULT, SWEEP_MASK, SWEEP_SIZE, revealTiming, type RevealStyle } from '@/lib/moonchat/revealStyle';

/**
 * One line of typography (not a bubble): the manga runs (kanji big, kana small, ！？ big and tilted, moved words) laid out by phrase,
 * each character coming in with the voice's pace (pure CSS delays: no per-frame React work), the line's text effect (pop / shake /
 * fade / rune / sparkle / confetti) on top. Flat colours and a cream outline for legibility: no glow, no emoji.
 * The line is sized from its length so a long one still fits.
 */
export const FONT = "'Kaisei Decol', 'M PLUS Rounded 1c', system-ui, sans-serif";
const FILL = { them: '#fff3d4', me: '#d6ecff' } as const;
const EDGE = '#1d1633';

export const TYPE_CSS = `
@keyframes mc-in{0%{opacity:0;transform:translateY(.35em) scale(1.5)}60%{opacity:1;transform:translateY(-.05em) scale(.96)}100%{opacity:1;transform:none}}
@keyframes mc-fade{0%{opacity:0}100%{opacity:1}}
@keyframes mc-soft{0%{opacity:0}100%{opacity:1}}
@keyframes mc-sfade{0%{opacity:0;transform:translateY(3px) rotate(var(--t,0deg))}100%{opacity:1;transform:translateY(0) rotate(var(--t,0deg))}}
@keyframes mc-swave{0%{opacity:0;transform:translateY(.42em) rotate(var(--t,0deg))}55%{opacity:1;transform:translateY(-.06em) rotate(var(--t,0deg))}100%{opacity:1;transform:translateY(0) rotate(var(--t,0deg))}}
@keyframes mc-ink{0%{opacity:0;color:var(--c0);transform:scale(.92) rotate(var(--t,0deg))}100%{opacity:1;color:var(--c1);transform:scale(1) rotate(var(--t,0deg))}}
@keyframes mc-sweep{0%{-webkit-mask-position:100% 0;mask-position:100% 0}100%{-webkit-mask-position:0% 0;mask-position:0% 0}}
@keyframes mc-rune{0%{opacity:0;transform:rotate(-14deg) scale(.6)}100%{opacity:1;transform:none}}
@keyframes mc-shake{0%,100%{transform:translate(0,0)}25%{transform:translate(-.04em,.02em) rotate(-1.2deg)}75%{transform:translate(.04em,-.02em) rotate(1.2deg)}}
@keyframes mc-bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-.14em)}}
@keyframes mc-jit{0%,100%{transform:translate(0,0)}33%{transform:translate(.03em,-.03em)}66%{transform:translate(-.03em,.03em)}}
@keyframes mc-fall{0%{transform:translateY(-30px) rotate(0);opacity:0}15%{opacity:1}100%{transform:translateY(110px) rotate(300deg);opacity:0}}
@keyframes mc-float{0%{transform:translateY(20px) scale(.5);opacity:0}20%{opacity:.95}100%{transform:translateY(-110px) scale(1);opacity:0}}
@keyframes mc-dab{0%,100%{opacity:0;transform:scale(.4)}40%,60%{opacity:1;transform:scale(1)}}
@media (prefers-reduced-motion: reduce){[data-mc-char]{animation:mc-soft .3s both!important}[data-mc-sweep]{animation:none!important;-webkit-mask-image:none!important;mask-image:none!important}[data-mc-anim]{animation:none!important}}
`;

type Cell = { ch: string; run: number };
export function TypeLine({ plan, base, calm, tone = 'them', delay = 0, instant, atOnce, rv }: { plan: RenderPlan; /** how the characters appear (lib/moonchat/revealStyle): default soft-fade at the default speed */ rv?: { style: RevealStyle; speed: number }; base: number; calm?: boolean; tone?: 'them' | 'me'; /** seconds before the first character (a later chunk of a long message) */ delay?: number; /** no reveal (history): every character shown at once */ instant?: boolean; /** reduced effects: the whole line fades in at once */ atOnce?: boolean }) {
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
  const style: RevealStyle = calm && !atOnce ? 'soft-fade' : rv?.style ?? DEFAULT_REVEAL;
  const timing = useMemo(() => revealTiming(cells.length, style, rv?.speed ?? SPEED_DEFAULT, groups), [cells.length, style, rv?.speed, groups]);
  const sweep = style === 'brush-sweep' && !atOnce && !instant && !calm;
  // reduced effects: the whole line fades in at once (opacity only); otherwise the chosen style (never blur, never glow)
  const anim = atOnce ? 'mc-soft' : calm ? 'mc-sfade' : style === 'soft-wave' ? 'mc-swave' : style === 'ink-wash' ? 'mc-ink' : style === 'soft-fade' || style === 'word-bloom' ? 'mc-sfade' : '';
  const dur = atOnce ? 300 : Math.round(timing.dur * 1000);
  const ease = style === 'soft-wave' ? 'cubic-bezier(.3,.7,.3,1)' : 'ease-out';
  const lineStyle: CSSProperties = { fontFamily: FONT, color: FILL[tone], lineHeight: 1.32, letterSpacing: plan.textFx === 'rune' ? '0.12em' : '0.02em', textAlign: tone === 'me' ? 'right' : 'left', wordBreak: 'keep-all', overflowWrap: 'anywhere' };
  const shake = plan.textFx === 'shake' && !calm;
  return (
    <div data-typeline data-mood={plan.mood} data-fx={plan.textFx ?? ''} style={{ position: 'relative', fontSize: base, ...lineStyle }}>
      <div data-mc-anim data-mc-sweep={sweep ? 1 : undefined} data-reveal={instant ? 'instant' : style} style={sweep ? { WebkitMaskImage: SWEEP_MASK, maskImage: SWEEP_MASK, WebkitMaskSize: SWEEP_SIZE, maskSize: SWEEP_SIZE, WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: '100% 0', maskPosition: '100% 0', animation: `mc-sweep ${timing.total.toFixed(3)}s cubic-bezier(.35,.1,.45,1) ${delay.toFixed(3)}s both` } : shake ? { animation: `mc-shake .12s linear ${Math.min(2.5, plan.seconds)}s 1`, animationIterationCount: Math.round(Math.min(2.5, plan.seconds) / 0.12) } : undefined}>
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
                ['--t' as string]: run.tilt ? `${run.tilt}deg` : '0deg',
                animation: instant || !anim || sweep ? undefined : `${anim} ${dur}ms ${ease} ${(delay + (atOnce ? 0 : timing.delays[ci] ?? 0)).toFixed(3)}s both`,
                WebkitTextStroke: `0.28em ${EDGE}`,
                paintOrder: 'stroke fill',
                // a flat hard drop edge (no blur, no glow): keeps the letters readable on the bright floor as well as the dark sky
                textShadow: `0 0.07em 0 ${EDGE}`,
                color: word === 'impact' ? '#ff9a6a' : word === 'bounce' ? '#ffc65a' : word === 'shake' ? '#ff7f6e' : word === 'glow' ? '#ffb4cc' : word === 'sparkle' ? '#cdb8ff' : FILL[tone],
                textDecoration: word === 'glow' ? 'underline wavy #ffb4cc 0.09em' : undefined,
                textUnderlineOffset: '0.18em',
              };
              if (style === 'ink-wash' && !calm) { const v = st as Record<string, string | number | undefined>; v['--c1'] = st.color; v['--c0'] = word ? st.color : tone === 'me' ? '#8aa0b8' : '#a39a82'; }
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
