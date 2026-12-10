import type { TalkBeat } from '@obolo/shared';
import { moodOf, strongOf, type ChatMood } from './chatFx';

/**
 * How the words of the 演出つよめ lyrics come in (client 2026-12-09 → "far more patterns, more luxurious, never
 * cheap"; components/talk/ChatLyric.tsx). Three composable axes, each a registry so the repertoire keeps growing
 * without touching the component:
 *
 *  - an ENTRANCE (`.cl-<id>`): how one word arrives — slam, zoom punch, glitch, split-flap, starfall, brush stroke …
 *  - a SKIN (`.cs-<id>`, on the whole line): what the letters are made of — gold leaf, chrome, neon, ice, fire, candy,
 *    ink, rune silver, hanko stamp, marker …
 *  - a FAMILY (picked per line from its mood, its sentences' faces and its marks): which skins and entrances suit the
 *    line, which entrance its plain words take and which its "hit" words (shouted / marked / the biggest / the last)
 *    take, the font, the ornaments around it (speed lines, sparkles, a sweat drop, a vein …) and what the whole line
 *    does when a hit lands (a screen shake, a flash, a glow pulse).
 *
 * Each line gets its look once (cached by its key) and never the same skin or family twice in a row, and each speaker
 * leans a little towards their own two skins (their flavour). Rules every entrance keeps: the word's tilt is `--r` (keep
 * it in every transform), its opacity is at least .8 within ~250 ms (a word is never unreadable for longer), no
 * clipping boxes that stay (the glow must not be cut — see LyricBurst.tsx; a brush reveal ends unclipped), and
 * prefers-reduced-motion never reaches this (the calm bubble is used instead). Pure, no DOM: lyricWays.test.ts.
 */

/* ------------------------------------------------------------------ word context & entrances ---- */

export interface LyricCtx {
  /** the word's sentence's face, entrance and shape */
  beat?: TalkBeat;
  /** marked **bold**, ^^big^^ or !!shout!! */
  loud: boolean;
  shout: boolean;
  /** the tokenizer thought it a big word */
  big: boolean;
  /** its place in the line, and the line's length in words */
  index: number;
  count: number;
  text: string;
}
export interface LyricWay {
  id: string;
  /**
   * higher wins among the ways that fit. A way of priority 50 or more is a forced way: it beats the line's family
   * (e.g. a new special entrance for a word); below 50 a way is only a fallback when no family picks it.
   */
  priority: number;
  fits: (c: LyricCtx) => boolean;
  /** size against the line (1 = the line's size) */
  size: number;
  /** no tilt (a calm way) */
  level?: boolean;
  /** each character comes in on its own (only for short words, and never on a slow phone) */
  perChar?: boolean;
  /** it animates the fill colour (outline → fill): only with a skin that has no overlay */
  noOverlay?: boolean;
  /** its CSS: `.cl-<id>` (keyframes prefixed cl<Id> so they never clash); per-character ways style `.cl-<id> .clC` */
  css: string;
}

const ways: LyricWay[] = [];
/** adds (or replaces, by id) a way */
export function registerLyricWay(w: LyricWay) {
  const i = ways.findIndex((x) => x.id === w.id);
  if (i >= 0) ways[i] = w;
  else ways.push(w);
}
export const lyricWays = (): readonly LyricWay[] => ways;
export const lyricWayOf = (id: string): LyricWay | undefined => ways.find((w) => w.id === id);
/** the fallback way for a word (no family): the fitting way with the highest priority; 'pop' always fits */
export function pickLyricWay(c: LyricCtx): LyricWay {
  let best: LyricWay | null = null;
  for (const w of ways) if (w.fits(c) && (!best || w.priority > best.priority)) best = w;
  return best ?? ways.find((w) => w.id === 'pop')!;
}
/** a forced way (priority ≥ 50) that fits this word, if any */
export function forcedLyricWay(c: LyricCtx): LyricWay | null {
  let best: LyricWay | null = null;
  for (const w of ways) if (w.priority >= 50 && w.fits(c) && (!best || w.priority > best.priority)) best = w;
  return best;
}

const R = 'rotate(var(--r, 0deg))';
const E = (id: string, size: number, css: string, o: Partial<LyricWay> = {}): LyricWay => ({ id, priority: 0, fits: () => false, size, css, ...o });

