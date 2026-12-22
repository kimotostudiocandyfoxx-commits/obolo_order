/**
 * THE BRUSH COVER: the planet-jump transition (owner, 12/22): many brush strokes of slightly different colours (the destination planet's disc colours plus night navy and cream, each stroke a little off in hue and lightness),
 * thick and swirling along a Starry-Night-like flow field, appear one after another and fill the whole screen; the next scene starts underneath; then the strokes sweep away the same way. The pure part lives here
 * (tested): when each stroke appears, how much of the screen is painted at a time, the palette taken from a planet's picture, and the hand-over flag between the plaza and the arrival page. The pixels are drawn by
 * components/moon3d/brushCover.ts (a screen-space shader that uses exactly these timings).
 */
/** durations (s): the cover about 3 s, the uncover about 1.8 s */
export const COVER_S = 3.0, UNCOVER_S = 1.8;
/** how long a stroke takes to be painted, as a fraction of the whole cover */
export const STROKE_GROW = 0.2;
/** stroke `h` (0..1 random) and its `sweep` (0..1: how far along the screen's diagonal it lies) -> the progress k at which it starts to be painted; always inside [0, 1 - STROKE_GROW] */
export const strokeStart = (h: number, sweep: number) => (0.6 * h + 0.4 * sweep) * (1 - STROKE_GROW);
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** how much of one stroke is painted (0..1, along its length) at the cover's progress k */
export const strokeReveal = (h: number, sweep: number, k: number) => { const t0 = strokeStart(h, sweep); return sm(t0, t0 + STROKE_GROW, k); };
/** the underpainting (so no pixel can ever stay unpainted): it comes in under the strokes at the end */
export const underAlpha = (k: number) => sm(0.78, 1, k);
/** the three stroke layers: the big ones lead, the middle and the small ones follow; each is a remapping of k that still reaches 1 at k = 1 */
export const LAYER_START = [0, 0.12, 0.25] as const;
export const layerK = (layer: 0 | 1 | 2, k: number) => Math.min(1, Math.max(0, (k - LAYER_START[layer]) / (1 - LAYER_START[layer])));
/** how much of the screen is painted at progress k: the mean stroke reveal over a deterministic sample of strokes (all three layers, equal weight), with the underpainting on top; 0 at k = 0, 1 at k = 1 */
export function coverageAt(k: number, n = 600): number {
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const h = frac(Math.sin(i * 12.9898) * 43758.5453), sw = frac(Math.sin(i * 78.233) * 12345.6789);
    for (const layer of [0, 1, 2] as const) sum += strokeReveal(h, sw, layerK(layer, k));
  }
  const strokes = sum / (n * 3), under = underAlpha(k);
  return 1 - (1 - strokes) * (1 - under);
}
const frac = (x: number) => x - Math.floor(x);
/** the cover's progress while it is driven by time: t seconds after it began; a gentle ease at both ends (a quarter smoothstep, three quarters linear: the strokes keep coming steadily) */
export const coverProgress = (t: number, dur = COVER_S) => { const u = Math.min(1, Math.max(0, t / dur)); return 0.25 * u * u * (3 - 2 * u) + 0.75 * u; };

// ---- the palette -----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
export const NIGHT_NAVY = '#1c2250', NIGHT_INDIGO = '#2a3270', CREAM = '#fff1d6';
const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
/** 8 colours for the strokes: 5 taken from a planet's picture (RGBA pixels, w x h; the disc is the inscribed circle; the pale-to-deep quantiles of its colours), then night navy, indigo and cream (the last two are used for the underpainting) */
export function paletteFromPixels(data: ArrayLike<number>, w: number, h: number): string[] {
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.46, pts: { l: number; r: number; g: number; b: number }[] = [];
  const step = Math.max(1, Math.floor(Math.min(w, h) / 40));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    if (Math.hypot(x - cx, y - cy) > R) continue;
    const i = (y * w + x) * 4; if (data[i + 3] < 200) continue;
    pts.push({ l: 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2], r: data[i], g: data[i + 1], b: data[i + 2] });
  }
  pts.sort((a, b) => a.l - b.l);
  const pick = (q: number) => { if (!pts.length) return hex(200, 180, 150); const lo = Math.max(0, Math.floor(pts.length * (q - 0.06))), hi = Math.min(pts.length, Math.ceil(pts.length * (q + 0.06))) || 1; let r = 0, g = 0, b = 0, n = 0; for (let i = lo; i < Math.max(hi, lo + 1); i++) { const p = pts[Math.min(i, pts.length - 1)]; r += p.r; g += p.g; b += p.b; n++; } return hex(r / n, g / n, b / n); };
  return [pick(0.1), pick(0.3), pick(0.5), pick(0.7), pick(0.9), NIGHT_NAVY, NIGHT_INDIGO, CREAM];
}
/** the fallback palette (a destination whose picture could not be read) */
export const DEFAULT_PALETTE = ['#d9b46a', '#c9704a', '#8aa05a', '#f0dcb0', '#e9a3b4', NIGHT_NAVY, NIGHT_INDIGO, CREAM];
export const hexToRgb = (h: string): [number, number, number] => { const n = parseInt(h.replace('#', ''), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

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
  if (now - a.at > ARRIVE_MAX_AGE_MS || !Array.isArray(a.palette) || a.palette.length < 8) return null;
  return a;
}
