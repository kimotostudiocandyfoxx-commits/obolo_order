import { barSeconds, beatSeconds, downbeatOf, type CypherBeat } from './modes';
import { phraseBreaks } from '@/lib/story/phrases';

/**
 * Saturn サイファーモード's timing (client 2026-12-07: 「読み上げるタイミングもビートにぴったり」「長めの投稿はちゃんと
 * 分けられる」「読み終わってから次の人に行く」). Pure — tested in plan.test.ts.
 *
 *  1. a take is cut into phrases at its pauses (silence ≥ MIN_GAP_S), short bits merged so each phrase is at most
 *     about a bar long (a long post becomes several phrases)
 *  2. the round's first phrase starts on a bar line; each next phrase starts on the next grid line (a beat, or half a
 *     beat in the fast modes) after the last one ended, with a short breath; a phrase that would end just past a beat
 *     is stretched a little (±8 %) to land on it instead of waiting a whole extra beat
 *  3. the next person comes in on the next BEAT after the last one finished (client 2026-12-07, demo 1: 「人と人の
 *     あいだが空く」 — waiting for the next bar left ~2.4 s gaps), after a breath of half a beat
 */

/** how a person's phrases and the hand-offs sit on the beat */
export interface Grid {
  /** the first phrase of this person: on a bar line (the round's first) or on the next beat */
  entry?: 'bar' | 'beat';
  /** the step between a person's own phrases, as a share of a beat (1 = on beats, 0.5 = on eighths) */
  phraseStep?: number;
  /**
   * fit each phrase's end onto a beat by stretching it a little (the cypher). The record race turns it off
   * (client 2026-12-07: 「カタカタ」 — the stretch ran on the page right as a kororin was picked); phrases still start on
   * the grid, and never overlap
   */
  fit?: boolean;
}

export interface Phrase {
  /** start / end in the take, seconds */
  from: number;
  to: number;
}

export interface Placed extends Phrase {
  /** seconds after the cypher's beat start (the beat's own time) */
  at: number;
  /** time-stretch factor for this phrase (1 = as is) */
  stretch: number;
}

export const MIN_GAP_S = 0.22;
export const MAX_STRETCH = 0.08;

/** loudness envelope every 10 ms (RMS) */
export function envelope(x: Float32Array, sr: number, hopS = 0.01): Float32Array {
  const hop = Math.max(1, Math.round(sr * hopS));
  const n = Math.ceil(x.length / hop);
  const e = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let s = 0;
    const a = f * hop;
    const b = Math.min(x.length, a + hop);
    for (let k = a; k < b; k++) s += x[k] * x[k];
    e[f] = Math.sqrt(s / Math.max(1, b - a));
  }
  return e;
}

/**
 * The take's phrases: sounding runs split at pauses ≥ MIN_GAP_S, then neighbours merged while the merge stays under
 * `maxS` (about a bar). Leading / trailing silence trimmed.
 */
export function phrasesOf(env: Float32Array, hopS: number, maxS: number): Phrase[] {
  let top = 0;
  for (const v of env) top = Math.max(top, v);
  if (top <= 0) return [];
  const on = Array.from(env, (v) => v > top * 0.08);
  const runs: Phrase[] = [];
  let s = -1;
  let quiet = 0;
  const gapF = Math.round(MIN_GAP_S / hopS);
  for (let f = 0; f <= on.length; f++) {
    const live = f < on.length && on[f];
    if (live) {
      if (s < 0) s = f;
      quiet = 0;
    } else if (s >= 0) {
      quiet++;
      if (quiet >= gapF || f === on.length) {
        const end = f - quiet + 1;
        if (end - s >= 3) runs.push({ from: s * hopS, to: end * hopS });
        s = -1;
        quiet = 0;
      }
    }
  }
  // merge short neighbours up to maxS
  const out: Phrase[] = [];
  for (const r of runs) {
    const last = out[out.length - 1];
    if (last && r.to - last.from <= maxS && r.from - last.to < 0.6) last.to = r.to;
    else out.push({ ...r });
  }
  // a single run longer than ~1.6 bars is cut at its quietest point (a run-on post with no pauses)
  const cut: Phrase[] = [];
  for (const p of out) {
    let q = p;
    while (q.to - q.from > maxS * 1.6) {
      const a = Math.round((q.from + maxS * 0.6) / hopS);
      const b = Math.round((q.from + maxS * 1.1) / hopS);
      let best = a;
      for (let f = a; f <= b && f < env.length; f++) if (env[f] < env[best]) best = f;
      cut.push({ from: q.from, to: best * hopS });
      q = { from: best * hopS, to: q.to };
    }
    cut.push(q);
  }
  return cut;
}

