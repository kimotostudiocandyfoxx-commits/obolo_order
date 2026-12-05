/**
 * Client 2026-12-05 (水星の再生画面): swiping between the songs' ships must feel smooth, not choppy. The scenes sit side by
 * side on a track, full height (no boxes, so no dark bands): the middle song's scene over the whole screen and its
 * neighbours just behind it, peeking at the edges. The track follows the finger, then eases out to the next scene (or
 * back); inside each scene the picture moves a little slower than the scene and the record a little faster (a slight
 * depth), the record fading and shrinking as its scene leaves the middle. Everything here is the arithmetic; the player
 * writes the transforms straight to the elements each frame (transform / opacity only).
 */

/** the gap between two scenes' centres, as a share of the screen's width (their edges peek 4% on each side) */
export const TRACK_SPACING = 0.92;
/** how long the ease-out to the next scene (or back) takes */
export const TRACK_SETTLE_MS = 340;

/** the slides kept on the track: the middle song (0), its neighbours (±1) and, for preloading, ±2 — each song once */
export function trackSlots(i: number, n: number): { k: number; at: number }[] {
  if (n <= 0) return [];
  const wrap = (x: number) => ((x % n) + n) % n;
  const out: { k: number; at: number }[] = [];
  const seen = new Set<number>();
  for (const at of [0, 1, -1, 2, -2]) {
    const k = wrap(i + at);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ k, at });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** one slide's look at a drag offset `dx` (px) on a track of spacing `s` (px) */
export function slideAt(at: number, dx: number, s: number): { x: number; image: number; record: number; shade: number; recordAlpha: number; recordScale: number; z: number } {
  const x = at * s + dx;
  const p = s > 0 ? Math.min(1, Math.abs(x) / s) : 0;
  return {
    x,
    // the picture moves a little slower than its scene, the record a little faster
    image: -x * 0.14,
    record: x * 0.1,
    shade: 0.5 * p,
    recordAlpha: 1 - 0.85 * p,
    recordScale: 1 - 0.2 * p,
    z: 100 - Math.round(p * 50),
  };
}

/** a drag let go: +1 = on to the next song, −1 = back to the previous one, 0 = back to the middle */
export function dragOutcome(dx: number, vx: number, w: number, canNext: boolean, canPrev: boolean): -1 | 0 | 1 {
  const far = Math.abs(dx) > w * 0.22;
  const fast = Math.abs(vx) > 0.45 && Math.abs(dx) > 12;
  if (!(far || fast)) return 0;
  const dir = (fast ? -Math.sign(vx) : -Math.sign(dx)) as -1 | 1;
  if (dir > 0 && !canNext) return 0;
  if (dir < 0 && !canPrev) return 0;
  return dir;
}

/** past the last scene the track follows the finger only a little (a soft wall) */
export const rubber = (dx: number, w: number) => (w * 0.18 * dx) / (Math.abs(dx) + w * 0.18);

/** ease-out cubic */
export const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
