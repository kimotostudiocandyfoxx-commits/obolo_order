/**
 * Per-member 3D head fit (stage 3B). The core measures, for every generated head, how big the head must be on the canonical Moon body so that its
 * sunglasses sit where the member's own 2D figure has them; the DTO carries it as `head3d.fit = { s, dy, dx, yaw }` and the web registers it per head URL BEFORE the
 * head is loaded. `loadHead` (lib/trip3d/friendKits.ts) scales the normalised unit-height geometry by `s` about its neck origin and records `dy` (figure units, + = up) on the geometry for chinOf; the kit then seats the chin
 * at the collar as for every head (chinOf), so the head grows around the chin seat. No fit registered = the head as before.
 */
export type HeadFit = { s: number; dy: number; dx: number; yaw: number; roll: number; /** head units: the chin the kit seats when the mesh's own measure is hair (long braids) */ chin?: number };
export const HEAD_ROLL_MAX = 0.25;
export const HEAD_DX_MAX = 0.04;
export const HEAD_YAW_MAX = 0.08;
/** the head's nominal height on the body (figure units, = 0.62 * headScale 0.5) that `dy` is measured in */
export const HEAD_H_NOMINAL = 0.31;
export const HEAD_DY_MAX = 0.08;
export const HEAD_FIT_MIN = 0.85;
export const HEAD_FIT_MAX = 2.0;
const fits = new Map<string, HeadFit>();
/** a sane fit only: finite, within the clamp (a wild value from a bad measurement must never blow a head up) */
export function cleanFit(f: unknown): HeadFit | null {
  const o = f as { s?: unknown; dy?: unknown; dx?: unknown; yaw?: unknown; roll?: unknown; chin?: unknown } | null;
  const s = o?.s, dy = o?.dy ?? 0, dx = o?.dx ?? 0, yaw = o?.yaw ?? 0, roll = o?.roll ?? 0;
  if ([s, dy, dx, yaw, roll].some((v) => typeof v !== 'number' || !Number.isFinite(v))) return null;
  const c = (v: unknown, m: number) => Math.min(m, Math.max(-m, v as number));
  return { s: Math.min(HEAD_FIT_MAX, Math.max(HEAD_FIT_MIN, s as number)), dy: c(dy, HEAD_DY_MAX), dx: c(dx, HEAD_DX_MAX), yaw: c(yaw, HEAD_YAW_MAX), roll: c(roll, HEAD_ROLL_MAX), ...(typeof o?.chin === 'number' && Number.isFinite(o.chin) ? { chin: Math.min(0.4, Math.max(0.02, o.chin)) } : {}) };
}
export function registerHeadFit(url: string, fit: unknown): void {
  const c = cleanFit(fit);
  if (c) fits.set(url, c);
  else fits.delete(url);
}
export const headFitFor = (url: string): HeadFit | null => fits.get(url) ?? null;
/** the chin of a unit-height head (neck at y 0, front +z): the lowest point of the front-centre strip, the same rule as the kit's chinOf (kept here so loadHead needs no import from the kit) */
export function chinOfGeo(pos: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number }): number {
  let zMax = -1e9;
  for (let i = 0; i < pos.count; i++) zMax = Math.max(zMax, pos.getZ(i));
  let m = 1e9;
  for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < 0.1 && pos.getZ(i) > zMax - 0.15) m = Math.min(m, pos.getY(i));
  return m > 1e8 ? 0.12 : m;
}
export const clearHeadFits = (): void => fits.clear();
