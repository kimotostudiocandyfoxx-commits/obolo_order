import { phraseBreaks } from '@/lib/story/phrases';
import type { CypherMode } from './modes';

/**
 * The Saturn cypher's stage direction (client 2026-12-07: 「もっとクオリティを上げて」 — picked: 1. camera and lights like a
 * music video, 2. words popping on the beat). Pure functions, so the screen only reads numbers each frame (no React
 * state per frame): which shot on which bar, how bright the kick's flash is now, how the crowd bobs, and how a line of
 * words is cut into pieces that pop in as they are heard.
 */

export type ShotKind = 'wide' | 'close' | 'push' | 'tilt' | 'low';

export interface Shot {
  kind: ShotKind;
  /** zoom about the ring's centre */
  scale: number;
  /** pan, as a share of the screen (−1..1, small) */
  x: number;
  y: number;
  /** a slight roll, degrees */
  rot: number;
  /** a hard cut (no easing) — on the first bar of a turn; the other bars ease */
  cut: boolean;
}

const WIDE: Shot = { kind: 'wide', scale: 1, x: 0, y: 0, rot: 0, cut: false };

/**
 * The shot for a bar: a wide shot for the count-in, the beat cut and between turns; on a turn, a hard cut to a close-up
 * of whoever is on the mic, then easing through push / tilt / low angles, with an occasional wide shot every 4th bar so
 * the ring is seen again. Reduced motion: always wide.
 */
export function shotFor(o: { bar: number; active: number; turnBar: number; count: number; cut: boolean; reduced: boolean; seed?: number }): Shot {
  if (o.reduced || o.count > 0 || o.cut || o.active < 0) return WIDE;
  const k = Math.max(0, o.bar - o.turnBar);
  const s = ((o.seed ?? 0) + o.active * 7) % 4;
  if (k === 0) return { kind: 'close', scale: 1.32, x: 0, y: -0.02, rot: 0, cut: true };
  if (k % 4 === 3) return { ...WIDE, cut: false };
  const pool: Shot[] = [
    { kind: 'push', scale: 1.22, x: 0.03, y: 0, rot: -1.2, cut: false },
    { kind: 'tilt', scale: 1.16, x: -0.04, y: 0.01, rot: 2, cut: false },
    { kind: 'low', scale: 1.26, x: 0, y: 0.04, rot: 0, cut: false },
  ];
  return pool[(k + s) % pool.length];
}

/** the beats in a bar where the kick lands, per groove (the flash follows the kick; the snare gives a softer one) */
export function kicksOf(mode: Pick<CypherMode, 'synth' | 'id'>): { kick: number[]; snare: number[] } {
  switch (mode.synth) {
    case 'four':
      return { kick: [0, 1, 2, 3], snare: [] };
    case 'emotrap':
      return { kick: [0], snare: [2] };
    case 'lofi':
      return { kick: [0, 2], snare: [1, 3] };
    default:
      // boom bap (the client's rapper beat): kick on 1 and 3, snare on 2 and 4
      return { kick: [0, 2], snare: [1, 3] };
  }
}

/** the most the flash ever reaches (a gentle glow, never a strobe) and how fast it fades (seconds) */
export const FLASH_MAX = 0.22;
const FLASH_FADE = 0.16;

/**
 * The light's flash now (0..FLASH_MAX): it jumps on a kick (a little on a snare) and fades out fast. `beatInBar` is
 * the beat's place in the bar, `phase` how far into the beat we are, `beatSec` one beat in seconds. Off with reduced
 * motion, during the count-in (just a soft glow) and in the beat cut.
 */
export function flashAt(o: { beatInBar: number; phase: number; beatSec: number; pattern: { kick: number[]; snare: number[] }; reduced: boolean; cut: boolean; count: number }): number {
  if (o.reduced || o.cut) return 0;
  const hit = o.pattern.kick.includes(o.beatInBar) ? 1 : o.pattern.snare.includes(o.beatInBar) ? 0.45 : 0;
  if (!hit) return 0;
  const t = Math.max(0, o.phase) * o.beatSec;
  const v = hit * Math.exp(-t / FLASH_FADE);
  return Math.min(FLASH_MAX, (o.count > 0 ? 0.4 : 1) * FLASH_MAX * v);
}

/** the crowd's bob (0..1) for the two rows: one dips on the beat, the other half a beat later */
export function crowdBob(phase: number, reduced: boolean): [number, number] {
  if (reduced) return [0, 0];
  const a = Math.pow(1 - Math.min(1, phase * 1.4), 2);
  const b = Math.pow(1 - Math.min(1, ((phase + 0.5) % 1) * 1.4), 2);
  return [a, b];
}

export interface LyricToken {
  text: string;
  /** shown bigger, in the singer's colour */
  big: boolean;
  /** a slight tilt it pops in with, degrees (stable per token) */
  rot: number;
}

const MAX_CHUNK = 6;

/**
 * A line of words cut into pieces that pop in one after another: Japanese by word (Intl.Segmenter when there is one),
 * small words glued to the next so each piece reads as a beat, at most ~6 characters. The longest piece, any piece
 * with ！/？ and the last one are the "big" ones. Empty text: no pieces.
 */
