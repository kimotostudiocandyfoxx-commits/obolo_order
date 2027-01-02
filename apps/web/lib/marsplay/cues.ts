import type { Sample } from '@/lib/planetTemplate/sfx';
import type { Sfx } from '@/lib/planetTemplate/sound';
import type { Mode } from './ride';

/** which of the planets' existing effects My Mars plays when (nothing new). Pure table, tested; components/marsplay/MarsPlay.tsx plays it on the shared effects bus */
export type Cue = 'start' | 'stepOff' | 'climbOn' | 'door' | 'arrive' | 'look' | 'keep' | 'close' | 'out';
export const CUES: Record<Cue, { sfx: Sfx } | { sample: Sample; level: number }> = { start: { sfx: 'tick' }, stepOff: { sfx: 'puff' }, climbOn: { sfx: 'poyo' }, door: { sfx: 'bell' }, arrive: { sfx: 'chime' }, look: { sfx: 'bubble' }, keep: { sample: 'pickup', level: 0.8 }, close: { sfx: 'tick' }, out: { sfx: 'page' } };
export const cueOfMode = (from: Mode, to: Mode): Cue | null => (from === to ? null : to === 'dismount' ? 'stepOff' : to === 'mount' ? 'climbOn' : to === 'door' ? 'door' : to === 'watch' ? 'arrive' : null);
