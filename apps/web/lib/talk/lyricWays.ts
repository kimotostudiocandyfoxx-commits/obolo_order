import type { TalkBeat } from '@obolo/shared';

/**
 * How a word of the 演出つよめ lyrics comes in (client 2026-12-09; components/talk/ChatLyric.tsx) — a registry, so the
 * repertoire can grow pattern by pattern (more entrances, motions and styles are to come in later passes) without
 * touching the component: each way says when it fits a word (its sentence's face / entrance / shape, its marks, where
 * it falls), how big it is, and its own CSS (an entrance animation on `.cl-<id>`, optionally a lasting motion). The
 * fitting way with the highest priority wins; 'pop' always fits.
 *
 * Rules every way keeps: the word's tilt is `--r` (keep it in every transform), the speaker's colour is the word's
 * `color` / glow (set by the component), no clipping boxes or per-word layers (the glow must not be cut — see
 * LyricBurst.tsx), and prefers-reduced-motion never reaches this (the calm bubble is used instead).
 */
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
  /** higher wins among the ways that fit */
  priority: number;
  fits: (c: LyricCtx) => boolean;
  /** size against the line (1 = the line's size) */
  size: number;
  /** no tilt (a calm way) */
  level?: boolean;
  /** its CSS: `.cl-<id>` (and any keyframes it needs, prefixed cl<Id> so they never clash) */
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
/** the way a word comes in */
export function pickLyricWay(c: LyricCtx): LyricWay {
  let best: LyricWay | null = null;
  for (const w of ways) if (w.fits(c) && (!best || w.priority > best.priority)) best = w;
  return best ?? ways.find((w) => w.id === 'pop')!;
}
/** every way's CSS, once (ChatLyric hoists it into <head>) */
export const lyricWaysCss = () => ways.map((w) => w.css).join('\n');

// ---- the first repertoire (2026-12-09) ----
registerLyricWay({
  id: 'pop',
  priority: 0,
  fits: () => true,
  size: 1,
  css: `.cl-pop { animation: clPop .32s cubic-bezier(.2,1.4,.4,1) both; }
@keyframes clPop { from { opacity: 0; transform: translateY(.4em) scale(.8) rotate(var(--r, 0deg)); } to { opacity: 1; transform: rotate(var(--r, 0deg)); } }`,
});
registerLyricWay({
  id: 'slam',
  priority: 30,
  // a shout, a slammed sentence, a burst
  fits: (c) => c.shout || c.beat?.in === 'slam' || c.beat?.shape === 'burst',
  size: 1.32,
  css: `.cl-slam { animation: clSlam .38s cubic-bezier(.2,1.2,.3,1) both; }
@keyframes clSlam { 0% { opacity: 0; transform: scale(2.1) rotate(calc(var(--r, 0deg) * 3)); } 60% { opacity: 1; transform: scale(.92) rotate(var(--r, 0deg)); } 100% { opacity: 1; transform: rotate(var(--r, 0deg)); } }`,
});
registerLyricWay({
  id: 'flow',
  priority: 20,
  // a whisper, a slow sentence, a sad one: small, drifting in
  fits: (c) => c.beat?.shape === 'whisper' || c.beat?.in === 'slow' || c.beat?.face === 'sad',
  size: 0.78,
  level: true,
  css: `.cl-flow { animation: clFlow .6s ease-out both; }
@keyframes clFlow { from { opacity: 0; transform: translateX(-.35em); filter: blur(3px); } to { opacity: .92; transform: none; filter: none; } }`,
});
registerLyricWay({
  id: 'shake',
  priority: 10,
  // a shaky sentence (joy or nerves): pops, then wobbles twice
  fits: (c) => c.beat?.in === 'shake',
  size: 1,
  css: `.cl-shake { animation: clPop .3s ease-out both, clShake .5s .3s ease-in-out 2; }
@keyframes clShake { 0%, 100% { transform: rotate(var(--r, 0deg)); } 25% { transform: translateX(-.05em) rotate(-3deg); } 75% { transform: translateX(.05em) rotate(3deg); } }`,
});
