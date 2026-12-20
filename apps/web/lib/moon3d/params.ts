/**
 * Moon plaza (3D) numbers in ONE place. Units: 1 = one avatar height (A). Nothing else in the Moon 3D code hard-codes the sofa.
 * The placeholder sofa (components/moon3d/SofaModel.tsx) reads SOFA; the final sofa design replaces that module and may replace these numbers.
 */
export const A = 1;
export const DEG = Math.PI / 180;

/** the plaza centre: the arc centre of the crescent sofa, the table stands here */
export const CENTRE = { x: 0, z: 0 } as const;

export type SofaParams = {
  /** length of the crescent measured along its middle, in avatar heights (default ~3.0) */
  length: number;
  /** recline of the seat surface from the horizontal, degrees (45-60); the head end is the higher one */
  reclineDeg: number;
  /** length of the seat surface up the slope */
  slope: number;
  /** ground distance from the arc centre to the low (foot) edge of the seat */
  rIn: number;
  /** height of the low edge above the ground */
  footY: number;
  /** cushion thickness */
  thick: number;
  /** how many people lie side by side (2 = the owner's brief) */
  seats: number;
};
export const SOFA: SofaParams = { length: 3.0 * A, reclineDeg: 52, slope: 1.75 * A, rIn: 1.2 * A, footY: 0.3 * A, thick: 0.26 * A, seats: 2 };

/** the small round side table */
export const TABLE = { r: 0.42 * A, h: 0.55 * A };

export type SofaGeom = { depthH: number; rise: number; rOut: number; rMid: number; span: number; rimR: number };
export function sofaGeom(p: SofaParams = SOFA): SofaGeom {
  const depthH = p.slope * Math.cos(p.reclineDeg * DEG);
  const rise = p.slope * Math.sin(p.reclineDeg * DEG);
  const rMid = p.rIn + depthH / 2;
  return { depthH, rise, rOut: p.rIn + depthH, rMid, span: p.length / rMid, rimR: p.rIn + depthH + 0.18 };
}

export type V3 = { x: number; y: number; z: number };
export type SeatPose = {
  slot: number;
  /** where the figure's feet go when lying (the figure's up axis follows `up`, its front follows `front`) */
  origin: V3;
  up: V3;
  front: V3;
  /** the ground point in front of the seat where the figure stands before lying down, and the zone around it */
  approach: { x: number; z: number };
  zone: number;
  /** the eye when lying */
  eye: V3;
  /** unit gaze, 45 deg diagonally up, toward the plaza centre */
  gaze: V3;
};
const norm = (v: V3): V3 => { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };
export const GAZE_UP_DEG = 45;

/** the lying pose of a seat on the placeholder crescent (the final sofa module returns its own SeatPose list) */
export function seatPoses(p: SofaParams = SOFA): SeatPose[] {
  const g = sofaGeom(p);
  const out: SeatPose[] = [];
  for (let s = 0; s < p.seats; s++) {
    const phi = (p.seats === 1 ? 0 : (s / (p.seats - 1) - 0.5) * 2) * g.span * 0.27;
    const dir = { x: Math.sin(phi), z: -Math.cos(phi) }; // outward from the arc centre
    const surf = (u: number): V3 => ({ x: CENTRE.x + dir.x * (p.rIn + g.depthH * u), y: p.footY + g.rise * u, z: CENTRE.z + dir.z * (p.rIn + g.depthH * u) });
    const slopeDir = norm({ x: dir.x * g.depthH, y: g.rise, z: dir.z * g.depthH });
    const n = norm({ x: -dir.x * g.rise, y: g.depthH, z: -dir.z * g.rise });
    const base = surf(0.12);
    const origin = { x: base.x + n.x * 0.2, y: base.y + n.y * 0.2, z: base.z + n.z * 0.2 };
    const head = { x: origin.x + slopeDir.x * 0.95, y: origin.y + slopeDir.y * 0.95, z: origin.z + slopeDir.z * 0.95 };
    const eye = { x: head.x + slopeDir.x * 0.35 + n.x * 0.5, y: head.y + slopeDir.y * 0.35 + n.y * 0.5, z: head.z + slopeDir.z * 0.35 + n.z * 0.5 };
    const c = Math.cos(GAZE_UP_DEG * DEG), sn = Math.sin(GAZE_UP_DEG * DEG);
    const gaze = norm({ x: -dir.x * c, y: sn, z: -dir.z * c });
    const ar = p.rIn - 0.4;
    out.push({ slot: s, origin, up: slopeDir, front: n, approach: { x: CENTRE.x + dir.x * ar, z: CENTRE.z + dir.z * ar }, zone: 0.6, eye, gaze });
  }
  return out;
}

/** the glass dome that rises around the sofa when lying */
export const DOME = { r: 6.2 * A, riseMs: 1200, lowerMs: 1200, segU: 14, segV: 5 };
/** friends fly outside the dome; near ones lower / closer / bigger, far ones higher / smaller */
export const ORBIT = {
  near: { r: 7.6, h: 2.4, scale: 0.8, speed: 0.75 },
  mid: { r: 9.0, h: 3.9, scale: 0.55, speed: 0.65 },
  far: { r: 10.6, h: 5.6, scale: 0.4, speed: 0.55 },
} as const;
/** the plaza ground the player may walk on (radius) */
export const WALK_R = 11;
export const PLAYER_SPEED = 3.2;
/** camera */
export const CAM = { fov: 44, plaza: { y: 3.9, z: 10.6, lookY: 1.7 }, follow: 0.4, seatFov: 56, moveMs: 1100 };
/** rough budgets (the Jupiter plaza rule R-PERF-05: 65k triangles, ~50 draws) */
export const BUDGET = { tris: 65000, draws: 50 };
