// The PATHS of My Saturn: one ring road round My Record and a short spur from it to the foot of every favourite record's bridge, so the eight places hang together with the start road (owner 2027-01-02: the sand between the records was bare).
// Pure data (no three.js): world.ts keeps the ground flat under them, startMeadow.ts draws the ribbons and plants the flower groups beside them, drive.ts rides along the ring.
import { BRIDGES, OSHI_PLATES } from './config';

export const RING_R = 23.6;
export type Ribbon = { pts: { x: number; z: number }[]; half: number };
const arc = (a0: number, a1: number, r: number, n: number) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return { x: Math.cos(a) * r, z: Math.sin(a) * r }; });
/** a smooth quadratic bend a -> (c) -> b */
const bow = (a: { x: number; z: number }, c: { x: number; z: number }, b: { x: number; z: number }, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, z: u * u * a.z + 2 * u * t * c.z + t * t * b.z }; });
export const footOf = (id: string) => { const b = BRIDGES[id]; return { x: b.plate.cx, z: b.plate.cz + b.zFoot }; };
export const RIBBONS: Ribbon[] = (() => {
  const out: Ribbon[] = [{ pts: arc(-Math.PI / 2, (Math.PI * 3) / 2, RING_R, 120), half: 1.55 }];
  for (const p of OSHI_PLATES) {
    const f = footOf(p.id), sx = Math.sign(p.cx); if (Math.hypot(f.x, f.z) < RING_R + 2) continue; // the two records behind My Record: their bridges end on the ring itself
    const end = { x: f.x, z: f.z + 1.2 };
    if (p.cz > 30) out.push({ pts: bow({ x: sx * 2, z: f.z + 4.5 }, { x: f.x, z: f.z + 7 }, end), half: 1.35 }); // the two nearest: from the start road
    else { const a = p.cz > 0 ? Math.PI / 4 : 0.02, s = { x: sx * Math.cos(a) * RING_R, z: Math.sin(a) * RING_R }; out.push({ pts: bow(s, p.cz > 0 ? { x: f.x - sx * 2, z: f.z - 2 } : { x: f.x - sx * 2, z: f.z + 5 }, end), half: 1.35 }); }
  }
  return out;
})();
/** distance from a point to the nearest path edge (negative = on a path) */
export function pathDist(x: number, z: number): number { let best = Math.abs(Math.hypot(x, z) - RING_R) - RIBBONS[0].half; for (let k = 1; k < RIBBONS.length; k++) for (const q of RIBBONS[k].pts) best = Math.min(best, Math.hypot(x - q.x, z - q.z) - RIBBONS[k].half); return best; }
