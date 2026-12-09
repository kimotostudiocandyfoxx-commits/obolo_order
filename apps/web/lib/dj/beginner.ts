/**
 * The Moon booth for first timers (client 2026-12-09: 「初心者のユーザーがDJを楽しいと思えて、簡単にできると思わせたい」).
 * Pure rules — no React, no audio — for:
 *   1. 〔つなぐ〕 — one tap mixes into the other deck over 8 bars like a pro: SYNC, the bass swapped halfway, the crossfader
 *      moved on an equal-power curve, started on the next bar so it lands on the phrase.
 *   2. quantize — pads, hot cues and the scratch wait for the next beat, so any tap sounds on time.
 *   3. 「今！」 — near a 16 / 32-beat phrase boundary the crossfader glows: a good moment to mix.
 *   4. ★ songs that suit the one playing (BPM within ±6%, half / double counted; the Camelot key when known).
 *   5. the 盛り上がりメーター — rises with good transitions, on-beat pads, EQ moves; settles slowly.
 *   6. challenges — short, optional; stars on a clear; stars open new pad sounds (never mana). {bati} offers one at most
 *      once a day.
 */

// --- the beat grid -------------------------------------------------------------------------------------------------------

/** beats from the first beat at track position `pos` (seconds); `baseBpm` = the track's own BPM (before the tempo slider) */
export function beatsAt(pos: number, firstBeat: number, baseBpm: number): number {
  return ((pos - firstBeat) * baseBpm) / 60;
}

/**
 * Real seconds until the next grid line of `grid` beats (1 = the next beat, 4 = the next bar). A tap within `grace`
 * of a line (in beats, just after it) counts as on it: 0.
 */
export function waitToGrid(beats: number, grid: number, effBpm: number, grace = 0.06): number {
  if (effBpm <= 0 || grid <= 0) return 0;
  const into = ((beats % grid) + grid) % grid;
  if (into <= grace) return 0;
  return ((grid - into) * 60) / effBpm;
}

/** 2. quantize: the delay before a tapped sound (seconds), from how far into the beat the leading deck is (0–1) */
export function quantizeDelay(phase: number, effBpm: number | null, on: boolean, grace = 0.08): number {
  if (!on || !effBpm) return 0;
  return waitToGrid(phase, 1, effBpm, grace);
}

// --- 3. the phrase: 「今！」 -----------------------------------------------------------------------------------------------

export const PHRASE_BEATS = 16;
/** the cue lights this many beats before the boundary … */
export const NOW_BEFORE = 2;
/** … and stays this long after it */
export const NOW_AFTER = 0.75;

/** where in the 16-beat phrase the track is, and whether now is a good moment to mix (32 beats = a bigger one) */
export function phraseAt(beats: number): { inPhrase: number; toBoundary: number; now: boolean; big: boolean } {
  const b = Math.max(0, beats);
  const inPhrase = b % PHRASE_BEATS;
  const toBoundary = PHRASE_BEATS - inPhrase;
  const before = toBoundary <= NOW_BEFORE;
  const after = inPhrase <= NOW_AFTER && b >= PHRASE_BEATS;
  const nextIndex = before ? Math.round((b + toBoundary) / PHRASE_BEATS) : Math.floor(b / PHRASE_BEATS);
  return { inPhrase, toBoundary, now: before || after, big: nextIndex % 2 === 0 };
}

// --- 1. 〔つなぐ〕 ---------------------------------------------------------------------------------------------------------

/** 8 bars */
export const AUTO_MIX_BEATS = 32;
/** the LOW knob all the way down (dB, as the console's knob) */
export const LOW_CUT = -26;

/**
 * The mix at `t` (0 = start … 1 = end) when mixing from deck `from` into the other: the crossfader position (0 = A …
 * 1 = B) and both LOW knobs. The incoming deck starts with its bass cut; the crossfader brings it up to the middle over
 * the first half; at half time the basses swap (out goes down, in comes up — never two kicks at once); the second half
 * finishes the crossfade.
 */
