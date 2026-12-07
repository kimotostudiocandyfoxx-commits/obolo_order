import type { ScaleName, VoicePreset } from './dsp';
import { AGEAGE_BEATS, CHILL_BEATS, EMO_BEATS, HIPHOP_BEATS } from '../beatPool';

/**
 * Saturn サイファーモード's beats (client 2026-12-07: 「ビートは試しにこっちで用意する」). One entry per mode; the
 * picker shows them in this order. To swap in the client's real beat, drop the file in /public/planets/beats/ and set
 * `beat.src` (and its BPM / bars / intro / key if they differ) — nothing else changes. Until then `src` is null and
 * the engine plays the placeholder loop synthesised from `synth` (lib/player/cypher/beats.ts). docs/show-modes/beat-spec.md
 * tells the client exactly what to deliver.
 */
export interface CypherBeat {
  /** the beat file (WAV / MP3 / M4A) or null = the synthesised placeholder */
  src: string | null;
  bpm: number;
  beatsPerBar: number;
  /** bars before the loop starts (played once): the first voice comes in on the bar right after it */
  introBars: number;
  /** bars in the loop (after the intro) */
  loopBars: number;
  /** the key: root note name (C, C#, D … B) and scale — the autotune snaps to it */
  key: { root: NoteName; scale: ScaleName };
  /** level trim for the beat, dB (the voices sit on top) */
  gainDb: number;
  /**
   * a real track (not a short loop): the first bar line the voices may start on (seconds into the file) — every bar
   * line is this plus whole bars — and the loop taken when a round outlasts the track (seconds, on bar lines).
   * Unset: the intro bars' end, and intro → intro + loopBars (the placeholders).
   */
  downbeat?: number;
  loop?: { from: number; to: number };
}

export type NoteName = 'C' | 'C#' | 'D' | 'D#' | 'E' | 'F' | 'F#' | 'G' | 'G#' | 'A' | 'A#' | 'B';

export interface CypherMode {
  id: 'ageage' | 'hiphop' | 'emo' | 'chill';
  /** the picker's label */
  label: string;
  /** one line under the label */
  blurb: string;
  /** the mode's colour (picker card, spotlight, ring) */
  colour: string;
  beat: CypherBeat;
  /**
   * client 2026-12-07 (「毎回同じ曲だと飽きる」): the beats this mode rotates through — each run takes one at random, never
   * the one played last (`withBeat`). Unset: always `beat`.
   */
  beats?: readonly CypherBeat[];
  voice: VoicePreset;
  /**
   * several voices to pick from (client 2026-12-07, ラッパー: 「全部同じじゃなく」): each kororin gets one at random
   * for the whole round. Unset: everyone `voice`.
   */
  voices?: readonly VoicePreset[];
  /** the mode's own background picture (else the room / the dark stage) */
  background?: string;
  /** where the background's own stage (its record) sits: centre height as a share of the picture (the ring goes there) */
  stageY?: number;
  /**
   * how fast the kororins rap: their takes are time-compressed by this factor, pitch kept (client 2026-12-07, demo 1:
   * 「ビートが速いので喋る人もテンポを早めに」). 1 = as recorded.
   */
  speed: number;
  /** the step between one person's phrases, as a share of a beat (0.5 = on eighths: tighter, for the fast modes) */
  phraseStep: number;
  /** how far the beat dips under a voice, dB (the words on top) */
  duckDb: number;
  /** the placeholder groove (ignored once `beat.src` is set) */
  synth: 'four' | 'boombap' | 'emotrap' | 'lofi';
}

