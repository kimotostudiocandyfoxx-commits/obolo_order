/**
 * The Temple's front: the gate in a great meadow (stage T4), the second Area. A straight pale stone path runs from where the member arrives, through the gate arch, to the temple building's main door at its
 * far end; reaching the door is the exit to the hall (and the hall's entrance leads back here). Coordinates as hall.ts: avatar heights, +z toward the camera (south), the building lies north (-z).
 * Pure data; the picture is components/temple/gateBuild.ts.
 */
import type { Area, Solid } from './hall';

export const GATE_Z = -2;
export const DOOR_Z = -29;
export const BUILD_Z = -33;

/** the path runs from PATH_Z0 (near the arrival) PATH_L units north (-z) */
export const PATH_Z0 = 15;
export const PATH_L = 46;
/**
 * The path's edge (owner: "too straight", the concept's path wanders between stones): x of the left (-1) / right (+1) edge at z. Mean half-width 1.6; the width drifts slowly (+-0.3), swells and
 * narrows on a shorter beat, and every so often a scallop (a rounded bump, the way a flagstone's rim or a grass tuft breaks the edge) bites ~0.1-0.2 into it. The centre line stays straight at x = 0, so the walk is
 * always passable: the narrowest half-width anywhere is above 1.2.
 */
export const pathEdge = (z: number, side: -1 | 1): number => {
  const ph = side < 0 ? 0 : 2.3;
  const w = 1.6 + 0.2 * Math.sin(z * 0.37 + ph + 1.0) + 0.12 * Math.sin(z * 0.93 + ph * 1.7) + 0.05 * Math.sin(z * 2.9 + ph);
  const scallop = 0.15 * Math.pow(Math.abs(Math.sin(z * 1.45 + ph * 3.1)), 0.7) - 0.07;
  return side * Math.max(1.25, w + scallop);
};
const rngOf = (seed: number) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
export type PathRock = { x: number; z: number; /** radius (x, z) */ r: number; /** height factor */ h: number; ry: number; /** 0 cream, 1 rose, 2 lavender, 3 sage */ tone: number };
/**
 * The stones laid along both sides of the path (the concept has them; instanced low-poly rocks in gateBuild.ts). Deterministic. Each lies OUTSIDE the walking line: its inner edge is at least 0.12 beyond the path's
 * edge at its z, none stands in the gate opening or at the door steps, and the walker is never blocked on the path itself (solids only for the bigger ones, which sit wholly outside |x| = 1.5).
 */
export const PATH_ROCKS: PathRock[] = (() => {
  const r = rngOf(4242), out: PathRock[] = [];
  for (const side of [-1, 1] as const) {
    let z = PATH_Z0 - 1 - r() * 2;
    while (z > -25) {
      const gap = r() < 0.18 ? 2.4 + r() * 2 : 0.7 + r() * 1.1; // sometimes a bare stretch
      z -= gap;
      if (Math.abs(z - GATE_Z) < 2.6 || z < -24.5) continue;
      const big = r() < 0.35, n = big ? 1 + Math.floor(r() * 3) : 1;
      for (let k = 0; k < n; k++) {
        const rad = big && k === 0 ? 0.34 + r() * 0.2 : 0.14 + r() * 0.16, zz = z - k * 0.35 + (r() - 0.5) * 0.2;
        const inner = Math.abs(pathEdge(zz, side)) + 0.12 + rad + (k === 0 ? r() * 0.12 : 0.12 + r() * 0.45);
        out.push({ x: side * inner, z: zz, r: rad, h: 0.5 + r() * 0.35, ry: r() * 6.28, tone: Math.floor(r() * 4) });
      }
    }
  }
  return out;
})();
const rockSolids: Solid[] = PATH_ROCKS.filter((k) => k.r >= 0.34).map((k) => ({ x: k.x, z: k.z, r: k.r * 0.85 }));

/** the ground painting (owner: as if painted with a brush): five variants, picked with `?meadow=a..e` (components/temple/templeArt.ts draws them) */
export const MEADOW_IDS = ['a', 'b', 'c', 'd', 'e'] as const;
export type MeadowId = (typeof MEADOW_IDS)[number];
export const DEFAULT_MEADOW: MeadowId = 'a';
export const meadowFrom = (search: string): MeadowId => { const q = new URLSearchParams(search).get('meadow'); return (MEADOW_IDS as readonly string[]).includes(q ?? '') ? (q as MeadowId) : DEFAULT_MEADOW; };
/** wall circles along the low walls beside the gate (the gate opening itself, |x| < 2.4, stays clear) */
const wall: Solid[] = [];
for (const sx of [-1, 1]) for (let x = 4.6; x <= 12.4; x += 1.1) wall.push({ x: sx * x, z: GATE_Z, r: 0.62 });
const pillars: Solid[] = [{ x: -3.5, z: GATE_Z, r: 1.0 }, { x: 3.5, z: GATE_Z, r: 1.0 }];
const spires: Solid[] = [{ x: -7.8, z: GATE_Z, r: 1.3 }, { x: 7.8, z: GATE_Z, r: 1.3 }];

export const GATE: Area = {
  id: 'gate',
  bounds: { x0: -12.5, x1: 12.5, z0: -27.4, z1: 12 },
  hall: { x0: -60, x1: 60, z0: -90, z1: 40 },
  start: { x: 0, z: 6.5 },
  solids: [...pillars, ...spires, ...wall, ...rockSolids],
  stations: [],
  exits: [{ x0: -1.9, x1: 1.9, z0: -31, z1: -26.7, to: 'hall' }],
  arrive: { hall: { x: 0, z: -26.2, face: Math.PI } },
};

/** `?gate=gen`: the generated arch (components/temple/gateAssets.ts, public/temple/gate/arch.glb) has its pillars at |x| 3.15..5.45 (opening 6.3 wide at the base), so the pillar circles sit at |x| 4.3 and the low walls start beyond them */
const wallGen: Solid[] = [];
for (const sx of [-1, 1]) for (let x = 6.2; x <= 12.4; x += 1.1) wallGen.push({ x: sx * x, z: GATE_Z, r: 0.62 });
export const GATE_GEN: Area = { ...GATE, solids: [{ x: -4.3, z: GATE_Z, r: 1.25 }, { x: 4.3, z: GATE_Z, r: 1.25 }, ...spires, ...wallGen, ...rockSolids] };
