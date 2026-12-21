/**
 * Where the camera goes to chat with a friend (owner 12/20: the friend used to be dragged to a spot in front of the sofa and the hero was pulled along; neither may move any more).
 * The friend STAYS where it stands (it only turns toward the camera in place) and the CAMERA goes to it: to a point `dist` avatar heights from the friend, at eye level, looking at it.
 * Which side of the friend the camera takes is chosen here (pure, tested): the open ground, not through the sofa / table / dome, not inside the hero, inside the plaza,
 * and among the sides that qualify the one that is closest to the hero's side (the shortest camera move, and the friend, which usually faces the hero, turns the least).
 * The background of the 3D approach is simply whatever lies behind the friend.
 */
export type V2 = { x: number; z: number };
export type Circle = { x: number; z: number; r: number };
/** the camera's picture, for the hero-in-frame test: vertical fov (deg), aspect and the extra angle (deg) that covers the sideways view offset of wide screens (chatViewShift) */
export type Frame = { fovV: number; aspect: number; marginDeg?: number };
export type CamPick = { /** unit vector friend -> camera */ dir: V2; cam: V2; /** the yaw (0 = +z) the friend faces: toward the camera */ yaw: number; /** the distance actually used (shortened when cramped) */ dist: number; /** every test passed */ clear: boolean; score: number };

/** the camera stays at least this far (avatar heights) from any obstacle's edge; the view line to the friend is checked with it, thinner */
export const CAM_CLEAR = 0.45;
export const LINE_CLEAR = 0.12;
const N_DIRS = 24;

const distToCircle = (p: V2, c: Circle) => Math.hypot(p.x - c.x, p.z - c.z) - c.r;
/** the capsule solids of the world (Jupiter units: x, z, yaw, half, r) as circles in avatar heights (u = 1 / hero height) */
export function circlesOfSolids(solids: { x: number; z: number; yaw: number; half: number; r: number }[], u: number): Circle[] {
  const out: Circle[] = [];
  for (const s of solids) {
    const ax = Math.cos(s.yaw), az = -Math.sin(s.yaw);
    const n = Math.max(1, Math.ceil((s.half * 2) / Math.max(0.2, s.r)));
    for (let i = 0; i <= n; i++) { const t = n === 0 ? 0 : (i / n) * 2 - 1; out.push({ x: (s.x + ax * s.half * t) * u, z: (s.z + az * s.half * t) * u, r: s.r * u }); }
  }
  return out;
}

export function pickChatCamera(o: {
  friend: V2; hero: V2; dist: number;
  /** obstacles (avatar heights): the sofa, the table, the dome ... */
  circles: Circle[];
  /** the hero is solid to the eye too: the camera is not inside it and the view line is not through it */
  heroR?: number;
  /** the camera must stay inside this disc */
  bound: { centre: V2; r: number };
  /** the friend's current yaw (0 = +z): a side near where it already faces wins ties (a small turn) */
  friendYaw?: number;
  /** the chat camera's picture: a side that keeps the hero OUT of the frame (or hidden behind the friend) wins; without it the old rule (the hero's side) applies */
  frame?: Frame;
}): CamPick {
  const { friend, hero, circles, bound } = o;
  const circs: Circle[] = [...circles, { x: hero.x, z: hero.z, r: o.heroR ?? 0.3 }];
  let hx = hero.x - friend.x, hz = hero.z - friend.z;
  const hl = Math.hypot(hx, hz);
  if (hl < 1e-4) { hx = 0; hz = 1; } else { hx /= hl; hz /= hl; }
  const fx = o.friendYaw != null ? Math.sin(o.friendYaw) : hx, fz = o.friendYaw != null ? Math.cos(o.friendYaw) : hz;
  let best: CamPick | null = null, fallback: CamPick | null = null;
  for (const dist of [o.dist, o.dist * 0.75, o.dist * 0.55]) {
    for (let i = 0; i < N_DIRS; i++) {
      const a = (i / N_DIRS) * Math.PI * 2;
      const dir = { x: Math.sin(a), z: Math.cos(a) };
      const cam = { x: friend.x + dir.x * dist, z: friend.z + dir.z * dist };
      let clearance = Infinity;
      for (const c of circs) clearance = Math.min(clearance, distToCircle(cam, c));
      let line = Infinity; // the view line friend -> camera (the friend itself may stand next to the sofa: only the part away from the friend counts)
      for (let k = 2; k <= 8; k++) { const t = k / 8, p = { x: friend.x + dir.x * dist * t, z: friend.z + dir.z * dist * t }; for (const c of circs) line = Math.min(line, distToCircle(p, c)); }
      const inside = Math.hypot(cam.x - bound.centre.x, cam.z - bound.centre.z) <= bound.r;
      const ok = clearance >= CAM_CLEAR && line >= LINE_CLEAR && inside;
      // owner 12/21: the hero used to land IN FRONT of the friend in the chat picture (the camera took the hero's side, the hero stood 1.2 heights from the friend): with a frame, the side where
      // the hero is out of the picture wins; the hero is always within ~1.2 of the friend, so the best a side can do is put it straight behind the friend (hidden by it), and that wins
      const hf = o.frame ? heroInFrame(cam, friend, hero, o.frame, (o.heroR ?? 0.3) * 0.5) : null;
      const heroTerm = hf ? (hf.inFrame ? (hf.behind ? -0.3 : -3) : 0.2) - 0.8 * (dir.x * hx + dir.z * hz) : dir.x * hx + dir.z * hz;
      const score = heroTerm + 0.5 * (dir.x * fx + dir.z * fz) + 0.5 * Math.min(1, Math.max(-1, clearance / 3)) - (inside ? 0 : 3);
      const pick: CamPick = { dir, cam, yaw: Math.atan2(dir.x, dir.z), dist, clear: ok, score };
      if (ok && (!best || score > best.score + 1e-9)) best = pick;
      const fb = { ...pick, score: Math.min(clearance, line + 0.3) - (inside ? 0 : 5) + 0.01 * score };
      if (!fallback || fb.score > fallback.score) fallback = fb;
    }
    if (best) return best;
  }
  return fallback!;
}

