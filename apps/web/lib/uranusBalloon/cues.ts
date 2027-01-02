import type { Sample } from '@/lib/planetTemplate/sfx';
import type { Sfx } from '@/lib/planetTemplate/sound';
import type { Mode } from './ride';

/**
 * Which sound My Uranus makes when. Nothing new: `sfx` = the planets' code-made effects (lib/planetTemplate/sfx.ts), `sample` = a recorded effect that is already in the app (Kenney CC0 / 効果音ラボ, docs/sfx/LICENSES.md). Pure table + the mode rule (tested); components/uranusBalloon/sound.ts plays it.
 */
export type Cue = 'start' | 'stepOff' | 'climbOn' | 'door' | 'arrive' | 'comeDown' | 'look' | 'keep' | 'close' | 'table' | 'out';
export const CUES: Record<Cue, { sfx: Sfx } | { sample: Sample; level: number }> = {
  start: { sfx: 'tick' }, stepOff: { sfx: 'puff' }, climbOn: { sfx: 'poyo' }, door: { sfx: 'bell' }, arrive: { sfx: 'chime' }, comeDown: { sfx: 'flutter' }, look: { sfx: 'bubble' }, keep: { sample: 'pickup', level: 0.8 }, close: { sfx: 'tick' }, table: { sfx: 'chip' }, out: { sfx: 'page' },
};
/** the cue of a change of the ride's state */
export const cueOfMode = (from: Mode, to: Mode): Cue | null => (from === to ? null : to === 'dismount' ? 'stepOff' : to === 'mount' ? 'climbOn' : to === 'door' ? 'door' : to === 'nook' ? 'arrive' : null);
/** the wind under the flying Bati: gain 0..1 by speed (silent when standing and on foot) */
export const windOf = (mode: Mode, speed: number, cruise: number): number => (mode === 'ride' ? Math.max(0, Math.min(1, speed / cruise)) ** 1.4 : 0);
