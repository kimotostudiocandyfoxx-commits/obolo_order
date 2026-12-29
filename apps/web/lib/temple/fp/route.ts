import type { Solid } from '../hall';

/**
 * A tiny detour for scripted walks (a tap's goal, the hero walking to the dais' rim): a goal straight behind a round solid (the "rules" desk stands on the hall's axis between the doors and the dais) would stall the walker against it.
 * `detour` returns the point to steer at NOW: the goal itself when the straight line is clear, otherwise a point beside the first solid in the way (on the side the line passes on; on the +x side when it goes dead centre). Stateless: call it every frame;
 * once the walker is beside the solid the line to the goal is clear and the goal is returned. Pure, tested in route.test.ts.
 */
export type Pt = { x: number; z: number };
export function detour(solids: readonly Solid[], from: Pt, to: Pt, walkerR: number, margin = 0.3): Pt {
  const dx = to.x - from.x, dz = to.z - from.z, len2 = dx * dx + dz * dz;
  if (len2 < 1e-6) return to;
  let best: { t: number; s: Solid } | null = null;
  for (const s of solids) {
    const R = s.r + walkerR + margin * 0.5;
    // do not detour around a solid the walker stands in, or one that holds the goal itself (the goal is meant to be reached)
    if (Math.hypot(from.x - s.x, from.z - s.z) < R || Math.hypot(to.x - s.x, to.z - s.z) < R) continue;
    const t = ((s.x - from.x) * dx + (s.z - from.z) * dz) / len2;
    if (t <= 0 || t >= 1) continue;
    const cx = from.x + dx * t, cz = from.z + dz * t, d = Math.hypot(s.x - cx, s.z - cz);
    if (d >= R) continue;
    best = !best || t < best.t ? { t, s } : best;
  }
  if (!best) return to;
  const { s } = best, L = Math.sqrt(len2), nx = -dz / L, nz = dx / L; // unit perpendicular to the line
  const sc = (s.x - from.x) * nx + (s.z - from.z) * nz; // which side of the line the centre is on (signed)
  // pass on the side away from the centre; dead centre: the +x side
  const sg = Math.abs(sc) < 1e-3 ? (nx >= 0 ? 1 : -1) : sc > 0 ? -1 : 1;
  const off = s.r + walkerR + margin + 0.15;
  return { x: s.x + nx * sg * off, z: s.z + nz * sg * off };
}
