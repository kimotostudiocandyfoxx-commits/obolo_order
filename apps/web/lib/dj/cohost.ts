/**
 * The Moon DJ booth's co-host (client 2026-12-09: the radio magic turns the phone into a DJ booth, {bati} as co-host in a
 * corner). Pure: which line {bati} says when, so the booth component only plays it (mini voice) and shows it.
 *
 *  - ON AIR: a jingle line at once.
 *  - between segments: when the member has talked a while and then the music takes over (a pause in the voice), or the
 *    crossfader crosses to the other deck — a short cheer, never more often than COOLDOWN, never the same twice in a row.
 *  - the end: 「放送できたよ」.
 * PROVISIONAL wording (the story chat may replace it).
 */

export const COHOST_LINES = {
  start: ['オンエア！今夜も月から、おとどけ！', 'さあ、はじまるよ。月の放送局！', 'マイクの準備、OK！いってみよう！'],
  cheer: ['いい感じ！', 'その曲、最高！', 'ノッてきた！', 'ナイストーク！', 'つぎ、いこう！', 'みんな、聴いてる？'],
  end: ['放送できたよ'],
} as const;

/** seconds between two cheers at least */
export const COHOST_COOLDOWN = 22;
/** the member's voice counts as a segment after this many seconds of talk … */
export const SEGMENT_TALK = 6;
/** … ended by this many seconds of silence */
export const SEGMENT_PAUSE = 3.5;

export type CohostState = {
  /** seconds since ON AIR */
  t: number;
  /** when the last cheer was said (seconds since ON AIR), -Infinity for none */
  lastCheer: number;
  /** the last cheer's index (no repeat) */
  lastIndex: number;
  /** seconds of talk in the current segment */
  talk: number;
  /** seconds since the voice last sounded */
  quiet: number;
  /** which side of the crossfader was audible last time (0 = A, 1 = B) */
  side: 0 | 1;
};

export const cohostStart = (): CohostState => ({ t: 0, lastCheer: -Infinity, lastIndex: -1, talk: 0, quiet: 0, side: 0 });

/** a stable pick from a list, never the same index as `not` (when there is a choice) */
export function pickLine(list: readonly string[], seed: number, not = -1): { line: string; index: number } {
  if (!list.length) return { line: '', index: -1 };
  let i = Math.abs(Math.floor(seed)) % list.length;
  if (i === not && list.length > 1) i = (i + 1) % list.length;
  return { line: list[i], index: i };
}

/**
 * One step of the booth (called a few times a second while ON AIR): `dt` seconds passed, the member was speaking or not,
 * the crossfader is at `fader` (0 = A … 1 = B). Returns the next state and a cheer to say, if any.
 */
export function cohostStep(s: CohostState, dt: number, speaking: boolean, fader: number, seed: number): { state: CohostState; say: string | null } {
  const t = s.t + dt;
  let talk = speaking ? s.talk + dt : s.talk;
  const quiet = speaking ? 0 : s.quiet + dt;
  const side: 0 | 1 = fader > 0.6 ? 1 : fader < 0.4 ? 0 : s.side;
  const segmentDone = talk >= SEGMENT_TALK && quiet >= SEGMENT_PAUSE;
  const crossed = side !== s.side;
  if (segmentDone) talk = 0;
  const ready = t - s.lastCheer >= COHOST_COOLDOWN && t >= 8;
  if ((segmentDone || crossed) && ready) {
    const { line, index } = pickLine(COHOST_LINES.cheer, seed, s.lastIndex);
    return { state: { t, lastCheer: t, lastIndex: index, talk, quiet, side }, say: line };
  }
  return { state: { ...s, t, talk, quiet, side }, say: null };
}

/** mm:ss for the ON AIR clock */
export function onAirClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** the booth's songs: your own first, then ones kept from others, then samples; never one the maker closed to radio */
export function deckOrder<T extends { from: 'mine' | 'saved' | 'sample'; allowRadio?: boolean }>(songs: readonly T[]): T[] {
  const rank = { mine: 0, saved: 1, sample: 2 } as const;
  return songs.filter((s) => s.from !== 'mine' || s.allowRadio !== false).sort((a, b) => rank[a.from] - rank[b.from]);
}
