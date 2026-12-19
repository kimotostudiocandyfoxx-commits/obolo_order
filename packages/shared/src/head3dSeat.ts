/**
 * How a member's 3D head sits on the shared body (design/spec/user-head-pipeline.md §3a "Seat", owner 2026-12-19, round 2:
 * "the face must not sit in front of the body; the neck must be the body's own size or not show; profile images are the top
 * priority"). Pure geometry, shared by the lab scene (placement at runtime) and the head job (stored with the head; every
 * tier R / M / S uses the same seat).
 *
 * Head frame: the Tripo head turned to face +z, scaled to height 1, lowest point at y = 0 (the lab scene's frame).
 * Body frame: the robe body, feet at y = 0, height 1, front +z (the same for every planet: the planet forms carry this body).
 *
 * The rule, anchored on the head's OWN geometry (never the hair box):
 *  1. measure the jaw (where the front profile steps forward from the neck to the face; a beard counts), the face (skin from
 *     the jaw up: its sideways centre and its front), the neck centre and the skull;
 *  2. the head's own neck is trimmed to the BODY's neck size: the skin under the jaw is squeezed to the body's neck radius
 *     (`neckR`) and cut just inside the collar (`cutY`); the chin sits `chinLift` above the collar's front edge (round 2:
 *     sinking the chin into the tall robe collar hid the mouth), so a short body-sized neck makes the join, never a thick one;
 *  3. the face's front plane is put a fixed distance in front of the body axis (`faceFront`, body units: just ahead of the
 *     chest front), so a face never sits in front of the body; the face is centred sideways; the lower face stays in front of
 *     the collar's front rim (the robe's tall front collar is opened in the scene; the hood's sides may frame the cheeks);
 *     the chin is kept within CHIN_IO of the eye line (Tripo's neck blocks jutting forward are not the chin);
 *  4. QA in body units (`seatQa`): a head outside the limits is flagged by the job, never shown.
 */
export type SeatInput = {
  /** vertex positions x, y, z in the head frame */
  pos: ArrayLike<number>;
  /** 1 = the vertex is skin coloured (the member's own skin reference) */
  skin: ArrayLike<number>;
  /** the neck line (head frame), from the neck rule (scripts/head3d/neck.mjs) */
  neckY: number;
  /** the eye measure of the clean front view (fractions of the head height): the chin is kept within CHIN_IO of the eyes */
  eyeY?: number;
  eyeFrac?: number;
};

/** the chin lies this many interoculars below the eye line on the chibi heads (19 test heads 0.95-1.45 where the profile
 *  step was right; Tripo's chunky neck blocks that jut forward put the step lower: e12 1.71, d01 1.85) */
export const CHIN_IO: [number, number] = [0.95, 1.45];

export type HeadMeasure = {
  neck: { x: number; z: number; w: number };
  skull: { x: number; z: number; w: number };
  jawY: number;
  jawFound: boolean;
  /** the profile's jaw was moved into the eye-line range */
  jawClamped: boolean;
  /** the face: sideways centre, the front-most point (head frame); n = 0 when no skin face was found */
  face: { x: number; front: number; n: number };
  neckY: number;
  /** the lower face's front envelope (skin): [x, y, zMax] per small x / y bin, from just under the jaw up 0.2 */
  lower: [number, number, number][];
};

/** the body the heads sit on (measured on body-robe.glb in the lab scene, figure units; the socket includes the scene's lift) */
export type BodyFrame = {
  /** height of the head socket (the head point `y` lands here) */
  socketY: number;
  /** the collar's front top edge */
  collarTop: number;
  /** the chest's front (z) */
  chestFront: number;
  /** the collar opening's centre (z) and the body's own neck radius */
  collarZ: number;
  neckR: number;
  /** where the face's front plane goes (z) */
  faceFront: number;
  /** the chin's height above the collar's front edge */
  chinLift: number;
  /** the collar / hood rim's front (z) by height, at the sides (|x| 0.025-0.13): the lower face must stay in front of it */
  rim: [number, number][];
  /** the rim's sideways reach (|x| range where the hood's front edges are; under the chin is the open neck) */
  rimX: [number, number];
  /** how far the trimmed neck reaches into the collar below its front edge */
  neckSink: number;
};
/** the robe body (measured 2026-12-19: collar front top 0.585, chest front 0.105, opening centre z −0.015, neck r ≈ 0.05) */
export const ROBE_BODY: BodyFrame = {
  socketY: 0.605, collarTop: 0.578, chestFront: 0.105, collarZ: -0.015, neckR: 0.042, faceFront: 0.13, chinLift: 0.02, neckSink: 0.025,
  // measured on body-robe.glb (scene info.rimFront, 2026-12-19)
  // the front collar rim above 0.578 is cut away in the scene (the open collar), only the hood behind stays (z < −0.005)
  // above the cut only the hood's side edges remain: they may FRAME the cheeks (a hood around a face), so no constraint there
  rim: [[0.56, 0.041], [0.57, 0.063], [0.578, 0.066], [0.582, -9]],
  rimX: [0.08, 0.14],
};
/** how far the lower face stays in front of the collar / hood rim */
export const RIM_CLEAR = 0.008;