// ---- the repertoire (2026-12-09, round 1 of the polish) ----
// the first four (kept: the fallbacks the rest of the app and the tests know)
registerLyricWay(
  E('pop', 1, `.cl-pop { animation: clPop .3s cubic-bezier(.2,1.4,.4,1) both; }
@keyframes clPop { from { opacity: 0; transform: translateY(.4em) scale(.8) ${R}; } 45% { opacity: 1; } to { opacity: 1; transform: ${R}; } }`, { fits: () => true }),
);
registerLyricWay(
  E('slam', 1.32, `.cl-slam { animation: clSlam .36s cubic-bezier(.2,1.2,.3,1) both; }
@keyframes clSlam { 0% { opacity: 0; transform: scale(2.3) rotate(calc(var(--r, 0deg) * 3)); filter: blur(2px); } 55% { opacity: 1; transform: scale(.9) ${R}; filter: none; } 75% { transform: scale(1.05) ${R}; } 100% { opacity: 1; transform: ${R}; } }`, {
    priority: 30,
    fits: (c) => c.shout || c.beat?.in === 'slam' || c.beat?.shape === 'burst',
  }),
);
registerLyricWay(
  E('flow', 0.8, `.cl-flow { animation: clFlow .5s ease-out both; }
@keyframes clFlow { from { opacity: 0; transform: translateX(-.35em); filter: blur(3px); } 40% { opacity: .85; } to { opacity: .94; transform: none; filter: none; } }`, {
    priority: 20,
    level: true,
    fits: (c) => c.beat?.shape === 'whisper' || c.beat?.in === 'slow' || c.beat?.face === 'sad',
  }),
);
registerLyricWay(
  E('shake', 1, `.cl-shake { animation: clPop .28s ease-out both, clShake .46s .28s ease-in-out 2; }
@keyframes clShake { 0%, 100% { transform: ${R}; } 25% { transform: translateX(-.05em) rotate(-3deg); } 75% { transform: translateX(.05em) rotate(3deg); } }`, {
    priority: 10,
    fits: (c) => c.beat?.in === 'shake',
  }),
);
// the new ways (picked by the line's family, not by fits)
registerLyricWay(
  E('zoom', 1.28, `.cl-zoom { animation: clZoom .3s cubic-bezier(.15,.9,.25,1.15) both; }
@keyframes clZoom { 0% { opacity: 0; transform: scale(3.4) ${R}; filter: blur(6px); } 40% { opacity: 1; filter: blur(0); } 70% { transform: scale(.93) ${R}; } 100% { opacity: 1; transform: ${R}; } }`),
);
registerLyricWay(
  E('glitch', 1.05, `.cl-glitch { animation: clGlitch .34s steps(1, end) both; }
@keyframes clGlitch {
  0% { opacity: 0; transform: translateX(-.2em) skewX(-18deg) ${R}; }
  12% { opacity: 1; transform: translateX(.14em) skewX(12deg) ${R}; text-shadow: -.08em 0 #ff2bd6, .08em 0 #2bf3ff; }
  26% { opacity: .35; transform: translateX(-.06em) ${R}; }
  38% { opacity: 1; transform: translateX(.05em) skewX(-6deg) ${R}; text-shadow: .06em 0 #ff2bd6, -.06em 0 #2bf3ff; }
  56% { transform: translateX(0) ${R}; }
  72% { text-shadow: .025em 0 #ff2bd6, -.025em 0 #2bf3ff; }
  100% { opacity: 1; transform: ${R}; }
}`),
);
registerLyricWay(
  E('bubble', 1.05, `.cl-bubble { animation: clBubble .36s cubic-bezier(.2,1.6,.4,1) both; }
@keyframes clBubble { 0% { opacity: 0; transform: scale(.1) ${R}; } 50% { opacity: 1; transform: scale(1.26) ${R}; } 74% { transform: scale(.94) ${R}; } 100% { opacity: 1; transform: ${R}; } }`),
);
registerLyricWay(
  E('star', 1, `.cl-star { animation: clStar .4s cubic-bezier(.3,1.3,.5,1) both; }
@keyframes clStar { 0% { opacity: 0; transform: translateY(-1.5em) rotate(-24deg) scale(.7); text-shadow: 0 -.5em .4em rgba(255,240,190,.7), 0 -1em .6em rgba(255,240,190,.35); } 45% { opacity: 1; } 70% { transform: translateY(.06em) ${R}; } 100% { opacity: 1; transform: ${R}; } }`),
);
registerLyricWay(
  E('ribbon', 1, `.cl-ribbon { transform-origin: 0 60%; animation: clRibbon .32s cubic-bezier(.2,1.1,.35,1) both; }
@keyframes clRibbon { 0% { opacity: 0; transform: scaleX(0) skewX(-28deg) ${R}; } 40% { opacity: 1; } 70% { transform: scaleX(1.06) skewX(4deg) ${R}; } 100% { opacity: 1; transform: ${R}; } }`),
);
registerLyricWay(
  E('wave', 1, `.cl-wave .clC { display: inline-block; animation: clWaveIn .3s calc(var(--ci, 0) * var(--cstep, 38ms)) cubic-bezier(.2,1.5,.4,1) both, clWave 1.5s calc(.4s + var(--ci, 0) * 90ms) ease-in-out 2; }
@keyframes clWaveIn { from { opacity: 0; transform: translateY(.55em); } 50% { opacity: 1; } to { opacity: 1; transform: none; } }
@keyframes clWave { 0%, 100% { transform: none; } 50% { transform: translateY(-.12em); } }`, { perChar: true }),
);
registerLyricWay(
  E('type', 1, `.cl-type .clC { display: inline-block; animation: clType .16s calc(var(--ci, 0) * var(--cstep, 45ms)) cubic-bezier(.2,1.8,.4,1) both; }
@keyframes clType { 0% { opacity: 0; transform: scale(1.5) translateY(-.08em); } 30% { opacity: 1; } 100% { opacity: 1; transform: none; } }`, { perChar: true, level: true }),
);
registerLyricWay(
  E('flap', 1, `.cl-flap { perspective: 4em; } .cl-flap .clC { display: inline-block; transform-origin: 50% 50%; backface-visibility: hidden; animation: clFlap .3s calc(var(--ci, 0) * var(--cstep, 50ms)) cubic-bezier(.3,1.4,.5,1) both; }
@keyframes clFlap { 0% { opacity: 0; transform: rotateX(-95deg); } 40% { opacity: 1; } 70% { transform: rotateX(16deg); } 100% { opacity: 1; transform: none; } }`, { perChar: true, level: true }),
);
registerLyricWay(
  E('rise', 1.06, `.cl-rise { transform-origin: 50% 100%; animation: clRise .34s cubic-bezier(.2,1.2,.35,1) both; }
@keyframes clRise { 0% { opacity: 0; transform: translateY(.7em) scaleY(1.7) scaleX(.8) ${R}; filter: blur(3px); } 45% { opacity: 1; filter: none; } 72% { transform: translateY(-.04em) scaleY(.95) ${R}; } 100% { opacity: 1; transform: ${R}; } }`, { level: true }),
);
registerLyricWay(
  E('outline', 1.04, `.cl-outline { animation: clOutline .5s ease-out both; }
@keyframes clOutline { 0% { opacity: 0; color: transparent; transform: scale(1.12) ${R}; } 20% { opacity: 1; color: transparent; } 60% { color: transparent; transform: ${R}; } 100% { opacity: 1; transform: ${R}; } }`, { noOverlay: true }),
);
registerLyricWay(
  // a brush stroke from the left: the word is laid down (stretched out of a squeezed, slanted stroke), never revealed
  // through a clip — client 2026-12-10: the clip-path wipe cut the glow into a hard rectangle for its whole entrance
  E('ink', 1.04, `.cl-ink { transform-origin: 0 60%; animation: clInk .36s cubic-bezier(.3,.9,.35,1) both; }
@keyframes clInk { 0% { opacity: 0; transform: translateX(-.14em) skewX(-18deg) scaleX(.45); } 30% { opacity: 1; } 65% { transform: skewX(5deg) scaleX(1.05); } 100% { opacity: 1; transform: ${R}; } }`, { level: true }),
);
registerLyricWay(
  E('shatter', 1.12, `.cl-shatter { animation: clShatter .32s cubic-bezier(.2,1,.3,1) both; }
@keyframes clShatter { 0% { opacity: 0; transform: scale(1.3) skewX(10deg) ${R}; text-shadow: .45em -.3em 0 rgba(255,255,255,.35), -.5em .25em 0 rgba(255,255,255,.3), .2em .45em 0 rgba(255,255,255,.25); filter: blur(1px); } 40% { opacity: 1; } 75% { transform: scale(.96) ${R}; text-shadow: .05em -.03em 0 rgba(255,255,255,.3), -.05em .03em 0 rgba(255,255,255,.25); filter: none; } 100% { opacity: 1; transform: ${R}; } }`),
);
registerLyricWay(
  E('freeze', 1.04, `.cl-freeze { animation: clFreeze .42s ease-out both; }
@keyframes clFreeze { 0% { opacity: 0; transform: scale(1.18) ${R}; filter: blur(6px) brightness(2.2); } 35% { opacity: 1; filter: blur(1px) brightness(1.7); } 60% { filter: none; } 100% { opacity: 1; transform: ${R}; } }`, { level: true }),
);
registerLyricWay(
  E('stamp', 1.18, `.cl-stamp { animation: clStamp .32s cubic-bezier(.25,1.4,.4,1) both; }
@keyframes clStamp { 0% { opacity: 0; transform: scale(2.2) rotate(calc(var(--r, 0deg) * 3 - 6deg)); /* (2.6× at -12° dropped a long word's end below its line, into the log's edge) */ } 45% { opacity: 1; transform: scale(.88) ${R}; } 70% { transform: scale(1.04) ${R}; } 100% { opacity: 1; transform: ${R}; } }`),
);
registerLyricWay(
  E('shine', 1.06, `.cl-shine { animation: clShine .42s ease-out both; }
@keyframes clShine { 0% { opacity: 0; transform: scale(.86) ${R}; filter: brightness(2.6) blur(2px); } 30% { opacity: 1; filter: brightness(1.8); } 100% { opacity: 1; transform: ${R}; filter: none; } }`),
);
registerLyricWay(
  // a highlighter swipe behind the word in the speaker's colour (crisp, manga-like — not a soft blob)
  E('splash', 1.1, `/* clPop keeps the tilt: rotate(var(--r)) */ .cl-splash { animation: clPop .3s cubic-bezier(.2,1.4,.4,1) both; }
.cl-splash::before { content: ''; position: absolute; left: .02em; right: .02em; top: .62em; bottom: .26em; z-index: -1; border-radius: .08em .22em .1em .26em; background: var(--mood, #f2b85a); opacity: .5; transform-origin: 0 50%; transform: skewX(-14deg) rotate(-2deg); animation: clSwipe .3s .05s cubic-bezier(.3,1.2,.4,1) both; }
@keyframes clSwipe { from { transform: skewX(-14deg) rotate(-2deg) scaleX(0); opacity: .9; } to { transform: skewX(-14deg) rotate(-2deg); opacity: .5; } }`),
);
registerLyricWay(
  E('flicker', 1, `.cl-flicker { animation: clFlicker .34s linear both; }
@keyframes clFlicker { 0% { opacity: 0; } 10% { opacity: 1; } 18% { opacity: .15; } 30% { opacity: 1; } 40% { opacity: .45; } 52%, 100% { opacity: 1; transform: ${R}; } }`, { level: true }),
);
registerLyricWay(
  E('drop', 1.1, `.cl-drop { transform-origin: 50% 100%; animation: clDrop .36s cubic-bezier(.5,0,.6,1.4) both; }
@keyframes clDrop { 0% { opacity: 0; transform: translateY(-1.3em) ${R}; } 40% { opacity: 1; } 62% { transform: translateY(0) scaleY(.74) scaleX(1.2) ${R}; } 82% { transform: scaleY(1.08) scaleX(.95) ${R}; } 100% { opacity: 1; transform: ${R}; } }`),
);
registerLyricWay(
  // (client 2026-12-10: from -200° a long word stood on end while still big and swung below its line — past the talk
  // log's edge, cut flat there; from -110° it is still small when it passes upright)
  E('spin', 1.08, `.cl-spin { transform-origin: 50% 50%; animation: clSpin .38s cubic-bezier(.2,1.2,.35,1) both; }
@keyframes clSpin { 0% { opacity: 0; transform: rotate(-110deg) scale(.12); } 50% { opacity: 1; } 78% { transform: rotate(calc(var(--r, 0deg) + 8deg)) scale(1.08); } 100% { opacity: 1; transform: ${R}; } }`),
);

