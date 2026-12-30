// SATURN EXPLORE (SATURN-EXPLORE-DESIGN 4.3): a record race course = a closed, simple, seeded spline made of 1 u arc-length samples. Pure and deterministic (no three.js, no DOM, no Date / Math.random).
// A course is built from a seed + an archetype: control points on a star-shaped ring (angle strictly increasing, radius > 0, so the polygon is simple), a closed centripetal Catmull-Rom, resampled by arc length, a curvature repair, and a
// validation (closed, length, curvature, self-clearance, hairpins, turning, winding). An invalid attempt retries with a calmer amplitude (12 tries), the last resort is a guaranteed-valid stadium. It never throws, never returns an invalid course.
//
// Conventions (same as lib/saturnplay): the world is x / z, heading h has forward = (sin h, cos h). kappa = dh/ds: > 0 turns LEFT. The right-hand normal is (-cos h, sin h); a lateral offset `d` is positive to the RIGHT of travel.
// Lane u: -1 left, 0 middle, +1 right, d = u * laneW (the home's "left = outer" is the same: u = -1 is the left lane).

export const COURSE = {
  laneW: 2.2, /** the drivable half width = 3 lanes + shoulders */ half: 3.3, shoulder: 0.6, /** the guard wall (rim) centre line distance from the centre line */ wall: 4.1,
  rMin: 9, kMax: 1 / 9, lenMin: 260, lenMax: 420, /** the infield must hold a plaza (hiroba) with a hall: the pole of inaccessibility is at least this far from the centre line (plaza radius = inscribed - 5 >= 8) */ minInfield: 13,
  /** self-clearance: samples further apart than this in s must be at least `clearDist` apart in space */ clearS: 25, clearDist: 12.5,
  /** a hairpin: more than this much net turning inside `hairpinWin` u; at most `maxHairpins` runs per lap */ hairpinAngle: (120 * Math.PI) / 180, hairpinWin: 25, maxHairpins: 2,
  maxTurn: 3 * 2 * Math.PI, attempts: 12, archetypes: 6,
} as const;
export const ARCHETYPES = ['wobble-oval', 'kidney', 'one-hairpin', 'paperclip', 'clover', 'snake'] as const;
export type ArchetypeName = (typeof ARCHETYPES)[number];

export type Course = {
  seed: number; archetype: number; name: ArchetypeName;
  /** the lap length in u (= n * ds) */ length: number; n: number; ds: number; closed: true;
  /** samples, s = i * ds, s = 0 is the start gate */ x: number[]; z: number[]; /** heading of the tangent at the sample (forward = (sin h, cos h)), unwrapped so h[n-1] -> h[0] + winding * 2 pi */ h: number[];
  /** smoothed signed curvature (> 0 = left) */ k: number[]; y: number[];
  /** +1 = a left-turning lap (anticlockwise seen from above with z toward the viewer: heading increases), -1 = right */ winding: 1 | -1;
  /** the infield plaza (hiroba): its middle and radius (the genre hall stands in the middle; the genre label is inlaid in its floor). Always mode 'infield' since `minInfield` is validated. */ label: { cx: number; cz: number; r: number; mode: 'infield' | 'gate'; inscribed: number };
  /** how a trike gets in: the opening in the rim is at arc length `accessS` on the `side` (+1 right / -1 left of travel) facing the plaza; `dist` = the middle's distance from the centre line there */ plaza: { cx: number; cz: number; r: number; accessS: number; side: 1 | -1; dist: number };
  /** which attempt made it (0 = the first); `fallback` = the stadium */ attempt: number; fallback: boolean; hash: string;
};
export type CourseSpec = { seed: number; archetype: number };

// ---------- small pure helpers ----------
export const hash32 = (str: string): number => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return h >>> 0; };
const mulberry = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const TWO_PI = Math.PI * 2;
const wrapPi = (a: number) => { a = (a + Math.PI) % TWO_PI; if (a < 0) a += TWO_PI; return a - Math.PI; };