/** the camera position and look target at chat progress k (0 = the plaza camera, 1 = the chat camera): a straight blend; heights are the caller's */
export const blend2 = (a: V2, b: V2, k: number): V2 => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });

/**
 * The camera's way from where it is (a) to the chat point (b) is a straight blend; when that line would pass through an obstacle (the sofa, the dome, another friend) it gets a
 * sideways bulge, `4 k (1 - k) * detour` (0 at both ends, so the start and the end do not change): the vector `detour` is chosen so the middle of the way clears the nearest
 * blocking circle by `margin`; up to 3 passes for several obstacles. Pure (tested).
 */
export function detourOffset(a: V2, b: V2, circles: Circle[], margin = 1.2): V2 {
  const corr = { x: 0, z: 0 };
  const at = (k: number) => ({ x: a.x + (b.x - a.x) * k + 4 * k * (1 - k) * corr.x, z: a.z + (b.z - a.z) * k + 4 * k * (1 - k) * corr.z });
  for (let pass = 0; pass < 3; pass++) {
    let worst: { c: Circle; k: number; gap: number } | null = null;
    for (let i = 1; i < 20; i++) { const k = i / 20, p = at(k); for (const c of circles) { const gap = distToCircle(p, c) - margin; if (gap < 0 && (!worst || gap < worst.gap)) worst = { c, k, gap }; } }
    if (!worst) break;
    const p = at(worst.k);
    // slide the point sideways (along n, perpendicular to the way) until it is R from the circle's centre
    let tx = b.x - a.x, tz = b.z - a.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = -tz, nz = tx, vx = worst.c.x - p.x, vz = worst.c.z - p.z;
    const along = vx * tx + vz * tz, lat = vx * nx + vz * nz, R = worst.c.r + margin + 0.05;
    if (R * R <= along * along) break;
    const sgn = Math.abs(lat) < 1e-3 ? 1 : -Math.sign(lat);
    const shift = sgn * Math.sqrt(R * R - along * along) + lat, w = 4 * worst.k * (1 - worst.k) || 1;
    corr.x += (nx * shift) / w; corr.z += (nz * shift) / w;
  }
  return corr;
}


// ---------------------------------------------------------------------------------------------------------------------------------
// The hero (and any figure) in the chat picture / on the camera's way (owner 12/21): hidden, never moved
// ---------------------------------------------------------------------------------------------------------------------------------
const DEG = Math.PI / 180;
/** a figure within this many avatar heights of the camera's way is hidden (scaled away in 0.25 s) while the camera passes */
export const PATH_HIDE = 1.5;
/** how long a figure takes to scale away / come back, seconds */
export const HIDE_S = 0.25;
/** the chat camera's way, k = 0 (where the camera is) .. 1 (the chat point): a straight blend plus the sideways bulge (the same maths moonWorld's updateCamera uses, with k already eased) */
export const pathAt = (a: V2, b: V2, detour: V2, k: number): V2 => ({ x: a.x + (b.x - a.x) * k + 4 * k * (1 - k) * detour.x, z: a.z + (b.z - a.z) * k + 4 * k * (1 - k) * detour.z });
/** the shortest distance from p to the camera's way (sampled), and the k where it is shortest */
export function pathDistance(a: V2, b: V2, detour: V2, p: V2, n = 40): { d: number; k: number } {
  let best = { d: Infinity, k: 0 };
  for (let i = 0; i <= n; i++) { const k = i / n, q = pathAt(a, b, detour, k), d = Math.hypot(q.x - p.x, q.z - p.z); if (d < best.d) best = { d, k }; }
  return best;
}
/**
 * Is a figure (a disc of radius r) in the picture of a camera at `cam` looking at `target`? Horizontal test (the figures are as tall as the picture's middle band):
 * in front of the lens, and within half the horizontal fov plus the margin and the disc's own angular size. `behind` = it is also farther than the target and within the target's
 * own angular width (the friend hides it).
 */