/** the lasting motions a hit word may keep, on its inner `.clW` (newest line only; never on a slow phone) */
export type LyricHold = 'throb' | 'float' | 'jitter';
export const LYRIC_HOLDS_CSS = `
.clHold-throb .clW { animation: clThrob 1.5s .45s ease-in-out 3; }
.clHold-float .clW { animation: clFloat 2.1s .45s ease-in-out 2; }
.clHold-jitter .clW { animation: clJitter .11s .38s linear 7; }
.clFaded .clW, .clLite .clW { animation: none !important; }
@keyframes clThrob { 0%, 100% { transform: none; } 50% { transform: scale(1.07); } }
@keyframes clFloat { 0%, 100% { transform: none; } 50% { transform: translateY(-.09em); } }
@keyframes clJitter { 0%, 100% { transform: none; } 25% { transform: translate(-.025em, .02em); } 75% { transform: translate(.025em, -.02em); } }
`;

/* ------------------------------------------------------------------------------------ skins ---- */

export interface LyricSkin {
  id: string;
  /** the line's font (the app's loaded families only) */
  font?: string;
  /** the letters are painted by an overlay copy (::after) — entrances that animate the fill can't be used */
  overlay?: boolean;
  /** the plain word's colour (white when unset) */
  ink?: string;
  /** the outline colour */
  stroke?: string;
  /** a glow / shadow stack to replace the speaker-colour glow; `C` is the speaker's colour */
  glow?: string;
  css: string;
}
const skins: LyricSkin[] = [];
export function registerLyricSkin(s: LyricSkin) {
  const i = skins.findIndex((x) => x.id === s.id);
  if (i >= 0) skins[i] = s;
  else skins.push(s);
}
export const lyricSkins = (): readonly LyricSkin[] => skins;
export const lyricSkinOf = (id: string): LyricSkin => skins.find((s) => s.id === id) ?? skins[0];

