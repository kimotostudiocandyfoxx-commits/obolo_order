import { barSeconds, beatSeconds, downbeatOf, type CypherBeat } from './modes';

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
    if (onBeat > 0) {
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
export function planRound(takes: Phrase[][], beat: CypherBeat, startAt: number, o: { phraseStep?: number } = {}): Turn[] {
  const turns: Turn[] = [];
  let t = startAt;
  takes.forEach((phrases, who) => {
    if (!phrases.length) return;
    const { placed, end } = placePerson(phrases, beat, t, { entry: turns.length ? 'beat' : 'bar', phraseStep: o.phraseStep });
    turns.push({ who, placed, start: placed[0].at, end });
    t = handoffFrom(end, beat);
  });
  return turns;
}