/** the three fixed shapes of a genre (the genre's index decides which archetypes, the variant picks one of three) */
const GENRE_ORDER = ['food', 'pet', 'vent', 'retire', 'fan', 'game', 'murmur', 'voiceplay'];
export function specFor(genre: string, variant: number): CourseSpec {
  const v = ((Math.floor(variant) % 3) + 3) % 3; const gi = Math.max(0, GENRE_ORDER.indexOf(genre));
  return { seed: hash32(`${genre}:${v}`), archetype: (gi + v * 2) % COURSE.archetypes };
}
/** a friend's course: their user id decides the shape for good */
export function specForHost(userId: string): CourseSpec { const s = hash32('host:' + userId); return { seed: s, archetype: (s >>> 7) % COURSE.archetypes }; }
/** any seed (the lab's ?seed=): the archetype comes from the seed unless given */
export const specForSeed = (seed: number, archetype?: number): CourseSpec => ({ seed: seed >>> 0, archetype: archetype === undefined ? (hash32('a:' + seed) >>> 5) % COURSE.archetypes : ((archetype % COURSE.archetypes) + COURSE.archetypes) % COURSE.archetypes });

// ---------- geometry ----------
type Pt = { x: number; z: number };
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);

/** a closed centripetal Catmull-Rom (alpha 0.5, Barry-Goldman) through `P`, `sub` points per segment */
function catmullClosed(P: Pt[], sub: number): Pt[] {
  const n = P.length, out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    const t0 = 0, t1 = t0 + Math.sqrt(Math.max(1e-9, dist(p0, p1))), t2 = t1 + Math.sqrt(Math.max(1e-9, dist(p1, p2))), t3 = t2 + Math.sqrt(Math.max(1e-9, dist(p2, p3)));
    for (let j = 0; j < sub; j++) {
      const t = t1 + ((t2 - t1) * j) / sub;
      const mix = (a: Pt, b: Pt, ta: number, tb: number, tt: number): Pt => { const w = (tt - ta) / (tb - ta); return { x: a.x + (b.x - a.x) * w, z: a.z + (b.z - a.z) * w }; };
      const A1 = mix(p0, p1, t0, t1, t), A2 = mix(p1, p2, t1, t2, t), A3 = mix(p2, p3, t2, t3, t);
      const B1 = mix(A1, A2, t0, t2, t), B2 = mix(A2, A3, t1, t3, t);
      out.push(mix(B1, B2, t1, t2, t));
    }
  }
  return out;
}
const polyLen = (P: Pt[]) => { let s = 0; for (let i = 0; i < P.length; i++) s += dist(P[i], P[(i + 1) % P.length]); return s; };
/** resample a closed polyline to `n` points of equal arc spacing, starting at P[0] */
function resample(P: Pt[], n: number): Pt[] {
  const L = polyLen(P), ds = L / n, out: Pt[] = []; let seg = 0, segStart = 0; const m = P.length;
  for (let i = 0; i < n; i++) {
    const target = i * ds;
    while (seg < m - 1 && segStart + dist(P[seg], P[(seg + 1) % m]) < target) { segStart += dist(P[seg], P[(seg + 1) % m]); seg++; }
    const a = P[seg], b = P[(seg + 1) % m], sl = dist(a, b) || 1e-9, w = Math.min(1, Math.max(0, (target - segStart) / sl));
    out.push({ x: a.x + (b.x - a.x) * w, z: a.z + (b.z - a.z) * w });
  }
  return out;
}
/** segment headings (i -> i+1), the unwrapped heading at each sample (mean of the two segments) and the smoothed signed curvature */
function frames(P: Pt[], ds: number): { h: number[]; k: number[]; raw: number[]; turn: number } {
  const n = P.length, seg: number[] = [];
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; seg.push(Math.atan2(b.x - a.x, b.z - a.z)); }
  // unwrap segment headings from segment 0
  const us: number[] = [seg[0]]; for (let i = 1; i < n; i++) us.push(us[i - 1] + wrapPi(seg[i] - us[i - 1]));
  const raw: number[] = []; let turn = 0;
  for (let i = 0; i < n; i++) { const dh = wrapPi(seg[i] - seg[(i + n - 1) % n]); raw.push(dh / ds); turn += dh; }
  const h: number[] = []; for (let i = 0; i < n; i++) { const prev = i === 0 ? us[0] + wrapPi(seg[n - 1] - us[0]) : us[i - 1]; h.push((prev + us[i]) / 2); }
  const W = 4, k: number[] = []; for (let i = 0; i < n; i++) { let a = 0, wsum = 0; for (let j = -W; j <= W; j++) { const w = W + 1 - Math.abs(j); a += raw[(i + j + n * 2) % n] * w; wsum += w; } k.push(a / wsum); } // a triangle window over 9 samples: the 1 u polyline's turning noise must not read as sharp bends
  return { h, k, raw, turn };
}