const ROUND = "'M PLUS Rounded 1c', 'Hiragino Maru Gothic ProN', 'Hiragino Sans', sans-serif";
const MINCHO = "'Shippori Mincho', 'Hiragino Mincho ProN', serif";
const HAND = "'Klee One', 'Hiragino Maru Gothic ProN', sans-serif";
const MARKER = "'Yusei Magic', 'M PLUS Rounded 1c', 'Hiragino Maru Gothic ProN', sans-serif";

/** an overlay skin: the copy (data-t) painted with a gradient over the outlined base letters */
const over = (id: string, grad: string, extra = '') => `.cs-${id} .clG::after { content: attr(data-t); position: absolute; inset: 0; -webkit-text-stroke: 0; color: transparent; background: ${grad}; -webkit-background-clip: text; background-clip: text; text-shadow: none; pointer-events: none; ${extra} }`;

registerLyricSkin({ id: 'plain', font: ROUND, css: '' });
registerLyricSkin({
  id: 'gold',
  font: ROUND,
  overlay: true,
  ink: '#8a5a12',
  stroke: 'rgba(40,18,2,.9)',
  glow: '0 0 18px rgba(255,200,90,.55), 0 3px 0 rgba(30,12,0,.6)',
  css:
    over('gold', 'linear-gradient(100deg, transparent 0 38%, rgba(255,255,255,.95) 46%, transparent 54% 100%) no-repeat, linear-gradient(180deg, #fff8d8 0%, #ffd96e 34%, #d89a26 50%, #ffeaa6 66%, #c07f12 100%)', 'background-size: 260% 100%, 100% 100%; background-position: 160% 0, 0 0; animation: csGlint 1.6s .45s ease-in-out 1 both;') +
    `\n@keyframes csGlint { from { background-position: 160% 0, 0 0; } to { background-position: -60% 0, 0 0; } }\n.clLite .cs-gold .clG::after, .clFaded .cs-gold .clG::after { animation: none; background-position: 160% 0, 0 0; }`,
});
registerLyricSkin({
  id: 'chrome',
  font: ROUND,
  overlay: true,
  ink: '#55607d',
  stroke: 'rgba(8,10,24,.92)',
  glow: '0 0 14px rgba(190,210,255,.5), 0 3px 0 rgba(5,6,18,.65)',
  css: over('chrome', 'linear-gradient(180deg, #ffffff 0%, #dfe6f5 30%, #7d8aac 49%, #f4f7ff 53%, #a8b3cf 78%, #ffffff 100%)') + `\n.cs-chrome .clTok { letter-spacing: .03em; }`,
});
registerLyricSkin({
  id: 'neon',
  font: ROUND,
  ink: '#ffffff',
  stroke: 'C',
  // (client 2026-12-10, muddy shadows: the white 2px halo filled the counters of heavy faces — 最 / 高 in Dela Gothic became
  // white blobs; the tube's colour now hugs the letters instead, and the outer haze stays inside GLOW_REACH)
  glow: '0 0 3px C, 0 0 10px C, 0 0 24px C',
  css: `.cs-neon .clTok { -webkit-text-stroke-width: .035em; }`,
});
registerLyricSkin({
  id: 'ice',
  font: ROUND,
  overlay: true,
  ink: '#3d8fc4',
  stroke: 'rgba(4,24,48,.9)',
  glow: '0 0 16px rgba(150,225,255,.75), 0 0 2px #fff, 0 3px 0 rgba(2,14,32,.6)',
  css: over('ice', 'linear-gradient(170deg, #ffffff 0%, #e6f8ff 30%, #9fdcff 55%, #ffffff 62%, #6cc4f5 100%)'),
});
registerLyricSkin({
  id: 'fire',
  font: ROUND,
  overlay: true,
  ink: '#d8501a',
  stroke: 'rgba(48,8,0,.95)',
  glow: '0 0 7px rgba(255,110,30,.75), 0 -3px 12px rgba(255,170,60,.35), 0 3px 0 rgba(30,4,0,.65)',
  css:
    over('fire', 'linear-gradient(0deg, #e0300e 0%, #ff6a22 26%, #ffb43a 52%, #fff1a8 76%, #ffffff 100%)', 'background-size: 100% 160%; background-position: 0 100%; animation: csFire .8s ease-in-out 3 alternate both;') +
    `\n@keyframes csFire { from { background-position: 0 100%; } to { background-position: 0 60%; } }\n.clLite .cs-fire .clG::after, .clFaded .cs-fire .clG::after { animation: none; }`,
});
registerLyricSkin({
  id: 'candy',
  font: MARKER,
  overlay: true,
  ink: '#e86aa0',
  stroke: 'rgba(60,10,40,.88)',
  glow: '0 0 14px rgba(255,170,210,.6), 0 3px 0 rgba(40,6,30,.55)',
  css: over('candy', 'linear-gradient(180deg, #ffffff 0%, #ffe3f0 22%, #ffc2dc 46%, #fff6fb 52%, #c9f3e3 78%, #ffffff 100%)'),
});
registerLyricSkin({
  id: 'ink',
  font: MINCHO,
  ink: '#fff6e2',
  stroke: 'rgba(20,8,4,.92)',
  glow: '0 .05em .12em rgba(0,0,0,.7), 0 0 16px rgba(255,210,140,.5), 0 0 34px rgba(255,190,110,.22)',
  css: `.cs-ink .clTok { font-weight: 800; letter-spacing: .04em; }`,
});
registerLyricSkin({
  id: 'rune',
  font: ROUND,
  overlay: true,
  ink: '#7d8fc8',
  stroke: 'rgba(6,8,30,.9)',
  glow: '0 0 12px rgba(170,200,255,.8), 0 0 30px rgba(120,150,255,.45)',
  css: over('rune', 'linear-gradient(180deg, #ffffff 0%, #dfe8ff 40%, #a9bcff 60%, #f0f4ff 100%)'),
});
registerLyricSkin({
  id: 'stamp',
  font: ROUND,
  ink: 'C',
  stroke: 'rgba(10,4,20,.85)',
  glow: '0 3px 0 rgba(10,4,20,.55)',
  css: `.cs-stamp .clTok { -webkit-text-stroke-width: .06em; }
.cs-stamp .clTok.clHit { color: #fffaf0 !important; -webkit-text-stroke-color: rgba(60,6,10,.7) !important; text-shadow: none !important; }
.cs-stamp .clTok.clHit .clW { padding: .04em .16em .02em; border-radius: .16em; background: var(--mood); box-shadow: inset 0 0 0 .05em rgba(255,250,240,.9), inset 0 0 0 .09em var(--mood), inset 0 0 0 .11em rgba(255,250,240,.55), 0 .06em 0 rgba(10,4,20,.55); }`,
});
registerLyricSkin({
  id: 'marker',
  font: MARKER,
  ink: '#ffffff',
  stroke: 'C',
  glow: '0 4px 0 rgba(10,4,20,.6)',
  css: `.cs-marker .clTok { -webkit-text-stroke-width: .13em; }`,
});
registerLyricSkin({
  id: 'hand',
  font: HAND,
  ink: '#eef2ff',
  stroke: 'rgba(8,6,24,.8)',
  glow: '0 0 14px rgba(170,190,255,.4), 0 2px 0 rgba(6,4,20,.5)',
  css: `.cs-hand .clTok { font-weight: 600; letter-spacing: .05em; }`,
});