export type Seat = {
  /** the head-frame point put on the body's socket (x, y, z) */
  x: number;
  y: number;
  z: number;
  /** head frame: skin below this is cut (just inside the collar) */
  cutY: number;
  /** head frame: skin under the jaw is squeezed toward this point (the body's neck axis) to at most `neckRMax` */
  neckAxis: { x: number; z: number };
  neckRMax: number;
  m: HeadMeasure;
  /** body units, after placing with the head's scale k */
  world: { faceFront: number; faceOverChest: number; chinY: number; chinGap: number; neckZ: number; neckOff: number; tilt: number; rimPush: number };
};


export function measureHead(inp: SeatInput): HeadMeasure {
  const P = inp.pos;
  const n = Math.floor(P.length / 3);
  const ny = inp.neckY;
  let sx = 0, sz = 0, sc = 0, x0 = 9, x1 = -9;
  for (let i = 0; i < n; i++) {
    const y = P[i * 3 + 1];
    if (y < 0.55 || y > 0.9) continue;
    const x = P[i * 3];
    sx += x;
    sz += P[i * 3 + 2];
    sc++;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
  }
  const skull = sc ? { x: sx / sc, z: sz / sc, w: x1 - x0 } : { x: 0, z: 0, w: 1 };
  // the neck centre: MEDIAN of the skin vertices of the neck band near the head's middle (hair / a drape do not pull it)
  const neck = (() => {
    const xs: number[] = [], zs: number[] = [];
    let a = 9, b = -9;
    for (const skinOnly of [true, false]) {
      for (let i = 0; i < n; i++) {
        const y = P[i * 3 + 1], x = P[i * 3];
        if (y < ny - 0.015 || y > ny + 0.035 || Math.abs(x - skull.x) > 0.3 * skull.w || (skinOnly && !inp.skin[i])) continue;
        xs.push(x);
        zs.push(P[i * 3 + 2]);
        a = Math.min(a, x);
        b = Math.max(b, x);
      }
      if (xs.length >= 8) break;
    }
    if (!xs.length) return { x: skull.x, z: skull.z, w: 0.3 * skull.w };
    const med = (v: number[]) => v.sort((p, q) => p - q)[Math.floor(v.length / 2)];
    return { x: med(xs), z: med(zs), w: b - a };
  })();
  // the jaw: per height slice the front-most z of the centre column; the lowest slice above the neck line whose front lies
  // past 40 % of the way from the neck's front to the face's front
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
  // the eye line keeps the chin honest (a neck block jutting forward under the chin is not the chin)
  let jawClamped = false;
  if (inp.eyeY != null && inp.eyeFrac) {
    const lo = inp.eyeY - CHIN_IO[1] * inp.eyeFrac, hi = inp.eyeY - CHIN_IO[0] * inp.eyeFrac;
    const j2 = Math.max(lo, Math.min(hi, jawY));
    if (j2 !== jawY) (jawY = j2), (jawClamped = true);
  }
  // the face: skin from the jaw up 0.3: sideways centre and front
  let fx = 0, fc = 0, ff = -9;
  for (let i = 0; i < n; i++) {
    const y = P[i * 3 + 1];
    if (!inp.skin[i] || y < jawY || y > jawY + 0.3) continue;
    fx += P[i * 3];
    fc++;
    ff = Math.max(ff, P[i * 3 + 2]);
  }
  // the lower face's front envelope (skin; 8 x-bins across the skull, 10 y-bins from the jaw up 0.2)
  const XB = 8, YB = 10, env = new Map<number, [number, number, number]>();
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (!inp.skin[i] || y < jawY + 0.01 || y > jawY + 0.2 || z < neck.z) continue; // the FACE: front skin only (the nape sits in the hood)
    const bx = Math.floor(((x - skull.x) / skull.w + 0.5) * XB), by = Math.floor(((y - jawY + 0.02) / 0.22) * YB);
    if (bx < 0 || bx >= XB || by < 0 || by >= YB) continue;
    const key = by * XB + bx, cur = env.get(key);
    if (!cur || z > cur[2]) env.set(key, [x, y, z]);
  }
  const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
  const lower = [...env.values()].map(([a, b, c]) => [r4(a), r4(b), r4(c)] as [number, number, number]);
  return { neck, skull, jawY, jawFound, jawClamped, face: { x: fc ? fx / fc : skull.x, front: fc ? ff : faceFront, n: fc }, neckY: ny, lower };
}

