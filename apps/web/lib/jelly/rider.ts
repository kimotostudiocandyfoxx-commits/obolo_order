/**
 * Which rider sits on whose jelly (pure). A member's own seated mini (the per-member mini job's "no vehicle" variant)
 * when they have one; else a stable sample rider by their id, so a home never shows an empty bell.
 */
import { designFor } from './jelly';

export interface RiderPick {
  /** the member's own picture url, or null for a sample */
  own: string | null;
  /** index of the sample to use when `own` is null or fails to load */
  sample: number;
}

/** `own`: the member's seated, vehicle-free mini (author.mini.rider); anything else is not used (a mini baked on its own boat would double the vehicle) */
export function pickRider(memberId: string, own: string | null | undefined, sampleCount: number): RiderPick {
  const ok = typeof own === 'string' && /^(https?:\/\/|\/)/.test(own) && !/\.(svg)(\?|$)/i.test(own);
  return { own: ok ? own! : null, sample: designFor(memberId, sampleCount) };
}
