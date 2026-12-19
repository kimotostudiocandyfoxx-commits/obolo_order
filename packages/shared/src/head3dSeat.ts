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
 *     (`neckR`) and cut just inside the collar (`cutY`); the chin sits `chinLift` above the collar's front edge (round 3:
 *     a short body-thick neck about 13 % of the head shows; round 2's chin on the collar buried the jaw in the shoulders);
 *  3. the face's front plane is put a fixed distance in front of the body axis (`faceFront`, body units: just ahead of the
 *     chest front), so a face never sits in front of the body; the face is centred sideways; the lower face stays in front of
 *     the collar / hood rim (the collar is whole: the chin rises clear of it instead of the collar being cut);
 *     the chin is kept within CHIN_IO of the eye line (Tripo's neck blocks jutting forward are not the chin);
 *  4. QA in body units (`seatQa`): face plane in a band around the native head's, chin clear of the collar, visible neck
 *     length, lower face never inside the collar; a head outside the limits is flagged by the job, never shown.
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
/** round 6: the cranium's centre behind the face plane (interoculars) when the ears are not found (the median of the heads whose
 *  ears were found), and the depth range in which found ears are believed */
export const CRANIUM_DEPTH = 1.5;
export const CRANIUM_EARS: [number, number] = [1.1, 1.7];
/** a chin closer than this (x interocular) to the eyes is a scan that began on the face: rescanned from NECK_SPAN below the neck line
 *  (round 4: 1.1 -> 1.15, e06's chin at 1.11 was its mouth: with no neck the cut took its chin) */
export const CHIN_SHORT = 1.15;
export const NECK_SPAN = 0.1;
/** the chin range of the rescan (a long chin or a beard bottom) */
export const CHIN_IO_LONG: [number, number] = [1.1, 1.8];

export type HeadMeasure = {
  neck: { x: number; z: number; w: number };
  skull: { x: number; z: number; w: number };
  jawY: number;
  jawFound: boolean;
  /** the profile's jaw was moved into the eye-line range */
  jawClamped: boolean;
  /** the profile's jaw before the eye-line clamp */
  jawRaw?: number;
  /** the face: sideways centre, the front-most point (head frame); n = 0 when no skin face was found */
  face: { x: number; front: number; n: number };
  neckY: number;
  /** the lower face's front envelope (skin): [x, y, zMax] per small x / y bin, from just under the jaw up 0.2 */
  lower: [number, number, number][];
  /** round 4: the eye line (head frame) and the face plane at the eyes (the 80th percentile of skin z round the eyes and
   *  cheeks: not the nose, not glasses, not hair); only when the eye measure is known */
  eye?: { y: number; frac: number; plane: number; /** round 6: the cranium's centre (z, head frame): the ears when both are found and agree, else the face plane less CRANIUM_DEPTH interoculars */ cranium?: number; earsFound?: boolean };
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
  /** the body's own (native placeholder) head, chin to top: every member's face is sized to it, so the visible neck is measured against it */
  headH: number;
  /** round 4 (no neck; the gold standard e03): the eye line's height and the face plane's z (world), and the least chin height
   *  above the collar's front edge (a short chin is lifted to it) */
  eyeH?: number;
  plane?: number;
  chinMin?: number;
  /** round 6: the cranium centre's z (world): it leads the depth when set (the face then follows its own skull) */
  cranium?: number;
};
/** the robe body (measured 2026-12-19: collar front top 0.585, chest front 0.105, opening centre z −0.015, neck r ≈ 0.05) */
export const ROBE_BODY: BodyFrame = {
    // round 3 (owner 2026-12-19: round 1 too far forward with a thick neck, round 2 too far back with the jaw buried in the
  // collar): calibrated against the robe body's OWN head (chin 0.606, face front 0.145, no neck) and picked by eye from a
  // candidate grid (faceFront 0.13-0.19 x chinLift 0.02-0.06 on 5 heads, front / 3-4 / side, standing, Jupiter, Mercury):
  // the nose just ahead of the native face plane, the chin a short body-thick neck (about 13 % of the head) above the collar
  socketY: 0.605, collarTop: 0.578, chestFront: 0.105, collarZ: -0.015, neckR: 0.042, faceFront: 0.16, chinLift: 0.05, neckSink: 0.025, headH: 0.394,
  // ROUND 4 (owner 2026-12-19: "e03 is excellent, the others sit back or sink into the shoulders; no neck at all"): the gold
  // standard is e03 (turban + beard) as the owner saw it (faceFront 0.16, chinLift 0.04): its eye line at 0.845 and its nose at
  // 0.16. Every head now has its EYES at eyeH (the face-size rule then gives interocular = R_TARGET x eyeH) and its nose at
  // faceFront, whatever its hair, chin or beard; the neck is cut off (scene / job) and a short chin is lifted to chinMin
  eyeH: 0.845, chinMin: 0,
  // ROUND 6 (owner: most heads sit too far back, their skull mass behind the body; the face should lead): the depth follows the
  // CRANIUM (its centre at the ear canals, or 1.5 interoculars behind the face plane), not the nose: its centre at z −0.07, 0.055
  // in front of the body's axis (collarZ −0.015) — e03 had −0.10, most heads −0.12..−0.16; picked by eye (seat6/grid-cranium-*.jpg)
  cranium: -0.07,
  // measured on body-robe.glb (scene info.rimFront, 2026-12-19)
  // round 3: the collar is whole again (round 2's open collar let the jaw sink into the shoulders); its rim by height
  rim: [[0.55, 0.038], [0.56, 0.041], [0.57, 0.051], [0.58, 0.051], [0.59, 0.046], [0.6, 0.037], [0.61, 0.037], [0.62, 0.032], [0.63, 0.013], [0.64, 0.016], [0.645, -9]],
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
  world: { faceFront: number; faceOverChest: number; chinY: number; chinGap: number; neckZ: number; neckOff: number; tilt: number; rimPush: number; /** round 4: the eye line's height, the face plane's z (world) and how far a short chin lifted the head */ eyeH: number; plane: number; chinRaise: number; /** round 6: the cranium centre's z (world) */ cranium: number; /** the visible neck (chin above the collar) as a share of the head (chin to top) */ neckFrac: number; /** the lower face's least clearance in front of the collar / hood rim (9 = no rim beside it) */ rimClear: number };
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
  // the face's front for the threshold stops below the eyes when they are known (round 3: GLASSES stand far ahead of the
  // face; with them the 40 % mark rose to the mouth)
  const kTop = inp.eyeY != null && inp.eyeFrac ? Math.min(Math.floor(0.6 * SL), Math.floor((inp.eyeY - 0.4 * inp.eyeFrac) * SL)) : Math.floor(0.6 * SL);
  let faceFront = -9;
  for (let k = k0; k < kTop; k++) faceFront = Math.max(faceFront, front[k]);
  /** the lowest slice from kS up whose front lies past 40 % of the way from the neck's front to the face's front */
  const scan = (kS: number, neckFront: number) => {
    if (!(neckFront > -9 && faceFront > neckFront)) return -1;
    const th = neckFront + 0.4 * (faceFront - neckFront);
    for (let k = kS; k < Math.floor(0.6 * SL); k++) if (front[k] >= th) return k;
    return -1;
  };
  let nf = -9;
  for (let k = k0; k < Math.min(SL, k0 + 3); k++) nf = Math.max(nf, front[k]);
  let kj = scan(k0, nf);
  let jawY = kj >= 0 ? kj / SL : ny;
  let jawFound = kj >= 0;
  let io: [number, number] = CHIN_IO;
  // round 3 (e12, e08, d01, w02, e11: the neck rule's line sat INSIDE a long chin or a beard, the scan began on the face and
  // the chin was taken at the mouth: the head sank, the robe brooch showed at the mouth, the chin was cut): when the chin
  // comes out closer than CHIN_SHORT x interocular to the eyes, the scan is redone from NECK_SPAN below the neck line, with the
  // neck's front the back-most slice there, and the long range CHIN_IO_LONG (a long chin or a beard counts)
  if (inp.eyeY != null && inp.eyeFrac && (inp.eyeY - jawY) / inp.eyeFrac < CHIN_SHORT) {
    const kA = Math.max(0, Math.floor((ny - NECK_SPAN) * SL));
    let nb = 9;
    for (let k = kA; k < Math.min(SL, k0 + 3); k++) if (front[k] > -9) nb = Math.min(nb, front[k]);
    const k2 = scan(kA, nb === 9 ? -9 : nb);
    if (k2 >= 0 && k2 / SL < jawY) ((kj = k2), (jawY = k2 / SL), (jawFound = true), (io = CHIN_IO_LONG));
  }
  // the eye line keeps the chin honest (a neck block jutting forward under the chin is not the chin)
  let jawClamped = false;
  const jawRaw = jawY;
  if (inp.eyeY != null && inp.eyeFrac) {
    const lo = inp.eyeY - io[1] * inp.eyeFrac, hi = inp.eyeY - io[0] * inp.eyeFrac;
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
  let eye: HeadMeasure['eye'];
  if (inp.eyeY != null && inp.eyeFrac) {
    const ey = inp.eyeY, ef = inp.eyeFrac, cx = fc ? fx / fc : skull.x, zs: number[] = [];
    for (let i = 0; i < n; i++) {
      const y = P[i * 3 + 1];
      if (inp.skin[i] && y > ey - 0.5 * ef && y < ey + 0.3 * ef && Math.abs(P[i * 3] - cx) < 0.8 * ef) zs.push(P[i * 3 + 2]);
    }
    zs.sort((a, b) => a - b);
    if (zs.length >= 8) {
      // the face plane; implausibly far behind the nose (w02: its skin round the eyes was mostly hidden, 2.8 interoculars back) it
      // is taken at the median nose depth instead
      let plane = zs[Math.floor(zs.length * 0.8)];
      const nose = fc ? ff : faceFront;
      if (nose - plane > 0.8 * ef) plane = nose - 0.25 * ef;
      // the ears: the outermost skin on each side round the eye line (the cranium's centre lies at the ear canals). Hair of a
      // skin-like colour fakes them, so they count only when both sides agree and sit at a plausible depth
      const L: [number, number][] = [], R: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const y = P[i * 3 + 1];
        if (!inp.skin[i] || y < ey - 0.7 * ef || y > ey + 0.1 * ef) continue;
        const dx = P[i * 3] - cx;
        (dx > 0 ? L : R).push([Math.abs(dx), P[i * 3 + 2]]);
      }
      const ear = (a: [number, number][]) => { a.sort((p, q) => q[0] - p[0]); const t = a.slice(0, Math.max(3, Math.floor(a.length * 0.03))); return t.length ? t.reduce((s, p) => s + p[1], 0) / t.length : NaN; };
      const dl = (plane - ear(L)) / ef, dr = (plane - ear(R)) / ef;
      const ok = Number.isFinite(dl) && Number.isFinite(dr) && Math.abs(dl - dr) < 0.3 && Math.min(dl, dr) > CRANIUM_EARS[0] && Math.max(dl, dr) < CRANIUM_EARS[1];
      const d = ok ? (dl + dr) / 2 : CRANIUM_DEPTH;
      eye = { y: ey, frac: ef, plane: r4(plane), cranium: r4(plane - d * ef), earsFound: ok };
    }
  }
  return { neck, skull, jawY, jawRaw, jawFound, jawClamped, face: { x: fc ? fx / fc : skull.x, front: fc ? ff : faceFront, n: fc }, neckY: ny, lower, ...(eye ? { eye } : {}) };
}

/**
 * Where the head goes on the body, for the head's scale `k` (head units → body units). The scene places a head-frame point
 * v at body point (v − seat) · k + socket.
 */
export function seatOnBody(m: HeadMeasure, k: number, body: BodyFrame = ROBE_BODY): Seat {
  const x = m.face.x;
  // the face front plane at body.faceFront ...
  const byEye = !!(m.eye && body.eyeH != null);
  // depth: by the face plane at the eyes when the body names one, else (the default) the nose at `faceFront` as e03 had it
  let z = byEye && body.cranium != null && m.eye!.cranium != null ? m.eye!.cranium - body.cranium / k : byEye && body.plane != null ? m.eye!.plane - body.plane / k : m.face.front - body.faceFront / k;
  // ... but the lower face never behind the collar / hood rim (round 2: moving the face back hid the mouth behind the tall robe collar)
  let y0 = byEye ? m.eye!.y - (body.eyeH! - body.socketY) / k : m.jawY - (body.collarTop + body.chinLift - body.socketY) / k;
  // round 4: the chin never below `chinMin` over the collar's front edge (a short chin would sink the jaw into the shoulders)
  let chinRaise = 0;
  if (byEye) {
    // the chin that must clear the collar: a beard reaching further than CHIN_IO[1] interoculars under the eyes may rest on the
    // collar (as e03's does), so the chin point is never taken lower than that
    const jc = Math.max(m.jawY, m.eye!.y - CHIN_IO[1] * m.eye!.frac);
    const yMin = jc - (body.collarTop + (body.chinMin ?? 0) - body.socketY) / k; // the seat y with the chin exactly at chinMin
    if (y0 > yMin) ((chinRaise = (y0 - yMin) * k), (y0 = yMin));
  }
  const rimAt = (wy: number) => { const r = body.rim; if (wy <= r[0][0]) return r[0][1]; for (let i = 1; i < r.length; i++) if (wy <= r[i][0]) { const t = (wy - r[i - 1][0]) / (r[i][0] - r[i - 1][0]); return r[i - 1][1] + t * (r[i][1] - r[i - 1][1]); } return -9; };
  let rimPush = 0;
  // only the lower face AHEAD of the body's neck counts (round 3, e03: the sideburns / jaw corners behind the neck sit inside
  // the hood, which frames them; pushing the whole head forward for them was round 1's "face in front of the body")
  const z0 = z, ahead = (pz: number) => (pz - z0) * k > body.collarZ + body.neckR;
  for (const [px, py, pz] of m.lower) {
    const wy = (py - y0) * k + body.socketY, wx = Math.abs((px - x) * k);
    if (wx < body.rimX[0] || wx > body.rimX[1] || wy > body.rim[body.rim.length - 1][0] || !ahead(pz)) continue;
    const need = pz - (rimAt(wy) + RIM_CLEAR) / k; // z must be at most this
    if (need < z) { rimPush = Math.max(rimPush, (z - need) * k); z = need; }
  }
  const y = y0; // the chin `chinLift` above the collar's front edge
  // the lower face vs the collar after the seat: no part of the jaw / cheeks inside the shoulders
  let rimClear = 9;
  for (const [px, py, pz] of m.lower) {
    const wy = (py - y) * k + body.socketY, wx = Math.abs((px - x) * k);
    if (wx < body.rimX[0] || wx > body.rimX[1] || wy > body.rim[body.rim.length - 1][0] || !ahead(pz)) continue;
    const r = rimAt(wy);
    if (r > -1) rimClear = Math.min(rimClear, (pz - z) * k - r);
  }
  const faceFrontW = (m.face.front - z) * k;
  const chinY = ((byEye ? Math.max(m.jawY, m.eye!.y - CHIN_IO[1] * m.eye!.frac) : m.jawY) - y) * k + body.socketY;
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
      neckFrac: (chinY - body.collarTop) / body.headH,
      rimClear,
      eyeH: m.eye ? (m.eye.y - y) * k + body.socketY : NaN,
      plane: m.eye ? (m.eye.plane - z) * k : NaN,
      cranium: m.eye?.cranium != null ? (m.eye.cranium - z) * k : NaN,
      chinRaise,
    },
  };
}