export const CYPHER_MODES: readonly CypherMode[] = [
  {
    id: 'ageage',
    label: 'アゲアゲ',
    blurb: '四つ打ちでブチ上がる。声はキラキラ二重に',
    colour: '#ff5fa2',
    beat: AGEAGE_BEATS[0],
    beats: AGEAGE_BEATS,
    voice: 'hype',
    speed: 1.08,
    phraseStep: 0.5,
    duckDb: -2.5,
    // client 2026-12-07 (a stage per beat): the festival main stage on Saturn (design/cast/cypher/stage-ageage)
    background: '/planets/saturn/cypher-ageage.webp',
    stageY: 0.665,
    synth: 'four',
  },
  {
    id: 'hiphop',
    label: 'ラッパー',
    blurb: 'ヒップホップのビートでラップ。声はコロリンごとに変身',
    colour: '#f5b942',
    // the client's beat (2026-12-07): 113 s, 89.0 BPM (scripts/show-modes/analyse-beat.py + a fit on the kick and
    // snare); the full beat drops on the bar at 4.084 s — the first kororin comes in right there; 40 bars later
    // (111.95 s, the track's last bar line) it goes back to that drop
    beat: {
      src: '/planets/saturn/beats/rapper.mp3',
      bpm: 89.0,
      beatsPerBar: 4,
      introBars: 1,
      loopBars: 40,
      key: { root: 'D', scale: 'minor' },
      // demo 1 (client): the voices were not on top of the beat — the beat down a little and dipped under each voice
      // demo 3 (client 2026-12-07: 「効果音を足すほどビートと声の音が悪くなる」): measured, the beat sat ~10 dB under the
      // voices and pumped 3.5 dB with each turn. Now the beat stays near its own level and only dips a little.
      gainDb: -2,
      downbeat: 4.084,
      loop: { from: 4.084, to: 4.084 + 40 * (240 / 89) },
    },
    // the client's beat stays one of the rapper beats; the ACE-Step placeholders rotate with it
    beats: [
      { src: '/planets/saturn/beats/rapper.mp3', bpm: 89.0, beatsPerBar: 4, introBars: 1, loopBars: 40, key: { root: 'D', scale: 'minor' }, gainDb: -2, downbeat: 4.084, loop: { from: 4.084, to: 4.084 + 40 * (240 / 89) } },
      ...HIPHOP_BEATS,
    ],
    voice: 'rapper',
    // demo 1 (client 2026-12-07): the 2nd voice (MIKIE⭐︎DRILL on 'robot') could not be understood — the robot is out of
    // the pool and every other voice keeps the words clear (milder pitch moves, light grit, the dry voice mixed in)
    voices: ['rapper', 'deep', 'anon', 'phone', 'grit', 'slap'],
    // 1.22 smeared the words a little; 1.15 keeps the rap fast and the consonants clean
    speed: 1.15,
    phraseStep: 0.5,
    duckDb: -2.5,
    // client 2026-12-07 (pick 6: a stage per beat): the night street / back alley (design/cast/cypher/stage-street),
    // chosen over the earlier night club stage (cypher-rapper.webp) — it reads as "street" at a glance
    background: '/planets/saturn/cypher-street.webp',
    stageY: 0.6,
    synth: 'boombap',
  },
  {
    id: 'emo',
    label: 'エモ',
    blurb: 'エモいトラップ。声は高めにオートチューン',
    colour: '#8f7bff',
    beat: EMO_BEATS[0],
    beats: EMO_BEATS,
    voice: 'emo',
    speed: 1.05,
    phraseStep: 1,
    duckDb: -2.5,
    // client 2026-12-07 (a stage per beat): the rainy neon city (design/cast/cypher/stage-emo)
    background: '/planets/saturn/cypher-emo.webp',
    stageY: 0.595,
    synth: 'emotrap',
  },
  {
    id: 'chill',
    label: 'チル',
    blurb: 'ローファイでゆったり。声はやわらかく',
    colour: '#5fd3c6',
    beat: CHILL_BEATS[0],
    beats: CHILL_BEATS,
    voice: 'chill',
    speed: 1,
    phraseStep: 1,
    duckDb: -2,
    // client 2026-12-07 (a stage per beat): the sunset rooftop (design/cast/cypher/stage-chill)
    background: '/planets/saturn/cypher-chill.webp',
    stageY: 0.62,
    synth: 'lofi',
  },
];

export const modeOf = (id: string): CypherMode => CYPHER_MODES.find((m) => m.id === id) ?? CYPHER_MODES[0];

const NOTES: NoteName[] = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** the root's frequency in the octave 3 (A3 = 220 Hz) — the autotune folds to any octave */
export function rootHz(n: NoteName): number {
  return 220 * Math.pow(2, (NOTES.indexOf(n) - 9) / 12);
}

/** the first bar line voices may start on, seconds into the beat file */
export const downbeatOf = (b: CypherBeat) => b.downbeat ?? b.introBars * barSeconds(b);
/** the loop region, seconds into the beat file */
export const loopOf = (b: CypherBeat) => b.loop ?? { from: b.introBars * barSeconds(b), to: (b.introBars + b.loopBars) * barSeconds(b) };

/** each singer's voice for one round: the mode's pool, shuffled and dealt so neighbours differ */
export function dealVoices(mode: CypherMode, n: number, rnd: () => number = Math.random): VoicePreset[] {
  const pool = mode.voices?.length ? [...mode.voices] : [mode.voice];
  const out: VoicePreset[] = [];
  let bag: VoicePreset[] = [];
  for (let i = 0; i < n; i++) {
    if (!bag.length) {
      bag = [...pool];
      for (let k = bag.length - 1; k > 0; k--) {
        const j = Math.floor(rnd() * (k + 1));
        [bag[k], bag[j]] = [bag[j], bag[k]];
      }
      // never the same voice twice in a row across a reshuffle
      if (out.length && bag.length > 1 && bag[bag.length - 1] === out[out.length - 1]) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
    out.push(bag.pop()!);
  }
  return out;
}

export const barSeconds =(b: Pick<CypherBeat, 'bpm' | 'beatsPerBar'>) => (60 / b.bpm) * b.beatsPerBar;
export const beatSeconds = (b: Pick<CypherBeat, 'bpm'>) => 60 / b.bpm;

/** the beat played last per pool (this page), so a pool never plays the same beat twice in a row */
const lastBeat = new Map<string, string>();
const LAST_KEY = 'obolo.beat.last.';

/**
 * This run's mode with one of its pool's beats (`pool`, else `mode.beats`) picked at random — never the one played last
 * in the same `scope` (remembered for the page, and per viewer in localStorage where it works). A mode without a pool
 * comes back as it is. `rnd` is for tests.
 */
export function withBeat(mode: CypherMode, scope: string = mode.id, pool: readonly CypherBeat[] | undefined = mode.beats, rnd: () => number = Math.random): CypherMode {
  if (!pool || pool.length === 0) return mode;
  let last = lastBeat.get(scope) ?? null;
  if (last == null) {
    try {
      last = globalThis.localStorage?.getItem(LAST_KEY + scope) ?? null;
    } catch {
      last = null;
    }
  }
  const choices = pool.length > 1 ? pool.filter((b) => (b.src ?? '') !== last) : pool;
  const beat = choices[Math.min(choices.length - 1, Math.floor(rnd() * choices.length))];
  lastBeat.set(scope, beat.src ?? '');
  try {
    globalThis.localStorage?.setItem(LAST_KEY + scope, beat.src ?? '');
  } catch {
    // private mode / blocked storage: the page memory still avoids a repeat
  }
  return { ...mode, beat };
}