export function autoMixAt(t: number, from: 0 | 1): { xf: number; lowOut: number; lowIn: number } {
  const x = Math.max(0, Math.min(1, t));
  const ease = (u: number) => u * u * (3 - 2 * u);
  // 0 → 0.5 over the first half, 0.5 → 1 over the second
  const toward = x < 0.5 ? 0.5 * ease(x / 0.5) : 0.5 + 0.5 * ease((x - 0.5) / 0.5);
  // the bass swap: a short window around half time
  const swap = Math.max(0, Math.min(1, (x - 0.46) / 0.08));
  const lowOut = swap === 0 ? 0 : LOW_CUT * swap;
  const lowIn = swap === 1 ? 0 : LOW_CUT * (1 - swap);
  return { xf: from === 0 ? toward : 1 - toward, lowOut, lowIn };
}

/** where a 〔つなぐ〕 goes: from the deck the crossfader leans to (the louder one) into the other */
export const autoMixFrom = (crossfader: number): 0 | 1 => (crossfader <= 0.5 ? 0 : 1);

/** how long the mix takes at this tempo (seconds) */
export const autoMixSeconds = (effBpm: number | null) => (AUTO_MIX_BEATS * 60) / (effBpm && effBpm > 0 ? effBpm : 120);

// --- 4. songs that suit -------------------------------------------------------------------------------------------------

export const BPM_TOLERANCE = 0.06;

/** a Camelot key ('8A', '12B') → its number and letter, or null */
export function parseCamelot(k: string | null | undefined): { n: number; m: 'A' | 'B' } | null {
  const m = /^\s*(\d{1,2})\s*([AaBb])\s*$/.exec(k ?? '');
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 12 ? { n, m: m[2].toUpperCase() as 'A' | 'B' } : null;
}

/** same key, one step round the wheel, or the relative major / minor */
export function keysFit(a: string | null | undefined, b: string | null | undefined): boolean | null {
  const x = parseCamelot(a);
  const y = parseCamelot(b);
  if (!x || !y) return null;
  if (x.m === y.m) {
    const d = Math.abs(x.n - y.n);
    return d === 0 || d === 1 || d === 11;
  }
  return x.n === y.n;
}

/** BPM within ±6%, counting half / double time */
export function bpmFits(a: number | null | undefined, b: number | null | undefined, tol = BPM_TOLERANCE): boolean {
  if (!a || !b) return false;
  return [b, b * 2, b / 2].some((x) => Math.abs(x / a - 1) <= tol);
}

/** ★: a song that suits the one playing (the key only counts when both are known) */
export function suits(playing: { bpm: number | null; key?: string | null } | null, song: { bpm: number | null; key?: string | null }): boolean {
  if (!playing?.bpm || !song.bpm) return false;
  if (!bpmFits(playing.bpm, song.bpm)) return false;
  return keysFit(playing.key, song.key) !== false;
}

// --- 5. the 盛り上がりメーター --------------------------------------------------------------------------------------------

export type HypeEvent = 'mix' | 'mixNow' | 'padOnBeat' | 'pad' | 'eq' | 'scratch' | 'inSync';
export const HYPE_GAIN: Record<HypeEvent, number> = { mix: 0.22, mixNow: 0.34, padOnBeat: 0.05, pad: 0.02, eq: 0.03, scratch: 0.05, inSync: 0.08 };
/** per second, while music plays (so it settles back unless the member keeps it going) */
export const HYPE_DECAY = 0.012;

export function hypeAdd(h: number, e: HypeEvent): number {
  return Math.min(1, h + HYPE_GAIN[e]);
}
/** a moment passing: settles slowly while music plays, faster in silence */
export function hypeDecay(h: number, dt: number, playing: boolean): number {
  return Math.max(0, h - dt * (playing ? HYPE_DECAY : HYPE_DECAY * 4));
}
/** what the crowd does at this level */
export function crowdMood(h: number): 'calm' | 'sway' | 'jump' | 'wild' {
  return h >= 0.8 ? 'wild' : h >= 0.5 ? 'jump' : h >= 0.2 ? 'sway' : 'calm';
}

// --- 6. challenges ------------------------------------------------------------------------------------------------------

