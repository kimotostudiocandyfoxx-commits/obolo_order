/**
 * THE BRUSH COVER of the planet jump (owner 12/22). It REUSES the project's own Van Gogh scene wipe (components/transition/SceneWipe.tsx: 400-900 curved oil-paint dabs with bristle lines on a Starry-Night flow field,
 * painted into one 2D canvas, an underpaint fading in beneath, and the strokes peeling off in random order) and the destination planet's own wipe colours (lib/planet/planets.ts paint.wipe). What is new is only the timing:
 * the original paints in 0.52 s; here the dabs are fed by a progress k (0..1) over about 3 s, and peel off over about 1.8 s. The pure part lives here (tested): the progress ease, how many dabs are down / erased and how opaque the
 * underpaint is at a given k, and the hand-over flag between the plaza and the arrival page. The pixels are drawn by components/moon3d/brushCover.ts.
 */
/** durations (s): the cover about 3 s, the uncover about 1.8 s */
export const COVER_S = 3.0, UNCOVER_S = 1.8;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** the cover's progress while it is driven by time: t seconds after it began; a gentle ease at both ends (a quarter smoothstep, three quarters linear: the strokes keep coming steadily) */
export const coverProgress = (t: number, dur = COVER_S) => { const u = clamp01(t / dur); return 0.25 * u * u * (3 - 2 * u) + 0.75 * u; };
/** SceneWipe's own rule: with `n` dabs in sweep order, this many are painted at progress k (all of them a little before k = 1) */
export const dabsDrawn = (k: number, n: number) => Math.floor(n * Math.min(1, clamp01(k) * 1.08));
/** SceneWipe's underpaint while covering: it comes in under the dabs from 35 % to 100 % */
export const underCover = (k: number) => clamp01((k - 0.35) / 0.65);
/** peeling off: `r` = how far the uncover is (0..1, from the progress it started at); this many dabs are erased and the underpaint (which goes first) has this opacity, never above where it started */
export const dabsErased = (r: number, n: number) => Math.floor(n * clamp01(r));
export const underReveal = (r: number, from = 1) => Math.min(from, 1 - Math.min(1, clamp01(r) / 0.4));
/** how much of the screen is painted at progress k (an estimate for the tests: the dabs are a jittered grid that overlaps, so the share painted follows the share drawn, the underpaint on top) */
export const coverageAt = (k: number) => { const d = dabsDrawn(k, 1000) / 1000, u = underCover(k); return 1 - (1 - d) * (1 - u); };
/** fallback colours (a destination without paint tokens): warm gold, lilac, cream */
export const DEFAULT_PALETTE = ['#d9a94b', '#fff1d0', '#c98a4e', '#b87a38', '#f2d89a', '#c9b8e8'];

// ---- the hand-over to the arrival page ------------------------------------------------------------------------------------------------------------------------------------------------------------
export const ARRIVE_KEY = 'moon.brushArrive', ARRIVE_MAX_AGE_MS = 30_000;
export type Arrival = { planet: string; palette: string[]; at: number };
type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
export function arrivalSet(store: Store, planet: string, palette: string[], now = Date.now()) { try { store.setItem(ARRIVE_KEY, JSON.stringify({ planet, palette, at: now } satisfies Arrival)); return true; } catch { return false; } }
/** reads and clears the flag; null when there is none, it is stale (a page opened long after) or broken */
export function arrivalTake(store: Store, planet: string, now = Date.now()): Arrival | null {
  let raw: string | null = null;
  try { raw = store.getItem(ARRIVE_KEY); } catch { return null; }
  if (!raw) return null;
  let a: Arrival | null = null;
  try { a = JSON.parse(raw) as Arrival; } catch { a = null; }
  if (!a || a.planet !== planet) { if (!a || now - a.at > ARRIVE_MAX_AGE_MS) { try { store.removeItem(ARRIVE_KEY); } catch { /* ignore */ } } return null; }
  try { store.removeItem(ARRIVE_KEY); } catch { /* ignore */ }
  if (now - a.at > ARRIVE_MAX_AGE_MS || !Array.isArray(a.palette) || a.palette.length < 5) return null;
  return a;
}