export function heroInFrame(cam: V2, target: V2, p: V2, f: Frame, r = 0.3): { inFrame: boolean; behind: boolean; angleDeg: number; dist: number } {
  const fx = target.x - cam.x, fz = target.z - cam.z, fl = Math.hypot(fx, fz) || 1;
  const px = p.x - cam.x, pz = p.z - cam.z, pl = Math.hypot(px, pz) || 1e-6;
  const cos = (fx * px + fz * pz) / (fl * pl);
  const ang = Math.acos(Math.min(1, Math.max(-1, cos)));
  const half = Math.atan(Math.tan((f.fovV * DEG) / 2) * f.aspect) + (f.marginDeg ?? 10) * DEG;
  const size = Math.asin(Math.min(1, r / pl));
  const inFrame = cos > 0 && ang - size < half;
  const behind = inFrame && pl > fl && ang < Math.asin(Math.min(1, 0.45 / fl)) + size * 0.5;
  return { inFrame, behind, angleDeg: ang / DEG, dist: pl };
}
export type HideFig = { id: string; x: number; z: number; r?: number };
/**
 * WHEN each figure has to go: the eased chat progress k (0..1, the same k as pathAt) at which it is scaled away, or null = it stays.
 *   on the camera's way: within PATH_HIDE (+ its radius) of the way: gone from just before the camera gets there
 *   in the chat picture: inside the end frustum (the chat framing): gone from the middle of the move on, so it never swims into the picture
 * Nobody is moved; leaving the chat plays it backwards (a figure is back when k falls below its value).
 */
export function hideSchedule(o: { from: V2; to: V2; detour: V2; target: V2; frame: Frame; figs: HideFig[]; clear?: number; frameFrom?: number }): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  const clear = o.clear ?? PATH_HIDE, frameFrom = o.frameFrom ?? 0.5;
  for (const fig of o.figs) {
    const r = fig.r ?? 0.3;
    let kHide: number | null = null;
    const n = 40;
    for (let i = 0; i <= n && kHide == null; i++) { const k = i / n, q = pathAt(o.from, o.to, o.detour, k); if (Math.hypot(q.x - fig.x, q.z - fig.z) < clear + r) kHide = Math.max(0, k - 1.5 / n); }
    const hf = heroInFrame(o.to, o.target, fig, o.frame, r);
    if (hf.inFrame) kHide = kHide == null ? frameFrom : Math.min(kHide, frameFrom);
    out[fig.id] = kHide;
  }
  return out;
}

/**
 * HOW CLOSE the chat camera comes to a target of height `h` (avatar heights): so the target fills `share` of the picture's height at the chat fov, like a friend does
 * (a friend 1.21 tall at CHAT.dist 2.6 hero heights fills about 0.45). A tiny target (Bati at 0.33) therefore gets a much closer camera, never under `minSafe`
 * (the camera must not touch the figure or its wings) and never farther than `maxDist`.
 */
export const CHAT_SHARE = 0.45;
export function chatDistFor(h: number, fovDeg: number, o: { share?: number; minSafe?: number; maxDist?: number; /** the picture's width / height: on a tall phone a wide figure is limited by the width */ aspect?: number; /** the figure's width over its height (Bati with its wings: 1.3) */ widthPerH?: number; /** the widest share of the picture's width it may take */ widthShare?: number } = {}): number {
  const share = o.share ?? CHAT_SHARE, minSafe = o.minSafe ?? 0.6, maxDist = o.maxDist ?? 8;
  let d = h / (2 * share * Math.tan((fovDeg * DEG) / 2));
  if (o.aspect) {
    const tanH = Math.tan((fovDeg * DEG) / 2) * o.aspect; // half of the horizontal view
    d = Math.max(d, (h * (o.widthPerH ?? 1.3)) / (2 * (o.widthShare ?? 0.62) * tanH));
  }
  return Math.min(maxDist, Math.max(minSafe, d));
}
