'use client';

import { loopSample, playSample, playSfx, type Sample } from '@/lib/planetTemplate/sfx';
import type { Sfx } from '@/lib/planetTemplate/sound';

/**
 * The record race's sound effects (client 2026-12-07). ONE table: each race moment names a recorded sample from the
 * planet effects (lib/planetTemplate/sfx SAMPLE_URLS → public/sfx/, Kenney CC0) or a code-made effect. Swap a sound by
 * changing its entry here (or the file behind the sample). Everything plays on the effects bus, so mute is respected
 * and the code-made sound stands in until a file is loaded.
 */
export type RaceSfx = 'start' | 'pickup' | 'just' | 'gate' | 'gateBeat';
export const RACE_SFX: Record<RaceSfx, { sample: Sample; level: number } | { code: Sfx }> = {
  start: { sample: 'riser', level: 0.6 },
  pickup: { sample: 'pickup', level: 0.75 },
  just: { sample: 'power', level: 0.85 },
  gate: { sample: 'chime', level: 0.5 },
  gateBeat: { sample: 'confirm', level: 0.55 },
};
/** the kart's hum under the beat (a recorded loop) and its level at cruising speed */
export const RACE_ENGINE: { sample: Sample; level: number } = { sample: 'engine', level: 0.35 };

export function playRaceSfx(kind: RaceSfx): void {
  const e = RACE_SFX[kind];
  if ('sample' in e) playSample(e.sample, e.level);
  else playSfx(e.code);
}

export interface EngineHum {
  /** 1 = cruising; a boost raises it a little */
  set(speed: number): void;
  stop(): void;
}

export function startEngineHum(): EngineHum {
  const h = loopSample(RACE_ENGINE.sample, RACE_ENGINE.level);
  let last = 1;
  return {
    set(speed) {
      if (Math.abs(speed - last) < 0.02) return;
      last = speed;
      h.set(RACE_ENGINE.level * Math.min(1.6, speed));
    },
    stop: () => h.stop(),
  };
}