/* ----------------------------------------------------------------------------------- families ---- */

export type LyricOrnament = 'speed' | 'sparkle' | 'sweat' | 'vein' | 'gloom' | 'notes' | 'burst' | 'hearts' | 'stars' | 'impact';
export type LyricHitFx = 'shake' | 'flash' | 'pulse' | 'none';
export interface LyricFamily {
  id: string;
  skins: readonly string[];
  /** entrances for the plain words (one is chosen per line, and a second for variety on long lines) */
  base: readonly string[];
  /** entrances for the hit words */
  hit: readonly string[];
  ornaments: readonly LyricOrnament[];
  hitFx: LyricHitFx;
  /** the line's tilt is calm (no per-word tilt) */
  level?: boolean;
  /** the plain words' size (the hits keep their way's size) */
  size?: number;
  /** the SFX word printed by the line (the gag dial at つよめ), picked with no repeat */
  sfx?: readonly string[];
  /** what a hit word keeps doing after it lands */
  hold?: LyricHold;
}
export const LYRIC_FAMILIES: Record<string, LyricFamily> = {
  // a shout, anger, hype: heavy type, zoom punches, the screen shakes on a hit
  punch: { id: 'punch', skins: ['fire', 'chrome', 'stamp', 'marker'], base: ['zoom', 'drop', 'stamp'], hit: ['slam', 'zoom', 'stamp'], ornaments: ['speed', 'impact'], hitFx: 'shake', sfx: ['ドン', 'ドドン', 'バーン', 'ズドン'], hold: 'jitter' },
  // joy, celebration, praise: gold and candy, bubbles and stars, a glow pulse
  bright: { id: 'bright', skins: ['gold', 'candy', 'neon'], base: ['bubble', 'star', 'ribbon', 'spin'], hit: ['shine', 'bubble', 'splash'], ornaments: ['sparkle', 'stars'], hitFx: 'pulse', sfx: ['キラーン', 'パアァ', 'ジャーン'], hold: 'throb' },
  // surprise, shock: electric — glitch, split-flap, a flash
  electric: { id: 'electric', skins: ['neon', 'chrome', 'ice'], base: ['glitch', 'flap', 'flicker'], hit: ['zoom', 'shatter', 'glitch'], ornaments: ['burst', 'speed'], hitFx: 'flash', sfx: ['ビクッ', 'ババーン', 'ドキッ'], hold: 'jitter' },
  // moved, thanks, love: ink and gold leaf, rising strokes, slow and warm
  tender: { id: 'tender', skins: ['ink', 'gold', 'rune'], base: ['ink', 'rise', 'outline'], hit: ['shine', 'rise'], ornaments: ['hearts', 'sparkle'], hitFx: 'pulse', level: true, hold: 'float' },
  // sad, tired, a whisper: small, handwritten or icy, drifting
  blue: { id: 'blue', skins: ['hand', 'ice', 'ink'], base: ['flow'], hit: ['freeze', 'flow'], ornaments: ['gloom'], hitFx: 'none', level: true, size: 0.8, sfx: ['ズーン', 'しょぼん'] },
  // laughter, awkward, a fail: marker and candy, waves and stamps, bouncy
  comic: { id: 'comic', skins: ['marker', 'candy', 'stamp'], base: ['wave', 'bubble', 'type', 'drop'], hit: ['stamp', 'bubble', 'splash'], ornaments: ['sweat', 'notes', 'impact'], hitFx: 'shake', sfx: ['ドッ', 'ワハハ', 'ぷぷっ'], hold: 'throb' },
  // magic, the moon, kororin: rune silver and neon, falling stars
  mystic: { id: 'mystic', skins: ['rune', 'neon', 'gold'], base: ['star', 'outline', 'flicker'], hit: ['shine', 'star'], ornaments: ['stars', 'sparkle'], hitFx: 'pulse', sfx: ['シャラン', 'キラッ'], hold: 'float' },
  // anger (its own heat: a vein and a stamp)
  angry: { id: 'angry', skins: ['fire', 'stamp', 'marker'], base: ['stamp', 'drop'], hit: ['slam', 'stamp'], ornaments: ['vein', 'impact'], hitFx: 'shake', sfx: ['ムカッ', 'ゴゴゴ', 'プンスカ'], hold: 'jitter' },
  // an ordinary line: clean and varied
  chill: { id: 'chill', skins: ['plain', 'chrome', 'marker', 'neon'], base: ['pop', 'ribbon', 'type', 'rise', 'flap'], hit: ['pop', 'splash', 'bubble'], ornaments: [], hitFx: 'none' },
};

