/**
 * The one layout rule of every planet (owner 2027-01-02): MY place stands at the centre and exactly EIGHT 推し places stand round it in an
 * even ring: equal angles (45 degrees), ONE radius, offset half a step so that the south (+z: the start and the path to the door) passes
 * through a gap. Jupiter (lib/meadow/world.ts, RING) and Mercury are the model: ring radius 25 for a centre tree 9 high and oshi trees 5.6 high.
 */
export const OSHI_COUNT = 8;
export const OSHI_STEP = Math.PI / 4;
export const OSHI_OFFSET = Math.PI / 8;
/** Jupiter's spacing: radius of the ring in heights of the centre building; a planet may go wider, not tighter */
export const MIN_RADIUS_PER_HEIGHT = 25 / 9;

/** centre of the i-th oshi place (0..7), clockwise from just east of north; z+ is south, toward the start */
export function oshiRingAt(i: number, radius: number): { x: number; z: number; a: number } {
  const a = OSHI_OFFSET + i * OSHI_STEP;
  return { x: Math.sin(a) * radius, z: -Math.cos(a) * radius, a };
}

/** true when the sites are an even ring of eight round (0, 0): one radius, equal steps, and a gap to the south */
export function isEvenOshiRing(sites: readonly { cx: number; cz: number }[], eps = 1e-3): boolean {
  if (sites.length !== OSHI_COUNT) return false;
  const r0 = Math.hypot(sites[0].cx, sites[0].cz);
  if (sites.some((s) => Math.abs(Math.hypot(s.cx, s.cz) - r0) > eps * Math.max(1, r0))) return false;
  const want = Array.from({ length: OSHI_COUNT }, (_, i) => oshiRingAt(i, r0));
  return want.every((w) => sites.filter((s) => Math.hypot(s.cx - w.x, s.cz - w.z) <= eps * Math.max(1, r0) * 2).length === 1);
}