// ---------- the archetypes ----------
type ArchParams = { n: number; ax: number; az: number; /** the radial wobble of the control points (+- fraction) */ wob: number; g: (phi: number) => number };
function archetypeParams(arch: number, rnd: () => number, amp: number): ArchParams {
  const phi0 = rnd() * TWO_PI; const r1 = rnd(), r2 = rnd();
  const dphi = (phi: number, c: number) => wrapPi(phi - c);
  const blend = (g: (p: number) => number) => (phi: number) => 1 + amp * (g(phi) - 1);
  switch (arch) {
    case 0: return { n: 9 + Math.floor(rnd() * 3), wob: 0.22, ax: 1, az: 0.6 + 0.1 * r1 + (1 - amp) * 0.4, g: blend(() => 1) };
    case 1: return { n: 11, wob: 0.25, ax: 1, az: 0.72 + 0.08 * r1 + (1 - amp) * 0.2, g: blend((p) => 1 - 0.36 * Math.exp(-(dphi(p, phi0) ** 2) / 0.35)) };
    case 2: return { n: 12, wob: 0.2, ax: 1, az: 0.8 + 0.1 * r1 + (1 - amp) * 0.15, g: blend((p) => 1 + 1.3 * Math.exp(-(dphi(p, phi0) ** 2) / 0.06) - 0.15 * Math.cos(dphi(p, phi0))) };
    case 3: return { n: 12, wob: 0.16, ax: 1, az: 0.3 + 0.04 * r1 + (1 - amp) * 0.5, g: blend(() => 1) };
    case 4: return { n: 12, wob: 0.25, ax: 1, az: 0.88 + 0.08 * r1, g: blend((p) => 1 + 0.28 * Math.cos(3 * dphi(p, phi0))) };
    default: return { n: 12, wob: 0.25, ax: 1, az: 0.8 + 0.1 * r2, g: blend((p) => 1 + 0.48 * Math.cos(2 * dphi(p, phi0)) + 0.18 * Math.cos(dphi(p, phi0))) };
  }
}

/** the closed sample ring of one attempt: unscaled control polygon -> Catmull-Rom -> scaled to the target length -> equal arc samples */
function buildRing(spec: CourseSpec, attempt: number, amp: number, Ltarget: number, rnd: () => number): Pt[] {
  const ap = archetypeParams(spec.archetype, rnd, amp), N = ap.n; const ctrl: Pt[] = [];
  const off = rnd() * TWO_PI;
  for (let i = 0; i < N; i++) {
    const gap = TWO_PI / N, phi = off + i * gap + (rnd() - 0.5) * 0.4 * gap, noise = 1 + (rnd() - 0.5) * 2 * ap.wob * amp;
    const rho = Math.max(0.25, ap.g(phi) * noise);
    ctrl.push({ x: Math.cos(phi) * rho * ap.ax, z: Math.sin(phi) * rho * ap.az });
  }
  void attempt;
  const dense = catmullClosed(ctrl, 24), L0 = polyLen(dense), sc = Ltarget / L0;
  const scaled = dense.map((p) => ({ x: p.x * sc, z: p.z * sc }));
  return resample(scaled, Math.round(Ltarget));
}

