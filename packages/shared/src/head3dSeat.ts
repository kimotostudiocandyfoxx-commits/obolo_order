/**
 * How a member's 3D head sits on the shared body (design/spec/user-head-pipeline.md §3a "Seat", owner 2026-12-19: "the head
 * must sit naturally and cutely on every body, for anyone"). Pure geometry, shared by the lab scene (placement at runtime)
 * and the head job (stored with the head; every tier R / M / S uses the same seat).
 *
 * Head frame: the Tripo head turned to face +z, scaled to height 1, lowest point at y = 0 (the lab scene's frame).
 * The seat anchors on the head's OWN geometry, never on the hair box (hair, afros, braids and hijabs move a box centre):
 *   - neck centre: the skin vertices of the neck band (just under / over the neck line)
 *   - skull centre: the mass of the cranium band (y 0.55-0.9, hair included: what the eye reads as "the head")
 *   - jaw: the lowest front point under the face (a beard counts: it is where the head visually ends)
 * The socket axis gets a point between the neck and the skull centre (SEAT_BACK), so the face is not pushed forward;
 * the head is then lowered so only a short neck shows (or none: the collar covers the stump).
 */
export type SeatInput = {
  /** vertex positions x, y, z in the head frame */
  pos: ArrayLike<number>;
  /** 1 = the vertex is skin coloured (the member's own skin reference) */
  skin: ArrayLike<number>;
  /** the neck line (head frame), from the neck rule (scripts/head3d/neck.mjs) */
  neckY: number;
};

export type Seat = {
  /** the head-frame point put on the body's socket axis (x, z) and the height put at the socket (y) */
  x: number;
  z: number;
  y: number;
  /** measures (head frame) */
  neck: { x: number; z: number; w: number };
  skull: { x: number; z: number; w: number };
  jawY: number;
  /** skull centre ahead of the neck centre, in skull widths (+ = the face leans forward) */
  forward: number;
  /** neck width / skull width */
  neckRatio: number;
  /** visible neck below the jaw after seating, in skull widths */
  neckShown: number;
  /** the face's centre off the seat axis sideways, in skull widths (0 = the face is centred over the body) */
  tilt: number;
  /** the face's front ahead of the seat axis, in skull widths (the "face sits forward" the owner saw: was 0.7-1.0) */
  faceAhead: number;
  /** the neck centre's distance from the seat axis, in skull widths (large = the stump leaves the collar) */
  neckOff: number;
  /** the jaw step was found (else the neck line stands in: a covered neck, a hijab) */
  jawFound: boolean;
};

