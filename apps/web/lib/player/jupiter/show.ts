import type { CypherMode } from '../cypher/modes';
import { barSeconds, beatSeconds, withBeat } from '../cypher/modes';
import { CHILL_BEATS, JUPITER_FLY_BEATS, JUPITER_PARTY_BEATS, RIDE_JUPITER_BEATS } from '../beatPool';
import { flapSeconds } from '../../planetTemplate/jupiter';

/**
 * Jupiter ショータイム (client 2026-12-07: 「木星の世界観にあった木製プロペラ機…蝶が飛んでいて虫取り網でキャッチしたら
 * アートが表示される」, modes A and B picked from the concept sheet). Pure logic (no DOM): the beats, the two modes, the
 * butterfly waves, their fluttering paths, the catch test and the tilt mapping.
 *
 *  - A 「そらをとぶ」: a side view, the forest scrolls right→left; the plane flies freely up / down / left / right.
 *  - B 「大樹をのぼる」: the camera climbs the giant trunk; the plane moves left / right (and a little up / down).
 *
 * A wave of butterflies (each carrying one artwork not seen yet) arrives on a bar line right after the last reveal ended;
 * touch one with the net → its artwork is revealed (the gold frame + the maker's cut-in) for REVEAL_BARS; the others fly
 * off and come back in later waves. A round ends when every artwork was seen once. No scores, no combos — the works first.
 */

/** how the plane flies in a stretch of the journey: sideways (the sky, the dive, the forest floor) or up the trunk */
export type ShowModeId = 'sky' | 'tree';

/**
 * Client 2026-12-07 (after R55): A and B felt too alike as two modes, so they are one controlled journey, and a second,
 * hands-free mode joins it (like Saturn's レース and サイファー):
 *  - 「森の旅」 (動かして遊ぶ): sky → dive into the forest → the forest floor → up the great tree → out into the sky → …
 *  - 「パーティー」 (見て楽しむ): you sit on a forest throne; the makers run up on the beat and flip their artwork open.
 */
export type ShowPlay = 'journey' | 'party';

export interface ShowMode {
  id: ShowPlay;
  label: string;
  /** what kind of fun it is */
  sub: string;
  blurb: string;
}

export const SHOW_MODES: readonly ShowMode[] = [
  // audit 2026-12-07: every planet's picker reads the same — 見て楽しむ first (and chosen), then 動かして遊ぶ
  { id: 'party', label: 'パーティー', sub: '見て楽しむ', blurb: '森の玉座で待っていると、みんながアートを持ってやってくる' },
  { id: 'journey', label: '森の旅', sub: '動かして遊ぶ', blurb: '空から森へ、地面を走って大樹をのぼる。アートを運ぶ蝶をつかまえよう' },
];

/** the journey's stretches, in order (it loops) */
export type JourneySec = 'sky' | 'dive' | 'floor' | 'climb';
export const JOURNEY: readonly JourneySec[] = ['sky', 'dive', 'floor', 'climb'];
/** artworks seen in one stretch before the journey moves on */
export const PER_SECTION = 2;
/** a cross-fade between two stretches (s); no butterflies come during it */
export const TRANS_S = 1.6;
/** the dive takes this long to reach the forest floor (s) */
export const DIVE_S = 7;
export const SECTION_LABEL: Readonly<Record<JourneySec, string>> = { sky: 'そらをとぶ', dive: '森へダイブ！', floor: '森の地面', climb: '大樹をのぼる' };

export const nextSection = (s: JourneySec): JourneySec => JOURNEY[(JOURNEY.indexOf(s) + 1) % JOURNEY.length];
/** the plane flies sideways everywhere but up the trunk */
export const flightOf = (s: JourneySec): ShowModeId => (s === 'climb' ? 'tree' : 'sky');
/**
 * How far down the camera is (0 = the sky, 1 = the forest floor): the dive goes down over DIVE_S, the floor stays down,
 * the sky (and the climb, which draws its own scene) stay up.
 */
