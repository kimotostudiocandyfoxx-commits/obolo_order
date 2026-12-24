/**
 * The Temple's front: the gate in a great meadow (stage T4), the second Area. A straight pale stone path runs from where the member arrives, through the gate arch, to the temple building's main door at its
 * far end; reaching the door is the exit to the hall (and the hall's entrance leads back here). Coordinates as hall.ts: avatar heights, +z toward the camera (south), the building lies north (-z).
 * Pure data; the picture is components/temple/gateBuild.ts.
 */
import type { Area, Solid } from './hall';

export const GATE_Z = -2;
export const DOOR_Z = -29;
export const BUILD_Z = -33;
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
  solids: [...pillars, ...spires, ...wall],
  stations: [],
  exits: [{ x0: -1.9, x1: 1.9, z0: -31, z1: -26.7, to: 'hall' }],
  arrive: { hall: { x: 0, z: -26.2, face: Math.PI } },
};

/** `?gate=gen`: the generated arch (components/temple/gateAssets.ts, public/temple/gate/arch.glb) has its pillars at |x| 3.15..5.45 (opening 6.3 wide at the base), so the pillar circles sit at |x| 4.3 and the low walls start beyond them */
const wallGen: Solid[] = [];
for (const sx of [-1, 1]) for (let x = 6.2; x <= 12.4; x += 1.1) wallGen.push({ x: sx * x, z: GATE_Z, r: 0.62 });
export const GATE_GEN: Area = { ...GATE, solids: [{ x: -4.3, z: GATE_Z, r: 1.25 }, { x: 4.3, z: GATE_Z, r: 1.25 }, ...spires, ...wallGen] };
