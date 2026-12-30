/**
 * The radio player's pure rules (VENUS-DESIGN-V2 section 7; old plan planet-venus.md section 5): up to 60 minutes per programme, RESUME where you stopped, a dial needle for seeking, +-15 s, speed 1 / 1.25 / 1.5.
 * Storage is injected (the core's GET/PUT /v1/me/radio/:workId/position later; localStorage in the lab). Pure, tested.
 */
export const MAX_SEC = 3600;
export const SKIP_SEC = 15;
export const SPEEDS = [1, 1.25, 1.5] as const;
export type Speed = (typeof SPEEDS)[number];
export const nextSpeed = (s: number): Speed => SPEEDS[(Math.max(0, SPEEDS.indexOf(s as Speed)) + 1) % SPEEDS.length];
export const clampPos = (pos: number, dur: number): number => Math.max(0, Math.min(Math.max(0, dur), Number.isFinite(pos) ? pos : 0));
/** +-15 s */
export const skip = (pos: number, dur: number, dir: 1 | -1): number => clampPos(pos + dir * SKIP_SEC, dur);
/** where to start: a position under 5 s or within 10 s of the end starts from the top (a finished programme replays from the start) */
export function resumePoint(saved: number | null | undefined, dur: number): number {
  if (saved == null || !Number.isFinite(saved) || saved < 5) return 0;
  if (saved > dur - 10) return 0;
  return clampPos(saved, dur);
}
/** the dial: the needle sweeps a half circle (-135 .. +135 degrees) over the programme */
export const DIAL_SWEEP = (270 * Math.PI) / 180;
export const secToDial = (sec: number, dur: number): number => (dur > 0 ? (clampPos(sec, dur) / dur - 0.5) * DIAL_SWEEP : -DIAL_SWEEP / 2);
export const dialToSec = (angle: number, dur: number): number => clampPos((Math.max(-DIAL_SWEEP / 2, Math.min(DIAL_SWEEP / 2, angle)) / DIAL_SWEEP + 0.5) * dur, dur);
export type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const key = (workId: string) => `obolo.radio.pos.${workId}`;
/** a position store that writes at most every 5 s of play (and always on pause / leave via `flush`) */
export function createResumeStore(kv: KV) {
  let lastWrite = -Infinity;
  return {
    get: (workId: string): number | null => { const v = Number(kv.getItem(key(workId))); return Number.isFinite(v) && kv.getItem(key(workId)) !== null ? v : null; },
    save(workId: string, pos: number, at: number): boolean { if (at - lastWrite < 5) return false; lastWrite = at; kv.setItem(key(workId), String(Math.round(pos * 10) / 10)); return true; },
    flush(workId: string, pos: number): void { kv.setItem(key(workId), String(Math.round(pos * 10) / 10)); },
  };
}