/** share of the way from the neck centre to the skull centre that goes on the socket axis */
export const SEAT_BACK = 0.8;
/** the neck shown below the jaw, in skull widths (owner 2026-12-19: hide the stump rather than show a long thin neck) */
export const NECK_SHOWN = 0.06;
/** the face's front this many skull widths in front of the body axis (the median of the 19 test heads) */
export const FACE_AHEAD = 0.5;
/** the seat axis may move at most this many skull widths from the neck centre (the stump stays inside the collar) */
export const NECK_REACH = 0.3;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function seatHead(inp: SeatInput, o: { back?: number; neckShown?: number } = {}): Seat {
  const back = o.back ?? SEAT_BACK;
  const shown = o.neckShown ?? NECK_SHOWN;
  const P = inp.pos;
  const n = Math.floor(P.length / 3);
  const band = (y0: number, y1: number, skinOnly: boolean) => {
    let sx = 0, sz = 0, c = 0, x0 = 9, x1 = -9;
    for (let i = 0; i < n; i++) {
      const y = P[i * 3 + 1];
      if (y < y0 || y > y1 || (skinOnly && !inp.skin[i])) continue;
      const x = P[i * 3];
      sx += x;
      sz += P[i * 3 + 2];
      c++;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
    }
    return c ? { x: sx / c, z: sz / c, w: x1 - x0, c } : null;
  };
  const ny = inp.neckY;
  const skull = band(0.55, 0.9, false) ?? { x: 0, z: 0, w: 1, c: 0 };
  // the neck centre: MEDIAN of the skin vertices of the neck band near the head's middle (long hair, a hijab drape or pale
  // blonde hair next to pale skin leaked into a mean: e09 / e10 / e04 in round e2e-3)
  const neck = (() => {
    const xs: number[] = [], zs: number[] = [];
    let x0 = 9, x1 = -9;
    for (const skinOnly of [true, false]) {
      for (let i = 0; i < n; i++) {
        const y = P[i * 3 + 1], x = P[i * 3];
        if (y < ny - 0.015 || y > ny + 0.035 || Math.abs(x - skull.x) > 0.3 * skull.w || (skinOnly && !inp.skin[i])) continue;
        xs.push(x);
        zs.push(P[i * 3 + 2]);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
      }
      if (xs.length >= 8) break;
    }
    if (!xs.length) return { x: skull.x, z: skull.z, w: 0.3 * skull.w };
    const med = (a: number[]) => a.sort((p, q) => p - q)[Math.floor(a.length / 2)];
    return { x: med(xs), z: med(zs), w: x1 - x0 };
  })();
  // jaw: where the front profile steps forward from the neck to the face. Per height slice the front-most z of the centre
  // column; the jaw is the lowest slice above the neck line whose front lies past 40 % of the way from the neck's front
  // to the face's front (a beard counts: it is where the head visually ends). Round e2e-3: the lowest front point was the
  // neck itself, so nothing was lowered and a long flat-cut neck stood on the collar.
  const SL = 60;
  const front = new Array<number>(SL).fill(-9);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (Math.abs(x - neck.x) > 0.22 * skull.w || y < 0 || y >= 1) continue;
    const k = Math.floor(y * SL);
    front[k] = Math.max(front[k], z);
  }
  const k0 = Math.max(0, Math.floor(ny * SL));
  let neckFront = -9, faceFront = -9;
  for (let k = k0; k < Math.min(SL, k0 + 3); k++) neckFront = Math.max(neckFront, front[k]);
  for (let k = k0; k < Math.floor(0.6 * SL); k++) faceFront = Math.max(faceFront, front[k]);
  let jawY = ny;
  let jawFound = false;
  if (neckFront > -9 && faceFront > neckFront) {
    const th = neckFront + 0.4 * (faceFront - neckFront);
    for (let k = k0; k < Math.floor(0.6 * SL); k++)
      if (front[k] >= th) {
        jawY = k / SL;
        jawFound = true;
        break;
      }
  }
  // the face: skin vertices from the jaw up to 0.3 of the height above it — sideways centre and front vs the seat axis
  let fx = 0, fc = 0, ff = -9;
  for (let i = 0; i < n; i++) {
    const yy = P[i * 3 + 1];
    if (!inp.skin[i] || yy < jawY || yy > jawY + 0.3) continue;
    fx += P[i * 3];
    fc++;
    ff = Math.max(ff, P[i * 3 + 2]);
  }
  // the seat axis: the face's front a fixed FACE_AHEAD skull widths in front of it and the face centred sideways
  // (round e2e-3: anchoring on the neck / skull centres left the face 0.36-0.68 ahead, which read as "forward" on some);
  // kept within reach of the neck so the stump stays inside the collar. No face found: between neck and skull (`back`).
  const fallX = neck.x + back * (skull.x - neck.x), fallZ = neck.z + back * (skull.z - neck.z);
  const reach = NECK_REACH * skull.w;
  let x = fc ? fx / fc : fallX;
  let z = fc ? ff - FACE_AHEAD * skull.w : fallZ;
  const off = Math.hypot(x - neck.x, z - neck.z);
  if (off > reach) {
    x = neck.x + ((x - neck.x) * reach) / off;
    z = neck.z + ((z - neck.z) * reach) / off;
  }
  // lower the head until only `shown` skull widths of neck remain under the jaw (the collar covers the rest)
  const y = Math.min(jawY, Math.max(ny, jawY - shown * skull.w));
  return {
    x, z, y,
    neck: { x: neck.x, z: neck.z, w: neck.w },
    skull: { x: skull.x, z: skull.z, w: skull.w },
    jawY,
    forward: (skull.z - neck.z) / Math.max(1e-6, skull.w),
    neckRatio: neck.w / Math.max(1e-6, skull.w),
    neckShown: (jawY - y) / Math.max(1e-6, skull.w),
    tilt: fc ? (fx / fc - x) / Math.max(1e-6, skull.w) : 0,
    neckOff: Math.hypot(neck.x - x, neck.z - z) / Math.max(1e-6, skull.w),
    faceAhead: fc ? (ff - z) / Math.max(1e-6, skull.w) : 0,
    jawFound,
  };
}

/** the seat's own QA (head frame, before any body): numbers outside these mean a head that will look wrong on a body */
export const SEAT_LIMITS = { faceAhead: [0.4, 0.6], neckShown: [0, 0.1], tilt: [-0.06, 0.06], neckOff: [0, 0.3] } as const;

export function seatQa(s: Seat): { ok: boolean; fails: string[] } {
  const fails: string[] = [];
  for (const [k, [lo, hi]] of Object.entries(SEAT_LIMITS) as [keyof typeof SEAT_LIMITS, readonly [number, number]][]) {
    const v = s[k] as number;
    if (!(v >= lo - 1e-6 && v <= hi + 1e-6)) fails.push(`${k} ${v.toFixed(3)} not in ${lo}..${hi}`);
  }
  return { ok: !fails.length, fails };
}
