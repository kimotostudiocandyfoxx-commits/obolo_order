import { duoLayout, overlapFor, type DuoGeo } from '@/lib/moonchat/duo';
import { PATH_HIDE, heroInFrame, pathAt, type Circle, type Frame, type V2 } from './chatCam';

/**
 * THE PLAZA TWO-SHOT (owner 12/21): tapping a friend sends the hero running to stand BESIDE it (the hero on the friend's right, both turned a little toward the camera) and the camera comes in to
 * the very composition of the duo chat (lib/moonchat/duo.ts: friend in the left slot, hero in the right slot, boots on the floor line, the same painted height), so the 3D plaza flows into
 * the flat chat with no change of picture: the cut-over only swaps the 3D figures for the flat ones standing in the same place. Pure maths (tested), world units = avatar heights.
 *
 *   stageGeo     the duo chat's geometry for a stage size (a copy of the composer's neutral bottom: the world must not load the chat chunk; a test guards the copy)
 *   twoShotRig   the camera rig that puts two same-height figures on the duo slots: a LEVEL camera at eye height on the mid-line, distance D, separation `sep`, and the lens shift (px) that
 *                lands the boots on the floor line and the pair's middle on the slots' middle (no pitch: vertical lines stay vertical, like the flat art)
 *   pickTwoShot  where the pair stands and where the camera goes: the side of the friend nearest the hero that has clear ground for the hero, the camera and the view line
 *   twoShotHide  which other figures must scale away (on the camera's way, or standing in the picture in front of / beside the pair)
 */
export const SHOT = {
  /** the vertical fov of the two-shot camera (the old first-person chat used 46) */
  fovV: 46,
  /** both figures turn this far from facing each other toward the camera (the flat art is a three-quarter view) */
  turnDeg: 34,
  /** the least hero-friend separation (avatar heights): the bodies keep this much between their centres (scale.ts KEEP_OFF is about 0.57) */
  minSep: 0.62,
  /** the pair stands this much wider than the slot gap says: both bodies are turned toward each other, which pulls their painted masses inward (measured: 3D centres 2-4 % inside the flat ones) */
  sepK: 1.03,
  /** clearance kept from obstacles for the hero's stop / the camera */
  heroClear: 0.4,
  camClear: 0.45,
} as const;
const DEG = Math.PI / 180;

/** the composer's neutral bottom (arc layout, no keyboard, no segments) for a stage: a copy of Composer.tsx composerMetrics (tested against it) */
export function stageBottom(w: number, h: number): { bottom: number; arcH: number } {
  const compact = w < 760, small = h < 640;
  const mic = small ? 80 : compact ? 88 : 96;
  const center = compact ? 72 : small ? 88 : 108;
  const arcH = center + (compact ? 2 : 40);
  return { bottom: 14 + mic + 8 + arcH, arcH };
}
/** the duo chat's neutral geometry for a stage of w x h px (the feet reach a little into the tray: the default overlap) */
export function stageGeo(w: number, h: number): DuoGeo {
  const s = stageBottom(w, h);
  return duoLayout({ w, h, bottomUi: s.bottom, overlap: overlapFor(s.arcH) });
}

export type Art = { top: number; feet: number };
export type Rig = {
  /** the painted height of a figure on screen (px) */
  P: number;
  /** focal length in px for the full stage height */
  f: number;
  /** the camera's distance from the pair's middle line (avatar heights) */
  D: number;
  /** the hero-friend separation (avatar heights) */
  sep: number;
  /** the camera's height above the ground = the eye height */
  camY: number;
  /** the lens shift in px (content moves right / down by it): x centres the pair's middle on the slots' middle, y lands the boots on the floor line */
  shiftX: number; shiftY: number;
};
/**
 * The camera rig for two figures of painted height `bodyH` (boots to head top, avatar heights) whose eyes are `eyeH` above the ground. Level camera: a figure at distance D has the painted
 * height f * bodyH / D on screen, so D = f * bodyH / P; two figures `sep` apart on the line across the view stand f * sep / D = slot gap px apart, so sep = gap * bodyH / P; the boots land at
 * h/2 + f * eyeH / D and the lens shift moves them to the floor line.
 */