export function lyricTokens(text: string): LyricToken[] {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return [];
  let words: string[];
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: 'word' }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
  // client 2026-12-14 (「言ってい｜ます。」): phrases (文節, BudouX) first — a word splitter cuts verbs from their endings
  const phrased = budouxPieces(t);
  if (phrased) {
    words = phrased.filter((s) => s.trim());
  } else if (Seg) {
    words = Array.from(new Seg('ja', { granularity: 'word' }).segment(t), (s) => s.segment).filter((s) => s.trim());
  } else {
    words = t.split(/(?<=[、。！？!?,\s])/).filter((s) => s.trim());
  }
  // glue tiny pieces (particles, punctuation) onto the previous piece, never past ~6 characters
  const out: string[] = [];
  for (const w of words) {
    const last = out[out.length - 1];
    const punct = /^[、。！？!?,…ー〜っ]+$/.test(w);
    const tiny = Array.from(w).length <= 1 || punct;
    // chat 2026-12-09: a sentence's end (！？。) closes its piece — the next word's first kana never glues onto it
    // (「まじで！？す｜ごすぎ」), it starts the next piece instead
    const closed = last !== undefined && /[。！？!?]$/.test(last) && !punct;
    if (last !== undefined && !closed && (tiny || Array.from(last).length + Array.from(w).length <= 3) && Array.from(last).length + Array.from(w).length <= MAX_CHUNK) out[out.length - 1] = last + w;
    else out.push(w);
  }
  // long words split so no piece is huge
  const pieces = out.flatMap((w) => {
    const c = Array.from(w);
    // (audit R54: never cut a real word in the middle — the screen shrinks the words to fit instead; only a run longer
    // than a phone line at the smallest size is split)
    if (c.length <= 12) return [w.trim()];
    const r: string[] = [];
    for (let i = 0; i < c.length; i += MAX_CHUNK) r.push(c.slice(i, i + MAX_CHUNK).join('').trim());
    return r;
  }).filter(Boolean);
  let longest = 0;
  pieces.forEach((p, i) => {
    if (Array.from(p).length > Array.from(pieces[longest]).length) longest = i;
  });
  return pieces.map((p, i) => ({
    text: p,
    big: i === longest && Array.from(p).length >= 3 ? true : /[！？!?]/.test(p) || (i === pieces.length - 1 && pieces.length > 2),
    rot: ((hash(p + i) % 9) - 4) * 1.5,
  }));
}

/**
 * A work's title cut into pieces for the cut-in (client 2026-12-08: まめち｜しき, はつめ｜いか, 灯り｜じゃ — the word
 * splitter cuts kana words in the middle). A title breaks only where it has its own breaks: spaces, 、。！？ and ・ (a
 * ・ or ー stays on the piece before it). Only a run longer than 10 characters is cut further, at the splitter's word
 * edges, into pieces of 4–8 characters, and never just before a small kana, ー or a mark.
 */
export function titleTokens(text: string): LyricToken[] {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const runs = t.split(/(?<=[、。！？!?,・･\s])/).map((x) => x.trim()).filter(Boolean);
  const glued: string[] = [];
  for (const r of runs) {
    const last = glued[glued.length - 1];
    if (last !== undefined && (Array.from(r).length <= 1 || /^[・･ー〜…!?！？、。]+$/.test(r))) glued[glued.length - 1] = last + r;
    else glued.push(r);
  }
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: 'word' }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
  const pieces = glued.flatMap((run) => {
    const chars = Array.from(run);
    if (chars.length <= 10) return [run];
    // stage 1 of the polish (2026-12-14: 「KIMORINのだい / はつめい」): Japanese phrases (BudouX 文節) first — a word segmenter
    // cut a kana word in two; the segmenter only where BudouX is not loaded
    const segs = budouxPieces(run) ?? (Seg ? Array.from(new Seg('ja', { granularity: 'word' }).segment(run), (x) => x.segment) : chars);
    const out: string[] = [];
    let cur = '';
    for (const sg of segs) {
      const n = Array.from(cur).length;
      const startsSmall = /^[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮーー・･、。！？!?]/.test(sg);
      if (n >= 4 && n + Array.from(sg).length > 8 && !startsSmall) {
        out.push(cur);
        cur = sg;
      } else cur += sg;
    }
    if (cur) {
      if (out.length && Array.from(cur).length < 3) out[out.length - 1] += cur;
      else out.push(cur);
    }
    return out;
  });
  let longest = 0;
  pieces.forEach((p, i) => {
    if (Array.from(p).length > Array.from(pieces[longest]).length) longest = i;
  });
  return pieces.map((p, i) => ({ text: p, big: pieces.length > 1 && i === longest, rot: ((hash(p + i) % 9) - 4) * 1.2 }));
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** a run cut at its phrase (文節) breaks (lib/story/phrases), or null when that gives one piece only */
function budouxPieces(run: string): string[] | null {
  const chars = Array.from(run);
  const br = phraseBreaks(run);
  const out: string[] = [];
  let cur = '';
  chars.forEach((c, i) => {
    cur += c;
    if (br.has(i)) {
      out.push(cur);
      cur = '';
    }
  });
  if (cur) out.push(cur);
  return out.length > 1 ? out : null;
}