/** relax the stretches whose curvature is above the limit: a smooth weight (a blurred excess) pulls each point toward the mean of its neighbours 5 samples either side, so no kink is made at the edge of a repaired stretch; then the lap is re-spaced and re-scaled to its length */
function repair(P: Pt[], Ltarget: number): Pt[] {
  let ring = P;
  for (let pass = 0; pass < 40; pass++) {
    const n = ring.length, ds = polyLen(ring) / n; const f = frames(ring, ds); let bad = false;
    const ex: number[] = f.k.map((k) => { const e = Math.min(1, Math.max(0, (Math.abs(k) - COURSE.kMax * 0.9) / (COURSE.kMax * 0.15))); if (Math.abs(k) > COURSE.kMax * 0.96) bad = true; return e; });
    if (!bad) break;
    const w: number[] = ex.map((_, i) => { let m = 0; for (let j = -10; j <= 10; j++) m = Math.max(m, ex[(i + j + n * 2) % n] * (1 - Math.abs(j) / 12)); return m; });
    const next = ring.map((p, i) => { if (w[i] < 1e-3) return p; const a = ring[(i + n - 5) % n], b = ring[(i + 5) % n]; const t = Math.min(0.7, w[i] * 0.7); return { x: p.x + ((a.x + b.x) / 2 - p.x) * t, z: p.z + ((a.z + b.z) / 2 - p.z) * t }; });
    const L = polyLen(next), sc = Ltarget / Math.max(1, L), cx = next.reduce((s, p) => s + p.x, 0) / n, cz = next.reduce((s, p) => s + p.z, 0) / n;
    ring = resample(next.map((p) => ({ x: cx + (p.x - cx) * sc, z: cz + (p.z - cz) * sc })), n);
  }
  return ring;
}

export type Check = { ok: boolean; reasons: string[]; maxK: number; hairpins: number; totalTurn: number; minClear: number };
/** the full validation of a built course (also used by the tests as the single source of the invariants) */
export function validateCourse(c: Pick<Course, 'x' | 'z' | 'h' | 'k' | 'n' | 'ds' | 'length' | 'winding'> & { label?: Course['label'] }): Check {
  const reasons: string[] = []; const n = c.n;
  const maxK = c.k.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  if (c.length < COURSE.lenMin || c.length > COURSE.lenMax) reasons.push('length');
  if (maxK > COURSE.kMax * 1.001) reasons.push('curvature');
  if (c.label && (c.label.mode !== 'infield' || c.label.inscribed < COURSE.minInfield)) reasons.push('infield');
  // the 5-sample chord measure sees kinks that the smoothed value hides
  let chordK = 0; for (let i = 0; i < n; i++) { const p = (i + n - 2) % n, q = (i + 2) % n; const h1 = Math.atan2(c.x[i] - c.x[p], c.z[i] - c.z[p]), h2 = Math.atan2(c.x[q] - c.x[i], c.z[q] - c.z[i]); chordK = Math.max(chordK, Math.abs(wrapPi(h2 - h1)) / (2 * c.ds)); }
  if (chordK > COURSE.kMax * 1.1) reasons.push('kink');
  for (let i = 0; i < n; i++) if (!Number.isFinite(c.x[i]) || !Number.isFinite(c.z[i])) { reasons.push('nan'); break; }
  // closed: the last step to the first sample is a normal step; the tangent is continuous over the seam
  const seam = Math.hypot(c.x[0] - c.x[n - 1], c.z[0] - c.z[n - 1]); if (Math.abs(seam - c.ds) > c.ds * 0.35) reasons.push('seam-gap');
  const dhSeam = Math.abs(wrapPi(c.h[0] - c.h[n - 1])); if (dhSeam > COURSE.kMax * c.ds * 1.5 + 1e-6) reasons.push('seam-tangent');
  // winding +-1 and total turning
  const f = frames(c.x.map((x, i) => ({ x, z: c.z[i] })), c.ds); const wind = f.turn / TWO_PI; if (Math.abs(Math.abs(wind) - 1) > 0.02 || Math.sign(wind) !== c.winding) reasons.push('winding');
  let tot = 0; for (let i = 0; i < n; i++) tot += Math.abs(f.raw[i]) * c.ds; if (tot > COURSE.maxTurn) reasons.push('turning');
  // self clearance: far in s => far in space
  const gapN = Math.ceil(COURSE.clearS / c.ds); let minClear = Infinity;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const ds = Math.min(j - i, n - (j - i)); if (ds <= gapN) continue; const dd = Math.hypot(c.x[i] - c.x[j], c.z[i] - c.z[j]); if (dd < minClear) minClear = dd; }
  if (minClear < COURSE.clearDist) reasons.push('clearance');
  // hairpins: net turning over a sliding window
  const w = Math.round(COURSE.hairpinWin / c.ds); let hairpins = 0, inRun = false;
  const wsum = (i: number) => { let s = 0; for (let j = 0; j < w; j++) s += f.raw[(i + j + 1) % n] * c.ds; return s; };
  const flags: boolean[] = []; for (let i = 0; i < n; i++) flags.push(Math.abs(wsum(i)) > COURSE.hairpinAngle);
  const first = flags.indexOf(false); if (first === -1) { hairpins = 99; } else { for (let q = 0; q < n; q++) { const v = flags[(first + q) % n]; if (v && !inRun) { hairpins++; inRun = true; } else if (!v) inRun = false; } }
  if (hairpins > COURSE.maxHairpins) reasons.push('hairpins');
  return { ok: reasons.length === 0, reasons, maxK, hairpins, totalTurn: tot, minClear };
}