/** the time of the next grid line (step seconds, lines at origin + k·step) at or after `t` */
export const nextGrid = (t: number, step: number, origin = 0) => origin + Math.ceil((t - origin) / step - 1e-6) * step;

/**
 * Lays one person's phrases on the beat, starting at or after `from` (beat time). Returns the placed phrases and the
 * time their last phrase ends.
 */
export function placePerson(phrases: Phrase[], beat: CypherBeat, from: number, grid: Grid = {}): { placed: Placed[]; end: number } {
  const bar = barSeconds(beat);
  const b1 = beatSeconds(beat);
  const step = b1 * (grid.phraseStep ?? 1);
  const placed: Placed[] = [];
  const origin = downbeatOf(beat);
  let t = nextGrid(from, (grid.entry ?? 'bar') === 'bar' ? bar : b1, origin);
  let end = t;
  phrases.forEach((p, i) => {
    const len = p.to - p.from;
    const at = i === 0 ? t : nextGrid(end + Math.min(step, b1) / 2, step, origin);
    let stretch = 1;
    // landing: the phrase ends just past a beat → squeeze it onto that beat (and just short → stretch onto it)
    const natural = at + len;
    const onBeat = Math.round((natural - at) / b1) * b1;
    if (onBeat > 0 && grid.fit !== false) {
      const f = onBeat / len;
      if (Math.abs(f - 1) <= MAX_STRETCH) stretch = f;
    }
    placed.push({ ...p, at, stretch });
    end = at + len * stretch;
  });
  return { placed, end };
}

export interface Turn {
  /** the person's index in the cypher */
  who: number;
  placed: Placed[];
  /** their first and last moment in beat time */
  start: number;
  end: number;
}

/** the breath between one person's last word and the next person's first (beat time, before snapping to the beat) */
export const handoffFrom = (end: number, beat: CypherBeat) => end + beatSeconds(beat) / 2;

/**
 * A whole round: everyone in order — the first on the bar line at or after `startAt` (the beat's drop), each next one
 * on the beat after the last one finished (half a beat of breath). `phraseStep` as in Grid.
 */
export type Round = Turn[] & { cut?: { from: number; to: number } };

export function planRound(takes: Phrase[][], beat: CypherBeat, startAt: number, o: { phraseStep?: number; cutBeforeLast?: boolean } = {}): Round {
  const turns: Round = [];
  let t = startAt;
  const live = takes.map((p, who) => ({ p, who })).filter((x) => x.p.length);
  live.forEach(({ p: phrases, who }, k) => {
    // the beat cut before the last person (3+ people): they come in on a bar line after up to a bar of silence
    if (o.cutBeforeLast && k === live.length - 1 && turns.length >= 2) {
      const { at, cut } = lastEntry(turns[turns.length - 1].end, beat);
      const { placed, end } = placePerson(phrases, beat, at, { entry: 'bar', phraseStep: o.phraseStep });
      turns.push({ who, placed, start: placed[0].at, end });
      turns.cut = cut;
      return;
    }
    const { placed, end } = placePerson(phrases, beat, t, { entry: turns.length ? 'beat' : 'bar', phraseStep: o.phraseStep });
    turns.push({ who, placed, start: placed[0].at, end });
    t = handoffFrom(end, beat);
  });
  return turns;
}

// --- client 2026-12-07 (cypher 3): the drop, the beat cut before the last person, captions -----------

/**
 * The intro's drop: the beat plays filtered (muffled) from its start until the first voice, then opens all at once on
 * that bar line; the last 3 beats before it count down 3·2·1 on the screen. `firstAt` is the first bar line a voice
 * may start on (the client's rapper beat: its drop at 4.08 s; a placeholder: after its one intro bar).
 */
export function introOf(beat: CypherBeat): { firstAt: number; countFrom: number } {
  const firstAt = downbeatOf(beat);
  return { firstAt, countFrom: Math.max(0, firstAt - 3 * beatSeconds(beat)) };
}

/**
 * The last person's entry with the beat cut: they come in on a bar line, and the beat drops out from just after the
 * person before them finished until that bar line — at most one bar, at least a beat (a bar line closer than a beat
 * moves one bar on).
 */