export function depthTarget(s: JourneySec, since: number): number {
  if (s === 'floor') return 1;
  if (s === 'dive') return Math.max(0, Math.min(1, since / DIVE_S));
  return 0;
}

/**
 * How long a reveal stays: REVEAL_BARS, or longer when the maker's voice is longer (whole bars, so the next wave still
 * lands on a bar line). `voice`: its length in seconds (null: no voice).
 */
export function revealLength(mode: CypherMode, voice: number | null): number {
  const base = REVEAL_BARS * barSeconds(mode.beat);
  if (!voice || voice <= 0) return base;
  const bar = barSeconds(mode.beat);
  return Math.max(base, Math.ceil((voice + 0.5) / bar - 1e-6) * bar);
}

/** パーティー: a maker runs up over this many bars before they flip their artwork open on a bar line */
export const PARTY_RUN_BARS = 1;
/** パーティー: the first flip is this many bars after the beat starts (time to see the stage) */
export const PARTY_FIRST_BARS = 2;
/** パーティー: when the next maker flips — on the bar the last reveal ends (they ran up during its last bar) */
export const partyFlipAfter = (revealEnd: number, t0: number, mode: CypherMode) => nextBar(revealEnd, t0, barSeconds(mode.beat));

/**
 * Jupiter's beats (placeholders synthesised in code until the client's own arrive — drop a file in
 * /public/planets/jupiter/beats/ and set `beat.src`, nothing else changes). Built as cypher modes so the same synth
 * (lib/player/cypher/beats.ts) renders them; only the beat fields matter here.
 */
export interface JupiterBeat {
  id: 'sunny' | 'breeze' | 'festival';
  label: string;
  blurb: string;
  colour: string;
  mode: CypherMode;
}

const beatMode = (id: CypherMode['id'], bpm: number, synth: CypherMode['synth'], root: CypherMode['beat']['key']['root']): CypherMode => ({
  id,
  label: '',
  blurb: '',
  colour: '#ffd36b',
  beat: { src: null, bpm, beatsPerBar: 4, introBars: 1, loopBars: 4, key: { root, scale: 'major' }, gainDb: -4 },
  voice: 'dry',
  speed: 1,
  phraseStep: 1,
  duckDb: 0,
  synth,
});

// client 2026-12-07: ACE-Step placeholder tracks (lib/player/beatPool.ts) until the client's production beats arrive —
// ひだまり = bright melodic trance (森の旅), そよかぜ = melodic progressive (the chill pool), もりのまつり = party trance-house
const pooled = (m: CypherMode, pool: readonly CypherMode['beat'][]): CypherMode => ({ ...m, beat: pool[0], beats: pool });

export const JUPITER_BEATS: readonly JupiterBeat[] = [
  { id: 'sunny', label: 'ひだまり', blurb: 'キラキラのトランスで、木もれ日の中を', colour: '#ffcf5a', mode: pooled(beatMode('ageage', 132, 'four', 'E'), [...RIDE_JUPITER_BEATS, ...JUPITER_FLY_BEATS]) },
  { id: 'breeze', label: 'そよかぜ', blurb: 'メロディアスなハウスで、のんびり飛ぶ', colour: '#7fe0b8', mode: pooled(beatMode('chill', 126, 'lofi', 'A'), CHILL_BEATS) },
  { id: 'festival', label: 'もりのまつり', blurb: 'フェスのパーティービートで、にぎやかに', colour: '#ff9fc4', mode: pooled(beatMode('hiphop', 128, 'four', 'B'), JUPITER_PARTY_BEATS) },
];

/** this run's Jupiter beat: one of its pool at random, never the one played last (cypher/modes.ts `withBeat`) */
export const rotateJupiterBeat = (b: JupiterBeat): JupiterBeat => ({ ...b, mode: withBeat(b.mode, `jupiter-${b.id}`) });

export const beatOf = (id: string): JupiterBeat => JUPITER_BEATS.find((b) => b.id === id) ?? JUPITER_BEATS[0];