/**
 * Where the head goes on the body, for the head's scale `k` (head units → body units). The scene places a head-frame point
 * v at body point (v − seat) · k + socket.
 */
export function seatOnBody(m: HeadMeasure, k: number, body: BodyFrame = ROBE_BODY): Seat {
  const x = m.face.x;
  // the face front plane at body.faceFront ...
  let z = m.face.front - body.faceFront / k;
  // ... but the lower face never behind the collar / hood rim (round 2: moving the face back hid the mouth behind the tall robe collar)
  const y0 = m.jawY - (body.collarTop + body.chinLift - body.socketY) / k;
  const rimAt = (wy: number) => { const r = body.rim; if (wy <= r[0][0]) return r[0][1]; for (let i = 1; i < r.length; i++) if (wy <= r[i][0]) { const t = (wy - r[i - 1][0]) / (r[i][0] - r[i - 1][0]); return r[i - 1][1] + t * (r[i][1] - r[i - 1][1]); } return -9; };
  let rimPush = 0;
  for (const [px, py, pz] of m.lower) {
    const wy = (py - y0) * k + body.socketY, wx = Math.abs((px - x) * k);
    if (wx < body.rimX[0] || wx > body.rimX[1] || wy > body.rim[body.rim.length - 1][0]) continue;
    const need = pz - (rimAt(wy) + RIM_CLEAR) / k; // z must be at most this
    if (need < z) { rimPush = Math.max(rimPush, (z - need) * k); z = need; }
  }
  const y = y0; // the chin `chinLift` above the collar's front edge
  const faceFrontW = (m.face.front - z) * k;
  const chinY = (m.jawY - y) * k + body.socketY;
  return {
    x, y, z,
    cutY: m.jawY - (body.chinLift + body.neckSink) / k,
    neckAxis: { x, z: z + body.collarZ / k },
    neckRMax: body.neckR / k,
    m,
    world: {
      faceFront: faceFrontW,
      faceOverChest: faceFrontW - body.chestFront,
      chinY,
      chinGap: chinY - body.collarTop,
      neckZ: (m.neck.z - z) * k,
      neckOff: Math.abs((m.neck.z - z) * k - body.collarZ),
      tilt: (m.face.x - x) * k,
      rimPush,
    },
  };
}

/** the seat's QA, in body units (strict; owner 2026-12-19: a wrong neck must never reach a member) */
export const SEAT_LIMITS = { faceOverChest: [0, 0.09], chinGap: [0.005, 0.04], jaw: [1, 1] } as const;

export function seatQa(s: Seat): { ok: boolean; fails: string[] } {
  const v: Record<keyof typeof SEAT_LIMITS, number> = { faceOverChest: s.world.faceOverChest, chinGap: s.world.chinGap, jaw: s.m.jawFound ? 1 : 0 };
  const fails: string[] = [];
  for (const [key, [lo, hi]] of Object.entries(SEAT_LIMITS) as [keyof typeof SEAT_LIMITS, readonly [number, number]][]) {
    const x = v[key];
    if (!(x >= lo - 1e-6 && x <= hi + 1e-6)) fails.push(key === 'jaw' ? 'jaw not found' : `${key} ${x.toFixed(4)} not in ${lo}..${hi}`);
  }
  return { ok: !fails.length, fails };
}