/** what the booth looks like during a challenge (filled by the screen) */
export type ChallengeSnap = {
  /** seconds since the challenge began */
  t: number;
  aPlaying: boolean;
  bPlaying: boolean;
  crossfader: number;
  /** the crossfader went from one side to the other since the start (a full mix) */
  mixed: boolean;
  /** that mix ended inside a 「今！」 window */
  mixedOnNow: boolean;
  /** seconds in phase without SYNC */
  inPhaseFor: number;
  /** SYNC used during this challenge */
  usedSync: boolean;
  /** 〔つなぐ〕 used during this challenge */
  usedAuto: boolean;
  hype: number;
};

export type Challenge = { id: string; title: string; goal: string; seconds: number; done: (s: ChallengeSnap) => boolean };

/** PROVISIONAL wording */
export const CHALLENGES: Challenge[] = [
  { id: 'mix2', title: '2曲をつなごう', goal: '2曲をかけて、クロスフェーダーで反対の曲へ。〔つなぐ〕を使ってもOK', seconds: 60, done: (s) => s.mixed },
  { id: 'beat', title: '拍を手でそろえよう', goal: 'SYNC を使わずに、テンポのつまみで拍を3秒そろえる（BPMが金色に光る）', seconds: 60, done: (s) => !s.usedSync && s.inPhaseFor >= 3 },
  { id: 'now', title: '「今！」でつなごう', goal: 'クロスフェーダーが光った「今！」で、反対の曲へつなぐ', seconds: 60, done: (s) => s.mixedOnNow },
  { id: 'hype', title: 'パッドで盛り上げよう', goal: '拍に合わせてパッドを鳴らして、盛り上がりメーターを満タン近くまで', seconds: 45, done: (s) => s.hype >= 0.85 },
];

/** stars for a clear: by the time left (half or more → ★★★, a quarter → ★★, else ★) */
export function starsFor(c: Challenge, t: number): 1 | 2 | 3 {
  const left = (c.seconds - t) / c.seconds;
  return left >= 0.5 ? 3 : left >= 0.25 ? 2 : 1;
}

/** one check: cleared (with stars), out of time, or still going */
export function challengeTick(c: Challenge, s: ChallengeSnap): { kind: 'clear'; stars: 1 | 2 | 3 } | { kind: 'timeout' } | { kind: 'going'; left: number } {
  if (c.done(s)) return { kind: 'clear', stars: starsFor(c, s.t) };
  if (s.t >= c.seconds) return { kind: 'timeout' };
  return { kind: 'going', left: Math.max(0, Math.ceil(c.seconds - s.t)) };
}

/** the stars kept per challenge (the best one) */
export type Stars = Record<string, number>;
export function keepStars(prev: Stars, id: string, n: number): Stars {
  return (prev[id] ?? 0) >= n ? prev : { ...prev, [id]: n };
}
export const totalStars = (s: Stars) => Object.values(s).reduce((a, b) => a + b, 0);

/** the pad sounds stars open (never mana) — variations of the booth's own synthesised sounds */
export type PadUnlock = { id: string; stars: number; label: string; base: 'horn' | 'laser' | 'clap' | 'impact'; rate: number };
export const PAD_UNLOCKS: PadUnlock[] = [
  { id: 'hornHigh', stars: 3, label: 'ハイホーン', base: 'horn', rate: 1.26 },
  { id: 'laserDeep', stars: 6, label: 'ディープレーザー', base: 'laser', rate: 0.75 },
  { id: 'clapFast', stars: 9, label: 'クイック拍手', base: 'clap', rate: 1.5 },
  { id: 'impactBig', stars: 12, label: 'ビッグインパクト', base: 'impact', rate: 0.8 },
];
export const unlockedPads = (stars: Stars) => PAD_UNLOCKS.filter((u) => totalStars(stars) >= u.stars);

/** {bati} offers 「今日のチャレンジ、やってみる？」 at most once a day (asked = that day; a no keeps him quiet for it) */
export function shouldOffer(asked: string | null | undefined, today: string, anyLeft: boolean): boolean {
  return anyLeft && asked !== today;
}
/** today's challenge: the first without three stars, rotating by day so it isn't always the same */
export function todaysChallenge(stars: Stars, today: string): Challenge | null {
  const open = CHALLENGES.filter((c) => (stars[c.id] ?? 0) < 3);
  if (!open.length) return null;
  const n = [...today].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  return open[n % open.length];
}
/** the local calendar day as 'YYYY-MM-DD' */
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