/** how long one artwork stays revealed, in bars (about 4–6 s on these tempos) */
export const REVEAL_BARS = 2;
/** a wave stays catchable this many bars before its butterflies drift off */
export const WAVE_BARS = 4;
/** butterflies in one wave (fewer when fewer artworks are left) */
export const WAVE_SIZE = 3;
/** a wave is never sprung on you: it arrives at least this long after the last reveal ended */
export const WAVE_GAP_S = 0.6;

/** the first bar line at or after `t` (bar 0 at `t0`) */
export function nextBar(t: number, t0: number, bar: number): number {
  const k = Math.ceil((t - t0) / bar - 1e-6);
  return t0 + Math.max(0, k) * bar;
}

/** when the next wave arrives: the bar line after the last reveal ended (plus a breath) */
export function waveAt(endedAt: number, t0: number, mode: CypherMode): number {
  return nextBar(endedAt + WAVE_GAP_S, t0, barSeconds(mode.beat));
}

/** (kept for callers) a reveal with no voice */
export const revealSeconds = (mode: CypherMode) => REVEAL_BARS * barSeconds(mode.beat);
export const waveSeconds = (mode: CypherMode) => WAVE_BARS * barSeconds(mode.beat);
export { barSeconds, beatSeconds };

/** a small seeded random (the same wave looks the same on a replay of the seed) */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/**
 * The artworks for the next wave: the ones not seen yet, oldest-offered last (missed ones come back), never more than
 * WAVE_SIZE. `offered` counts how often each was offered; fewer offers go first so everyone gets seen.
 */
export function pickWave(left: readonly number[], offered: ReadonlyMap<number, number>, rnd: () => number, size = WAVE_SIZE): number[] {
  const pool = [...left].sort((a, b) => (offered.get(a) ?? 0) - (offered.get(b) ?? 0) || a - b);
  const n = Math.min(size, pool.length);
  const head = pool.slice(0, Math.min(pool.length, n + 1));
  // a little shuffle inside the least-offered group so waves don't always come in the same order
  for (let i = head.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [head[i], head[j]] = [head[j], head[i]];
  }
  return head.slice(0, n);
}

/** one butterfly in flight: where it heads on screen (0…1 fractions), its own flutter phase and speed */
export interface Flyer {
  art: number;
  /** its home spot in the wave, screen fractions */
  hx: number;
  hy: number;
  phase: number;
  /** flutter amplitude, screen fractions */
  amp: number;
  /** when the wave arrived (s, audio clock) */
  t0: number;
  /** caught or gone */
  done: boolean;
  /** which picture (0..2) */
  colour: number;
}

/**
 * The wave's home spots, spread so they never overlap: A across the right two-thirds at three heights; B across the
 * width at three heights above the plane (it climbs toward them).
 */
export function wave(arts: readonly number[], mode: ShowModeId, t0: number, rnd: () => number): Flyer[] {
  const n = arts.length;
  const spots =
    mode === 'sky'
      ? // spread in a wide triangle (client 2026-12-08: they stacked in one column on the right)
        [
          { x: 0.42, y: 0.26 },
          { x: 0.8, y: 0.52 },
          { x: 0.56, y: 0.72 },
        ]
      : [
          { x: 0.24, y: 0.32 },
          { x: 0.5, y: 0.25 },
          { x: 0.76, y: 0.33 },
        ];
  const order = [0, 1, 2].sort(() => rnd() - 0.5).slice(0, n);
  return arts.map((art, i) => ({
    art,
    hx: spots[order[i]].x + (rnd() - 0.5) * 0.06,
    hy: spots[order[i]].y + (rnd() - 0.5) * 0.05,
    phase: rnd() * Math.PI * 2,
    amp: 0.04 + rnd() * 0.03,
    t0,
    done: false,
    colour: Math.floor(rnd() * 3),
  }));
}