/** the pole of inaccessibility on a 2 u grid: the point inside the loop farthest from the centre line */
function labelSpot(x: number[], z: number[]): Course['label'] {
  const n = x.length; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < n; i++) { x0 = Math.min(x0, x[i]); x1 = Math.max(x1, x[i]); z0 = Math.min(z0, z[i]); z1 = Math.max(z1, z[i]); }
  const inside = (px: number, pz: number) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) if ((z[i] > pz) !== (z[j] > pz) && px < ((x[j] - x[i]) * (pz - z[i])) / (z[j] - z[i]) + x[i]) c = !c; return c; };
  let best = { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, d: -1 };
  const step = Math.max(2, Math.min(x1 - x0, z1 - z0) / 60);
  for (let gx = x0; gx <= x1; gx += step) for (let gz = z0; gz <= z1; gz += step) {
    if (!inside(gx, gz)) continue; let dmin = Infinity; for (let i = 0; i < n; i++) { const d = (gx - x[i]) ** 2 + (gz - z[i]) ** 2; if (d < dmin) dmin = d; if (dmin < best.d * best.d) break; }
    const d = Math.sqrt(dmin); if (d > best.d) best = { cx: gx, cz: gz, d };
  }
  const inscribed = Math.max(0, best.d - step * 0.35), r = Math.min(22, inscribed - 5);
  return r >= 8 ? { cx: best.cx, cz: best.cz, r, mode: 'infield', inscribed } : { cx: best.cx, cz: best.cz, r: Math.max(0, Math.min(6, r)), mode: 'gate', inscribed };
}

/** the guaranteed-valid last resort: a stadium (two straights, two arcs of radius 15) with a seed-driven length and a slight bean asymmetry */
function stadium(rnd: () => number): Pt[] {
  const R = 15 + rnd() * 5, L = 290 + rnd() * 90, straight = Math.max(20, (L - Math.PI * 2 * R) / 2), pts: Pt[] = [];
  const asym = 1 + (rnd() - 0.5) * 0.3, n = Math.round(L);
  const total = 2 * straight + 2 * Math.PI * R; for (let i = 0; i < n; i++) {
    let s = (i / n) * total; let x: number, z: number;
    if (s < straight) { x = s - straight / 2; z = -R; } else if ((s -= straight) < Math.PI * R) { const a = -Math.PI / 2 + s / R; x = straight / 2 + Math.cos(a) * R * asym; z = Math.sin(a) * R; } else if ((s -= Math.PI * R) < straight) { x = straight / 2 - s; z = R; } else { s -= straight; const a = Math.PI / 2 + s / R; x = -straight / 2 + Math.cos(a) * R / asym; z = Math.sin(a) * R; }
    pts.push({ x, z });
  }
  return resample(pts, n);
}

/** start the lap at the calmest stretch (a straight, so the gate and the first row are easy to read) and rotate the arrays */
function rotateToCalm(P: Pt[], k: number[]): { P: Pt[]; shift: number } {
  const n = P.length, win = 14; let best = 0, bv = Infinity;
  for (let i = 0; i < n; i++) { let m = 0; for (let j = -win; j <= win; j++) m = Math.max(m, Math.abs(k[(i + j + n) % n])); if (m < bv - 1e-9) { bv = m; best = i; } }
  return { P: P.map((_, i) => P[(i + best) % n]), shift: best };
}