/** the family a line belongs to (its mood words first, then its sentences' faces and marks) */
export function familyOf(text: string, beats: readonly TalkBeat[] = [], shout = false): LyricFamily {
  const mood: ChatMood = moodOf(text);
  const F = LYRIC_FAMILIES;
  const faces = beats.map((b) => b.face);
  if (beats.some((b) => b.shape === 'whisper' || b.in === 'slow')) return F.blue;
  switch (mood) {
    case 'angry':
      return F.angry;
    case 'celebrate':
    case 'praise':
    case 'joy':
      return shout ? F.punch : F.bright;
    case 'surprise':
    case 'shock':
      return F.electric;
    case 'moved':
      return F.tender;
    case 'laugh':
    case 'awkward':
    case 'fail':
      return F.comic;
    case 'magic':
      return F.mystic;
    default:
  }
  if (shout || beats.some((b) => b.in === 'slam' || b.shape === 'burst')) return F.punch;
  if (faces.includes('sad')) return F.blue;
  if (faces.includes('surprised')) return F.electric;
  if (beats.some((b) => b.in === 'shake')) return F.comic;
  if (faces.includes('smile') && /[！!]/.test(text)) return F.bright;
  return F.chill;
}

/** the SFX words a mood calls for (before the family's own): a shock is ガーン, a fail is ズコー, never the other way */
export const MOOD_SFX: Partial<Record<ChatMood, readonly string[]>> = {
  shock: ['ガーン', 'ガビーン', 'ズーン'],
  fail: ['ズコー', 'ドテッ', 'ズルッ'],
  laugh: ['ドッ', 'ワハハ', 'ぷぷっ', 'どっかーん'],
  awkward: ['アセアセ', 'てへっ', 'ギクッ'],
  surprise: ['ビクッ', 'ババーン', 'ドキッ'],
  celebrate: ['パンパカパーン', 'ジャーン', 'パアァ'],
  praise: ['キラーン', 'ジャーン', 'ドヤァ'],
  angry: ['ムカッ', 'ゴゴゴ', 'プンスカ'],
  moved: ['じーん', 'ほわぁ'],
};