export function lastEntry(prevEnd: number, beat: CypherBeat): { at: number; cut: { from: number; to: number } } {
  const bar = barSeconds(beat);
  const b1 = beatSeconds(beat);
  let at = nextGrid(handoffFrom(prevEnd, beat), bar, downbeatOf(beat));
  if (at - prevEnd < b1) at += bar;
  return { at, cut: { from: Math.max(prevEnd + 0.1, at - bar), to: at } };
}

/**
 * Captions that follow the voice (client 2026-12-07: not cut by text length): the post's words are shared out over the
 * take's phrases by how long each phrase actually SOUNDS (its voiced seconds); each cut moves to a natural break
 * (、。！？ or a space) when one is near.
 */
export function splitWords(words: string, voiced: number[]): string[] {
  const w = words.trim();
  const n = voiced.length;
  if (!n) return [];
  if (!w || n === 1) return [w, ...Array<string>(n - 1).fill('')];
  const total = voiced.reduce((s, v) => s + Math.max(0, v), 0);
  const chars = Array.from(w);
  const N = chars.length;
  const breakAfter = (i: number) => i > 0 && i < N && /[。！？!?、,，\s]/.test(chars[i - 1]);
  // client 2026-12-14 (「ってい ます。」): with no punctuation near, cut between phrases (文節, BudouX) — never inside a word
  const phrases = phraseBreaks(w);
  const phraseAfter = (i: number) => i > 0 && i < N && phrases.has(i - 1) && !/^[、。！？!?ー〜っ]/.test(chars[i] ?? '');
  const nearest = (target: number, ok: (i: number) => boolean, reach: number) => {
    for (let d = 0; d <= reach; d++) {
      if (ok(target + d)) return target + d;
      if (ok(target - d)) return target - d;
    }
    return -1;
  };
  const cuts: number[] = [];
  let acc = 0;
  for (let k = 0; k < n - 1; k++) {
    acc += total > 0 ? Math.max(0, voiced[k]) / total : 1 / n;
    const target = Math.round(acc * N);
    const reach = Math.max(1, Math.round((N / n) * 0.3));
    let best = nearest(target, breakAfter, reach);
    if (best < 0) best = nearest(target, phraseAfter, Math.max(reach, 6));
    if (best < 0) best = target;
    const prev = cuts[cuts.length - 1] ?? 0;
    cuts.push(Math.min(N, Math.max(prev, best)));
  }
  const out: string[] = [];
  let from = 0;
  for (const c of [...cuts, N]) {
    out.push(chars.slice(from, c).join('').trim());
    from = c;
  }
  return out;
}

/** how many steps a phrase's "words said so far" curve keeps */
export const CURVE_POINTS = 16;

/**
 * A phrase's voiced seconds and its "words said" curve: CURVE_POINTS + 1 values from 0 to 1 — the share of the
 * phrase's voiced frames heard by each equal step of its length (energy-based: a pause inside a phrase holds the
 * caption still, a fast run moves it on quickly).
 */
export function voicedCurve(env: Float32Array, hopS: number, p: Phrase): { voiced: number; curve: number[] } {
  let top = 0;
  for (const v of env) top = Math.max(top, v);
  const a = Math.max(0, Math.floor(p.from / hopS));
  const b = Math.min(env.length, Math.ceil(p.to / hopS));
  const on: number[] = [];
  for (let f = a; f < b; f++) on.push(top > 0 && env[f] > top * 0.08 ? 1 : 0);
  const sum = on.reduce((s, v) => s + v, 0);
  const curve: number[] = [0];
  for (let k = 1; k <= CURVE_POINTS; k++) {
    const upto = Math.round((k / CURVE_POINTS) * on.length);
    let s = 0;
    for (let f = 0; f < upto; f++) s += on[f];
    curve.push(sum ? s / sum : k / CURVE_POINTS);
  }
  return { voiced: sum * hopS, curve };
}

/** the share of a phrase's words heard at u (0..1 of its length), from its curve */
export function saidAt(curve: number[] | undefined, u: number): number {
  const x0 = Math.max(0, Math.min(1, u));
  if (!curve?.length) return x0;
  const x = x0 * (curve.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const at = (k: number) => curve[Math.min(curve.length - 1, k)];
  return at(i) * (1 - f) + at(i + 1) * f;
}