const geoHash = (x: number[], z: number[]) => { let h = 2166136261; for (let i = 0; i < x.length; i += 4) { h = Math.imul(h ^ Math.round(x[i] * 10), 16777619); h = Math.imul(h ^ Math.round(z[i] * 10), 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); };

function assemble(P0: Pt[], spec: CourseSpec, attempt: number, fallback: boolean, rnd: () => number): Course | null {
  const n0 = P0.length; const ds0 = polyLen(P0) / n0; const f0 = frames(P0, ds0);
  const rot = rotateToCalm(P0, f0.k); let P = rot.P;
  // direction from seed bit 0: mirror the loop (a left-turning lap becomes right-turning)
  const flip = (spec.seed & 1) === 1; if (flip) P = P.map((p) => ({ x: -p.x, z: p.z }));
  const n = P.length, length = polyLen(P), ds = length / n; const f = frames(P, ds);
  const winding: 1 | -1 = f.turn >= 0 ? 1 : -1;
  // centre the lap on the origin
  const cx = P.reduce((s, p) => s + p.x, 0) / n, cz = P.reduce((s, p) => s + p.z, 0) / n; const x = P.map((p) => p.x - cx), z = P.map((p) => p.z - cz);
  const base = { x, z, h: f.h, k: f.k, n, ds, length, winding };
  const label = labelSpot(x, z); const chk = validateCourse({ ...base, label }); if (!chk.ok) return null;
  void rnd;
  // the access: the sample nearest to the plaza middle, on the side facing it
  let bi = 0, bd = Infinity; for (let i = 0; i < n; i++) { const d = (x[i] - label.cx) ** 2 + (z[i] - label.cz) ** 2; if (d < bd) { bd = d; bi = i; } }
  const nx = -Math.cos(f.h[bi]), nz = Math.sin(f.h[bi]); const side: 1 | -1 = (label.cx - x[bi]) * nx + (label.cz - z[bi]) * nz > 0 ? 1 : -1;
  return { seed: spec.seed, archetype: spec.archetype, name: ARCHETYPES[spec.archetype], length, n, ds, closed: true, x, z, h: f.h, k: f.k, y: new Array<number>(n).fill(0), winding, label, plaza: { cx: label.cx, cz: label.cz, r: label.r, accessS: bi * ds, side, dist: Math.sqrt(bd) }, attempt, fallback, hash: geoHash(x, z) };
}

const cache = new Map<string, Course>();
/** the course of a spec. Deterministic, memoised, never throws, always valid. */
export function generateCourse(spec: CourseSpec, fresh = false): Course {
  const key = spec.seed + ':' + spec.archetype; const got = fresh ? undefined : cache.get(key); if (got) return got;
  let out: Course | null = null;
  for (let a = 0; a < COURSE.attempts && !out; a++) {
    const rnd = mulberry((spec.seed + Math.imul(a, 0x9e3779b9)) >>> 0), amp = Math.pow(0.85, a);
    const Lt = COURSE.lenMin + 30 + rnd() * (COURSE.lenMax - COURSE.lenMin - 70);
    try { out = assemble(repair(buildRing(spec, a, amp, Lt, rnd), Lt), spec, a, false, rnd); } catch { out = null; }
  }
  if (!out) { const rnd = mulberry(spec.seed ^ 0x51ed270b); out = assemble(stadium(rnd), spec, COURSE.attempts, true, rnd); }
  if (!out) throw new Error('course: the stadium fallback is invalid (a bug)'); // unreachable: pinned by the tests
  if (!fresh) { if (cache.size > 400) cache.clear(); cache.set(key, out); }
  return out;
}
/** the same thing for the lab / tests, straight from a seed */
export const courseFromSeed = (seed: number, archetype?: number): Course => generateCourse(specForSeed(seed, archetype));
/** the stadium directly (the tests pin it is valid for any seed) */
export function fallbackCourse(seed: number): Course | null { const rnd = mulberry(seed ^ 0x51ed270b); return assemble(stadium(rnd), { seed, archetype: 0 }, COURSE.attempts, true, rnd); }