/* ------------------------------------------------------------------------------- line styles ---- */

export interface LineStyle {
  family: string;
  skin: string;
  /** the plain words' entrances (the first, then the second every few words on a long line) */
  base: [string, string];
  /** the hit words' entrance */
  hit: string;
  ornament: LyricOrnament | null;
  hitFx: LyricHitFx;
  sfx: string | null;
  level: boolean;
  size: number;
  hold: LyricHold | null;
  /** an earned peak: the line's hit reaction, its SFX word and the hits' lasting motion play only on one */
  peak: boolean;
}

/**
 * pure: is this line a peak? A shout, a slammed / burst sentence, a strong feeling (repeated marks, a celebration, thanks,
 * praise — chatFx.strongOf), a comic mood (laughter, shock, a fail, awkward, anger, surprise), or !? — the ordinary
 * lines keep their look but stay still, so the big moments feel earned.
 */
export function peakOf(text: string, beats: readonly TalkBeat[] = [], shout = false): boolean {
  if (shout || beats.some((b) => b.in === 'slam' || b.shape === 'burst')) return true;
  if (/[!！]{2,}|[?？][!！]|[!！][?？]/.test(text)) return true;
  const mood = moodOf(text);
  // the comic moods are the gags' own moments (ドッ, ガーン, ズコー …)
  if (mood === 'laugh' || mood === 'shock' || mood === 'fail' || mood === 'awkward' || mood === 'angry' || mood === 'surprise') return true;
  return strongOf(text, mood);
}

