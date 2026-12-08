import { masterBus } from '@/lib/onboarding/audio';

/**
 * Client 2026-12-08 (バティがいつも右下に): the shows' own sound — their beats, the works they play — goes through one
 * gain before the shared limiter, so Bati can turn it down while the member talks to him (the duck) and 「音小さく」
 * can set its level. Bati's own voice and the effects bypass it (masterBus directly).
 *  - level: 'small' half, 'mid' full (the default), 'off' silent — kept for this browser
 *  - ducked: while Bati's panel is open
 */
export type ShowLevel = 'small' | 'mid' | 'off';
export const SHOW_LEVELS: readonly ShowLevel[] = ['small', 'mid', 'off'];
export const SHOW_LEVEL_GAIN: Record<ShowLevel, number> = { small: 0.45, mid: 1, off: 0 };
export const SHOW_LEVEL_LABEL: Record<ShowLevel, string> = { small: '小', mid: '中', off: 'オフ' };
/** the beat under Bati's panel: still there, far back */
export const SHOW_DUCK = 0.16;
const KEY = 'obolo.showLevel';

let bus: GainNode | null = null;
let level: ShowLevel | null = null;
let ducked = false;

export function showLevelOf(v: string | null | undefined): ShowLevel {
  return (SHOW_LEVELS as readonly string[]).includes(v ?? '') ? (v as ShowLevel) : 'mid';
}

export function getShowLevel(): ShowLevel {
  if (level) return level;
  try {
    level = showLevelOf(typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY));
  } catch {
    level = 'mid';
  }
  return level;
}

/** the gain the bus should sit at */
export const showGainOf = (l: ShowLevel, duck: boolean) => SHOW_LEVEL_GAIN[l] * (duck ? SHOW_DUCK : 1);

function apply(tau = 0.18) {
  if (!bus) return;
  const c = bus.context;
  bus.gain.cancelScheduledValues(c.currentTime);
  bus.gain.setTargetAtTime(showGainOf(getShowLevel(), ducked), c.currentTime, tau);
}

/** the shows' bus (made on first use, into the shared limiter) */
export function showBus(c: AudioContext): AudioNode {
  if (!bus || bus.context !== c) {
    bus = c.createGain();
    bus.gain.value = showGainOf(getShowLevel(), ducked);
    bus.connect(masterBus(c));
  }
  return bus;
}

export function setShowLevel(l: ShowLevel) {
  level = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    // blocked storage: this page only
  }
  apply(0.12);
}

export function duckShow(on: boolean) {
  if (ducked === on) return;
  ducked = on;
  apply(on ? 0.12 : 0.35);
}