/**
 * Where a butterfly is at audio time `t` (screen fractions) and its wing beat (0…1, for the flap): it glides in from
 * off-screen over the first beat (A: from the right; B: from the top), loops lazily around its home spot (two
 * frequencies, so it never looks mechanical), then drifts off when the wave is over (A: to the left; B: up and out).
 */
export function flyerAt(f: Flyer, t: number, mode: ShowModeId, beat: number, life: number): { x: number; y: number; flap: number; alpha: number } {
  const a = t - f.t0;
  const enter = Math.min(1, Math.max(0, a / Math.max(0.4, beat * 1.5)));
  const ease = 1 - Math.pow(1 - enter, 3);
  const leave = Math.max(0, (a - life) / Math.max(0.4, beat * 2));
  const w1 = a * 1.15 + f.phase;
  const w2 = a * 0.53 + f.phase * 1.7;
  let x = f.hx + Math.sin(w1) * f.amp + Math.sin(w2) * f.amp * 0.6;
  let y = f.hy + Math.cos(w1 * 0.9) * f.amp * 0.8 + Math.sin(w2 * 1.3) * f.amp * 0.5;
  if (mode === 'sky') {
    x += (1 - ease) * 0.7 - leave * 1.2;
  } else {
    y += -(1 - ease) * 0.6 - leave * 1.0;
  }
  // the home's wing beat (wflap): open → folded in flapSeconds (0.26–0.38 s, each butterfly its own), and back
  const half = flapSeconds(Math.floor(f.phase * 10));
  const flap = 0.5 + 0.5 * Math.cos((Math.PI * a) / half + f.phase);
  return { x, y, flap, alpha: Math.max(0, Math.min(1, enter * 2)) * (leave > 0.9 ? Math.max(0, 1 - (leave - 0.9) * 5) : 1) };
}

/** off-screen for good (the wave is over and it drifted away) */
export function flyerGone(f: Flyer, t: number, beat: number, life: number): boolean {
  return t - f.t0 > life + Math.max(0.4, beat * 2) * 1.15;
}

/** the net catches a butterfly within this radius (css px) of the net's centre — generous: it should feel easy */
export const catchRadius = (W: number, H: number) => Math.max(42, Math.min(W, H) * (W > H ? 0.09 : 0.115));

/**
 * Where the net's hoop is, relative to the plane (screen fractions): A ahead and a little up, B straight up. Client
 * 2026-12-07 (「小さい」): the plane and the butterflies are bigger, so the net reaches further with them.
 */
export const netOffset = (mode: ShowModeId, wide: boolean): { dx: number; dy: number } =>
  mode === 'sky' ? { dx: wide ? 0.1 : 0.15, dy: wide ? -0.05 : -0.05 } : { dx: 0, dy: wide ? -0.15 : -0.13 };

export function caught(nx: number, ny: number, bx: number, by: number, r: number): boolean {
  const dx = nx - bx;
  const dy = ny - by;
  return dx * dx + dy * dy <= r * r;
}

/**
 * The plane's reach (screen fractions it may fly in): A the whole sky except the very top (the header) and bottom
 * (the foreground leaves); B the width and a band in the lower half (it climbs, the butterflies come from above).
 */
export function reach(mode: ShowModeId): { x0: number; x1: number; y0: number; y1: number } {
  return mode === 'sky' ? { x0: 0.16, x1: 0.74, y0: 0.22, y1: 0.78 } : { x0: 0.2, x1: 0.8, y0: 0.4, y1: 0.78 };
}

/** a critically damped approach of `v` to `target` over dt (s), with a time constant tau (s) — smooth, no overshoot */
export function approach(v: number, target: number, dt: number, tau: number): number {
  return target + (v - target) * Math.exp(-dt / Math.max(1e-3, tau));
}

/** the canvas resolution: the race's ~2.4 MP budget (iPad Safari), lower on a big screen */
export const showBudget = (W: number, H: number, dpr: number) => Math.max(1, Math.min(Math.min(2, dpr || 1), Math.sqrt(2.4e6 / Math.max(1, W * H)), Math.min(W, H) > 700 ? 1.5 : 2));