/** a small, stable hash (a speaker's flavour, a line's seed) */
export function hashOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** a seeded generator (mulberry32) */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** what the last lines used (no skin, no entrance pair and no sfx twice in a row) */
export interface LyricRecent {
  skins: string[];
  bases: string[];
  sfx: string[];
}
export const freshRecent = (): LyricRecent => ({ skins: [], bases: [], sfx: [] });

/**
 * pure: a line's look. `speaker` gives the flavour (two skins of that speaker's own weigh double), `recent` keeps the
 * last lines from repeating (it is updated), `rand` is the line's own seeded generator.
 */
export function pickLineStyle(o: { text: string; beats?: readonly TalkBeat[]; shout?: boolean; speaker?: string; recent?: LyricRecent; rand?: () => number; gag?: boolean }): LineStyle {
  const fam = familyOf(o.text, o.beats ?? [], !!o.shout);
  const rand = o.rand ?? Math.random;
  const recent = o.recent ?? freshRecent();
  const flavour = o.speaker ? hashOf(o.speaker) : 0;
  const allSkins = skins.map((s) => s.id);
  const mine = o.speaker ? [allSkins[flavour % allSkins.length], allSkins[(flavour >>> 8) % allSkins.length]] : [];
  const pick = <T extends string>(list: readonly T[], avoid: readonly string[], weight?: (x: T) => number): T => {
    const pool = list.filter((x) => !avoid.includes(x));
    const from = pool.length ? pool : list;
    const ws = from.map((x) => (weight ? weight(x) : 1));
    let r = rand() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < from.length; i++) if ((r -= ws[i]) < 0) return from[i];
    return from[from.length - 1];
  };
  const skin = pick(fam.skins, recent.skins.slice(-1), (s) => (mine.includes(s) ? 2 : 1));
  const overlay = !!lyricSkinOf(skin).overlay;
  const okWay = (id: string) => !(overlay && lyricWayOf(id)?.noOverlay);
  const bases = fam.base.filter(okWay);
  const b0 = pick(bases.length ? bases : ['pop'], recent.bases.slice(-2));
  const b1 = bases.length > 1 ? pick(bases.filter((x) => x !== b0), []) : b0;
  const hits = fam.hit.filter(okWay);
  const hit = pick(hits.length ? hits : ['pop'], [b0]);
  const ornament = fam.ornaments.length ? fam.ornaments[Math.floor(rand() * fam.ornaments.length)] : null;
  const peak = peakOf(o.text, o.beats ?? [], !!o.shout);
  const words = MOOD_SFX[moodOf(o.text)] ?? fam.sfx;
  const sfx = o.gag && peak && words?.length ? pick(words, recent.sfx.slice(-2)) : null;
  recent.skins.push(skin);
  recent.bases.push(b0);
  if (sfx) recent.sfx.push(sfx);
  for (const k of ['skins', 'bases', 'sfx'] as const) if (recent[k].length > 6) recent[k].splice(0, recent[k].length - 6);
  return { family: fam.id, skin, base: [b0, b1], hit, ornament, hitFx: peak ? fam.hitFx : 'none', sfx, level: !!fam.level, size: fam.size ?? 1, hold: peak ? (fam.hold ?? null) : null, peak };
}

/** the session's memory of the lines' looks: a line keeps its look (by key) and the next ones avoid repeats */
const lineCache = new Map<string, LineStyle>();
const sessionRecent = freshRecent();
export function lineStyleFor(key: string, o: { text: string; beats?: readonly TalkBeat[]; shout?: boolean; speaker?: string; gag?: boolean }): LineStyle {
  const hit = lineCache.get(key);
  if (hit) return hit;
  // the server keeps no memory (one process serves everyone): a first paint there takes the line's own look
  if (typeof window === 'undefined') return pickLineStyle({ ...o, rand: seeded(hashOf(key + o.text)) });
  const s = pickLineStyle({ ...o, recent: sessionRecent, rand: seeded(hashOf(key + o.text)) });
  lineCache.set(key, s);
  if (lineCache.size > 300) lineCache.delete(lineCache.keys().next().value!);
  return s;
}

/** every way's and skin's CSS, once (ChatLyric hoists it into <head>) */
/**
 * how far a word's light may reach past its letters' box (ChatLyric's .clTok padding box: .3em above / below and .16em
 * at the sides of the glyphs) — each word carries an empty box this big (.clTok::after), so nothing that bounds paint
 * by boxes (a filter, a composited layer, a scroll box) can cut its glow into a straight line (client 2026-12-10). px
 * for glows and shadows (their blurs are px), plus em upwards for what scales with the word (the star entrance's smear,
 * 1em + .6em blur). Every skin glow and every entrance's text-shadow must fit: lyricGlow.test.ts reads them all.
 */
export const GLOW_REACH = { px: 34, upEm: 1.3 } as const;

export const lyricWaysCss = () => [...ways.map((w) => w.css), ...skins.map((s) => s.css), LYRIC_HOLDS_CSS].join('\n');
