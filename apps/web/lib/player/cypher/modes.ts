import type { ScaleName, VoicePreset } from './dsp';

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
  voice: VoicePreset;
  /** the placeholder groove (ignored once `beat.src` is set) */
  synth: 'four' | 'boombap' | 'emotrap' | 'lofi';
}

export const CYPHER_MODES: readonly CypherMode[] = [
  {
    id: 'ageage',
    label: 'アゲアゲ',
    blurb: '四つ打ちでブチ上がる。声はキラキラ二重に',
    colour: '#ff5fa2',
    beat: { src: null, bpm: 128, beatsPerBar: 4, introBars: 1, loopBars: 4, key: { root: 'A', scale: 'minor' }, gainDb: -3 },
    voice: 'hype',
    synth: 'four',
  },
  {
    id: 'hiphop',
    label: 'ヒップホップ',
    blurb: 'ブーンバップでラップ。声は低く太く',
    colour: '#f5b942',
    beat: { src: null, bpm: 90, beatsPerBar: 4, introBars: 1, loopBars: 4, key: { root: 'D', scale: 'minor' }, gainDb: -3 },
    voice: 'rapper',
    synth: 'boombap',
  },
  {
    id: 'emo',
    label: 'エモ',
    blurb: 'エモいトラップ。声は高めにオートチューン',
    colour: '#8f7bff',
    beat: { src: null, bpm: 140, beatsPerBar: 4, introBars: 1, loopBars: 4, key: { root: 'F#', scale: 'minor' }, gainDb: -4 },
    voice: 'emo',
    synth: 'emotrap',
  },
  {
    id: 'chill',
    label: 'チル',
    blurb: 'ローファイでゆったり。声はやわらかく',
    colour: '#5fd3c6',
    beat: { src: null, bpm: 82, beatsPerBar: 4, introBars: 1, loopBars: 4, key: { root: 'C', scale: 'major' }, gainDb: -4 },
    voice: 'chill',
    synth: 'lofi',
  },
];

export const modeOf = (id: string): CypherMode => CYPHER_MODES.find((m) => m.id === id) ?? CYPHER_MODES[0];

const NOTES: NoteName[] = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** the root's frequency in the octave 3 (A3 = 220 Hz) — the autotune folds to any octave */
export function rootHz(n: NoteName): number {
  return 220 * Math.pow(2, (NOTES.indexOf(n) - 9) / 12);
}

export const barSeconds = (b: Pick<CypherBeat, 'bpm' | 'beatsPerBar'>) => (60 / b.bpm) * b.beatsPerBar;
export const beatSeconds = (b: Pick<CypherBeat, 'bpm'>) => 60 / b.bpm;
