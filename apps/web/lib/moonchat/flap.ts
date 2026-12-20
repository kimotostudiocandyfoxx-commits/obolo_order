import { mouthAt, type LipTrack } from '@/lib/rig/lipsync';
import { shapeOf } from './mouth';

/**
 * The mouth-flap swap experiment (owner 12/20: alternating a closed-mouth and an open-mouth sticker of the SAME emotion may look cute and
 * anime-like; too fast looks unnatural). The lip track drives it, but SMOOTHED into a schedule of open/closed swaps:
 *   - hysteresis: opens when the mouth opening reaches OPEN_ON, closes when it falls to OPEN_OFF (no flicker around one value)
 *   - a minimum dwell per picture (default 140 ms; try 100 / 140 / 200 / 260): the picture never changes sooner than that after a swap
 *     (so at most one swap per `dwell`, about one syllable group, however fast the words)
 *   - it ends closed at the end of the line
 * Pure: `flapSchedule` is computed once per line; `flapAt` is a lookup. Modes: 'none' (closed only), 'raw' (the open picture as made),
 * 'head' (the closed picture with only the open one's head region pasted over it).
 */
export type FlapMode = 'none' | 'raw' | 'head';
export const FLAP_DWELL_MS = 140;
export const FLAP_DWELLS = [100, 140, 200, 260] as const;
export const OPEN_ON = 0.5;
export const OPEN_OFF = 0.22;
export type FlapEvent = { t: number; open: boolean };

export function flapSchedule(tr: LipTrack, dwellMs: number = FLAP_DWELL_MS, stepS = 1 / 60): FlapEvent[] {
  const dwell = dwellMs / 1000;
  const ev: FlapEvent[] = [];
  let open = false;
  let since = -1e9;
  for (let t = 0; t <= tr.dur + 0.05; t += stepS) {
    const o = shapeOf(mouthAt(tr, t)).open;
    const want: boolean = open ? o > OPEN_OFF : o >= OPEN_ON;
    if (want !== open && t - since >= dwell) {
      open = want;
      since = t;
      ev.push({ t, open });
    }
  }
  if (open) ev.push({ t: Math.max(since + dwell, tr.dur + 0.05), open: false });
  return ev;
}

/** whether the open picture shows `t` seconds into the line */
export function flapAt(ev: readonly FlapEvent[], t: number): boolean {
  let o = false;
  for (const e of ev) { if (e.t <= t) o = e.open; else break; }
  return o;
}

export const parseFlap = (v: string | null | undefined): FlapMode => (v === 'raw' || v === 'head' ? v : 'none');
export const parseDwell = (v: string | null | undefined): number => { const n = Number(v); return Number.isFinite(n) && n >= 60 && n <= 600 ? n : FLAP_DWELL_MS; };
