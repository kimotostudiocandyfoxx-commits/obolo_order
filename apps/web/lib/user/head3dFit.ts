/**
 * Per-member 3D head fit (stage 3B). The core measures, for every generated head, how big the head must be on the canonical Moon body so that its
 * sunglasses sit where the member's own 2D figure has them; the DTO carries it as `head3d.fit = { s, dy }` and the web registers it per head URL BEFORE the
 * head is loaded. `loadHead` (lib/trip3d/friendKits.ts) scales the normalised unit-height geometry by `s` about its neck origin and records `dy` (figure units, + = up) on the geometry for chinOf; the kit then seats the chin
 * at the collar as for every head (chinOf), so the head grows around the chin seat. No fit registered = the head as before.
 */
export type HeadFit = { s: number; dy: number };
/** the head's nominal height on the body (figure units, = 0.62 * headScale 0.5) that `dy` is measured in */
export const HEAD_H_NOMINAL = 0.31;
export const HEAD_DY_MAX = 0.08;
export const HEAD_FIT_MIN = 0.85;
export const HEAD_FIT_MAX = 1.3;
const fits = new Map<string, HeadFit>();
/** a sane fit only: finite, within the clamp (a wild value from a bad measurement must never blow a head up) */
export function cleanFit(f: unknown): HeadFit | null {
  const o = f as { s?: unknown; dy?: unknown } | null;
  const s = o?.s, dy = o?.dy ?? 0;
  if (typeof s !== 'number' || !Number.isFinite(s) || typeof dy !== 'number' || !Number.isFinite(dy)) return null;
  return { s: Math.min(HEAD_FIT_MAX, Math.max(HEAD_FIT_MIN, s)), dy: Math.min(HEAD_DY_MAX, Math.max(-HEAD_DY_MAX, dy)) };
}
export function registerHeadFit(url: string, fit: unknown): void {
  const c = cleanFit(fit);
  if (c) fits.set(url, c);
  else fits.delete(url);
}
export const headFitFor = (url: string): HeadFit | null => fits.get(url) ?? null;
export const clearHeadFits = (): void => fits.clear();