export function twoShotRig(o: { geo: DuoGeo; art: Art; bodyH: number; eyeH: number; fovV?: number; minSep?: number }): Rig {
  const g = o.geo, fov = o.fovV ?? SHOT.fovV;
  const P = Math.max(8, g.figH * (o.art.feet - o.art.top));
  const f = g.h / 2 / Math.tan((fov * DEG) / 2);
  const D = (f * o.bodyH) / P;
  const gap = g.slot.me - g.slot.friend;
  const sep = Math.max(o.minSep ?? SHOT.minSep, (gap * o.bodyH * SHOT.sepK) / P);
  const feet0 = g.h / 2 + (f * o.eyeH) / D;
  const midX = (g.slot.friend + g.slot.me) / 2;
  return { P, f, D, sep, camY: o.eyeH, shiftX: midX - g.w / 2, shiftY: g.floorY - feet0 };
}
/** where a point of height y at distance D from the camera (on the view axis side-offset by lateral world units `lat` to the right) lands on a stage (px), for checks */
export function projectLevel(rig: Rig, g: Pick<DuoGeo, 'w' | 'h'>, lat: number, y: number, depth = rig.D): { x: number; y: number } {
  return { x: g.w / 2 + rig.shiftX + (rig.f * lat) / depth, y: g.h / 2 + rig.shiftY + (rig.f * (rig.camY - y)) / depth };
}

export type ShotPick = {
  /** the hero's stop (the friend's right as seen from the camera) */
  hero: V2;
  /** the middle of the pair: the camera looks at it */
  mid: V2;
  cam: V2;
  /** unit vectors on the ground: friend -> hero (the screen's right), and the camera's view direction */
  right: V2; fwd: V2;
  /** the way each figure faces (yaw, 0 = +z): toward the other, turned toward the camera */
  yawFriend: number; yawHero: number;
  ok: boolean;
  score: number;
};
/** a yaw (0 = +z, atan2(x, z)) of a ground vector */
export const yawOf = (v: V2): number => Math.atan2(v.x, v.z);
const dist = (a: V2, b: V2) => Math.hypot(a.x - b.x, a.z - b.z);
const gapTo = (p: V2, c: Circle) => dist(p, c) - c.r;
/** the angle difference a - b wrapped to -PI..PI */
export const angDiff = (a: number, b: number): number => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

/** the facing of a figure at `from` that looks at `to` but is turned `turn` radians toward `cam` (the side that brings it nearer the camera) */
export function turnedFacing(from: V2, to: V2, cam: V2, turn: number): number {
  const base = yawOf({ x: to.x - from.x, z: to.z - from.z });
  const toCam = yawOf({ x: cam.x - from.x, z: cam.z - from.z });
  const a = base + turn, b = base - turn;
  return Math.abs(angDiff(a, toCam)) <= Math.abs(angDiff(b, toCam)) ? a : b;
}

/**
 * The pair's place. For each of 24 directions of "friend -> hero" (= the screen's right) the hero stops `sep` from the friend, the camera sits `D` behind the pair's middle looking along the
 * perpendicular. A direction is clear when the hero's spot is inside the plaza and `heroClear` off every obstacle, the camera is `camClear` off every obstacle and inside `camBound`, and the
 * view line camera -> middle is clear of the solid obstacles (`solids`: the sofa / dome / pad; other friends and Bati are not in it, they scale away instead). Best = the shortest run for the hero,
 * then a view toward the plaza's middle (the dome and the sofa in the background), then room.
 */