/** the seat's QA, in body units (strict; owner 2026-12-19: a wrong neck must never reach a member) */
// round 3: the face plane in a band around the native head's (0.04 over the chest; the nose may be a little ahead), the chin
// clear of the collar, a short visible neck (8-22 % of the head), the lower face never inside the collar
// round 4 (no neck, eyes at e03's height): the nose in the band round e03's, the chin from the collar's front edge up to
// 0.10 over it (higher reads as floating), a short chin lifted at most 0.02 (more: the eyes leave e03's line), the lower
// face never inside the collar
export const SEAT_LIMITS = { faceOverChest: [0.03, 0.16], chinGap: [-0.001, 0.1], chinRaise: [0, 0.02], rimClear: [0.005, 9], jaw: [1, 1] } as const;

export function seatQa(s: Seat): { ok: boolean; fails: string[] } {
  const v: Record<keyof typeof SEAT_LIMITS, number> = { faceOverChest: s.world.faceOverChest, chinGap: s.world.chinGap, chinRaise: s.world.chinRaise, rimClear: s.world.rimClear, jaw: s.m.jawFound ? 1 : 0 };
  const fails: string[] = [];
  for (const [key, [lo, hi]] of Object.entries(SEAT_LIMITS) as [keyof typeof SEAT_LIMITS, readonly [number, number]][]) {
    const x = v[key];
    if (!(x >= lo - 1e-6 && x <= hi + 1e-6)) fails.push(key === 'jaw' ? 'jaw not found' : `${key} ${x.toFixed(4)} not in ${lo}..${hi}`);
  }
  return { ok: !fails.length, fails };
}