export function pickTwoShot(o: {
  friend: V2; hero: V2; sep: number; D: number;
  /** obstacles the hero must not stand in / the camera must not be in (the solids and the other friends) */
  circles: Circle[];
  /** obstacles the view line must not cross (solids only) */
  solids: Circle[];
  bound: { centre: V2; r: number };
  camBound: { centre: V2; r: number };
  /** the plaza's middle (the view prefers to look toward it) */
  centre?: V2;
  turnDeg?: number;
}): ShotPick {
  const { friend, hero, sep, D } = o;
  const centre = o.centre ?? o.bound.centre, turn = (o.turnDeg ?? SHOT.turnDeg) * DEG;
  let best: ShotPick | null = null, fb: ShotPick | null = null;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const right = { x: Math.sin(a), z: Math.cos(a) };
    const fwd = { x: right.z, z: -right.x };
    const hp = { x: friend.x + right.x * sep, z: friend.z + right.z * sep };
    const mid = { x: friend.x + right.x * sep * 0.5, z: friend.z + right.z * sep * 0.5 };
    const cam = { x: mid.x - fwd.x * D, z: mid.z - fwd.z * D };
    let hClear = Infinity, cClear = Infinity, line = Infinity;
    for (const c of o.circles) { hClear = Math.min(hClear, gapTo(hp, c)); cClear = Math.min(cClear, gapTo(cam, c)); }
    for (const c of o.solids) for (let k = 1; k <= 8; k++) { const t = k / 8; line = Math.min(line, gapTo({ x: cam.x + (mid.x - cam.x) * t, z: cam.z + (mid.z - cam.z) * t }, c)); }
    const inside = dist(hp, o.bound.centre) <= o.bound.r;
    const camIn = dist(cam, o.camBound.centre) <= o.camBound.r;
    const ok = inside && camIn && hClear >= SHOT.heroClear && cClear >= SHOT.camClear && line >= 0.1;
    const look = fwd.x * (centre.x - mid.x) + fwd.z * (centre.z - mid.z);
    const lookN = look / (Math.hypot(centre.x - mid.x, centre.z - mid.z) || 1);
    const run = dist(hp, hero);
    const score = -0.35 * run + 0.6 * lookN + 0.15 * Math.min(3, cClear);
    const pick: ShotPick = { hero: hp, mid, cam, right, fwd, yawFriend: turnedFacing(friend, hp, cam, turn), yawHero: turnedFacing(hp, friend, cam, turn), ok, score };
    if (ok && (!best || score > best.score)) best = pick;
    const fs = score - (inside ? 0 : 20) - (camIn ? 0 : 6) - 6 * Math.max(0, SHOT.heroClear - hClear) - 6 * Math.max(0, SHOT.camClear - cClear) - 6 * Math.max(0, 0.1 - line);
    if (!fb || fs > fb.score) fb = { ...pick, score: fs };
  }
  return best ?? fb!;
}

export type ShotFig = { id: string; x: number; z: number; r?: number };
/**
 * Which figures scale away (the eased chat progress k at which each goes, null = stays): those within PATH_HIDE of the camera's way (so it never passes through one), and those that would
 * stand in the picture in front of the pair or beside it (inside the view and not farther than the pair + `behind` heights). Figures far behind the pair stay: they are the backdrop.
 */
export function twoShotHide(o: { from: V2; to: V2; detour: V2; mid: V2; fwd: V2; D: number; frame: Frame; figs: ShotFig[]; behind?: number }): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  const behind = o.behind ?? 1.2;
  for (const fig of o.figs) {
    const r = fig.r ?? 0.3;
    let kHide: number | null = null;
    const n = 40;
    for (let i = 0; i <= n && kHide == null; i++) { const k = i / n, q = pathAt(o.from, o.to, o.detour, k); if (Math.hypot(q.x - fig.x, q.z - fig.z) < PATH_HIDE + r) kHide = Math.max(0, k - 1.5 / n); }
    const hf = heroInFrame(o.to, o.mid, fig, o.frame, r);
    const depth = (fig.x - o.to.x) * o.fwd.x + (fig.z - o.to.z) * o.fwd.z;
    if (hf.inFrame && depth < o.D + behind) kHide = kHide == null ? 0.5 : Math.min(kHide, 0.5);
    out[fig.id] = kHide;
  }
  return out;
}

/** the facing the hero turns to (a face value for the player state: atan2(dx, -dz) of the direction) from a yaw */
export const faceOfYaw = (yaw: number): number => Math.PI - yaw;
