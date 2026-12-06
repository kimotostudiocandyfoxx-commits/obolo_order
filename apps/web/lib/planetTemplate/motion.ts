import { clamp, lerpPts, type AllowedArea } from './layout';
import { centreForFeet, feetOf, figScale, nameFontPx, ROW_MAX, rowArea, rowSizeAt, rowSpot, spotX } from './rows';

/**
 * How a planet's figures move — the template's per-planet layout (handoff 01 3-1 / 3-2). Every planet but Mercury: the
 * figures drift around their JSLOT places (`drift`). Mercury (handoff 02 §1): the ships sail the sea lanes of MSLOT
 * (`sail`, lib/planetTemplate/mercury.ts). Saturn (handoff 04 §1): the kororins hop on the record floor with depth
 * (`floor`, lib/planetTemplate/saturn.ts). The home keeps one Body per figure and only asks the motion to place, move
 * and drop it, so a planet changes its layout without forking the home.
 */
/** 04 Saturn: a kororin on the record floor — its place on the floor (gx, gz in −1…1), its height above it (px) */
export interface FloorState {
  gx: number;
  gz: number;
  h: number;
  /** speeds: up (px/s), along the floor (floor units/s) */
  vh: number;
  vgx: number;
  vgz: number;
  /** its own clock time of the next hop (0: not yet set) */
  hopT: number;
  /** the squash spring (offset, speed) */
  ws: number;
  wv: number;
  /** its radius at scale 1 (px) */
  R: number;
  /** client 2026-12-06 (before R52): how high its hops go on this screen (lib/planetTemplate/saturn.ts hopScale; none: 1) */
  hs?: number;
}
export interface Body {
  /** where it is now (px) */
  x: number;
  y: number;
  size: number;
  row: 0 | 1 | 2;
  /** its own clock (s) and running number (its own sway / speed) */
  t: number;
  i: number;
  drag: boolean;
  /** drift: the centre it drifts around (fractions) and how far (fractions) */
  cx: number;
  cy: number;
  sx: number;
  sy: number;
  /** sail: its lane (height, fraction) and speed (px/s; < 0 sails left) */
  lane: number;
  v: number;
  /** the tilt on the waves (deg) and whether the picture faces left */
  rot: number;
  flip: boolean;
  /** squash (1: none) — Saturn's kororins squash as they land */
  qx: number;
  qy: number;
  /** its own stacking (null: by row) — Saturn: the nearer in front */
  z: number | null;
  /** its shadow on the ground (px; null: none) */
  shadow: { x: number; y: number; w: number; o: number } | null;
  /** the finger's speed as it lets go (px/s; the home measures it) — Saturn throws along the floor */
  vx: number;
  vy: number;
  /** floor: Saturn's state */
  floor: FloorState | null;
}

export interface FigureMotion {
  kind: 'drift' | 'sail' | 'floor';
  /** how many float at once (the rest wait) */
  max: number;
  /** a slot's row and size (before any drag) */
  slotRow(slot: number): 0 | 1 | 2;
  slotSize(slot: number): number;
  /** a figure coming into `slot` (n: its running number) on a W×H screen */
  spawn(slot: number, n: number, W: number, H: number): Body;
  /** one frame: dt seconds; `pace` slows it (a work open: the others keep going, slower) */
  step(b: Body, dt: number, W: number, H: number, pace?: number): void;
  /** let go after a drag at b.x / b.y: where it now stays, its size and row (`allowed`: the planet's area) */
  drop(b: Body, W: number, H: number, allowed?: AllowedArea): void;
  /** after every figure's step, once per frame: what they do to each other (Saturn: push apart) and where they are drawn */
  settle?(bodies: Body[], dt: number, W: number, H: number): void;
  /** while dragged (b.x / b.y follow the finger): its size and stacking there (Saturn: by depth) */
  drag?(b: Body, W: number, H: number): void;
  /** a beat of the music on ▶ (Saturn's club: the kororins hop on it); none: the music does not move them */
  beat?(b: Body, beat: number): void;
  /**
   * client 2026-12-06: the names on their own top layer (never hidden by a nearer figure), not scaled with the figure —
   * where a figure's name stands (px: its centre across, its top) and its type size on this screen
   */
  nameAt?(b: Body, W: number, H: number): { x: number; y: number; font: number };
}

const body = (o: Partial<Body>): Body => ({
  x: 0,
  y: 0,
  size: 1,
  row: 1,
  t: 0,
  i: 0,
  drag: false,
  cx: 0,
  cy: 0,
  sx: 0,
  sy: 0,
  lane: 0,
  v: 0,
  rot: 0,
  flip: false,
  qx: 1,
  qy: 1,
  z: null,
  shadow: null,
  vx: 0,
  vy: 0,
  floor: null,
  ...o,
});

/**
 * the common template (Jupiter, Venus, Uranus, Pluto, Neptune). Client 2026-12-06: Mars's rules on every shape of
 * phone (lib/planetTemplate/rows.ts) — three rows sized to the screen, a gentle drift on each spot (small enough that a
 * nearer figure never comes over a farther one's face or name), back to its spot when the screen turns
 */
type RowBody = Body & { slot?: number; land?: boolean; moved?: boolean };
const placeRow = (b: RowBody, slot: number, W: number, H: number) => {
  const [x, feet, size, row] = rowSpot(slot, W, H);
  const k = size * figScale(W, H);
  b.cx = spotX(x, k, W);
  b.cy = centreForFeet(feet * H, k) / H;
  b.size = k;
  b.row = row;
  b.land = W > H;
};
export const driftMotion: FigureMotion = {
  kind: 'drift',
  max: ROW_MAX,
  slotRow: (slot) => rowSpot(slot)[3],
  slotSize: (slot) => rowSpot(slot)[2],
  spawn(slot, n, W, H) {
    const b: RowBody = body({ i: n });
    placeRow(b, slot, W, H);
    b.slot = slot;
    // they fly in from either side
    b.x = W * (n % 2 ? 1.1 : -0.1);
    b.y = b.cy * H;
    return b;
  },
  step(b, dt, W, H, pace = 1) {
    if (b.drag) return;
    const m = b as RowBody;
    // the screen turned (or was first measured after the spawn): back to its spot of this shape, unless moved by hand
    if (m.slot !== undefined && !m.moved && m.land !== W > H) placeRow(m, m.slot, W, H);
    else if (m.slot !== undefined && !m.moved) {
      const k = rowSpot(m.slot, W, H)[2] * figScale(W, H);
      if (Math.abs(k - b.size) > 0.001) placeRow(m, m.slot, W, H);
    }
    b.t += dt * pace;
    const tx = b.cx * W + Math.sin(b.t * 0.37 + b.i * 1.7) * ROW_DRIFT_PX;
    const ty = b.cy * H + Math.sin(b.t * 1.05 + b.i * 2.3) * ROW_BOB_PX;
    const k = Math.min(1, dt * 3);
    b.x += (tx - b.x) * k;
    b.y += (ty - b.y) * k;
  },
  nameAt: (b, W, H) => ({ x: b.x, y: feetOf(b.y, b.size) + 2, font: nameFontPx(b.row, W, H) }),
  drop(b, W, H, allowed = rowArea) {
    const m = b as RowBody;
    m.moved = true;
    const feet = feetOf(b.y, b.size) / H;
    const p = allowed(b.x / W, feet);
    const fx = clamp(p.x, 0.08, 0.92);
    const fy = clamp(p.y, 0.42, 0.9);
    const r = rowSizeAt(fy, W, H);
    const k = r.size * figScale(W, H);
    b.size = k;
    b.row = r.row;
    b.cx = fx;
    b.cy = centreForFeet(fy * H, k) / H;
    b.x = fx * W;
    b.y = b.cy * H;
  },
};
/** how far a figure drifts and bobs on its spot (px; rows.test.ts grows the boxes by this) */
export const ROW_DRIFT_PX = 6;
export const ROW_BOB_PX = 5;

export { body as makeBody, clamp, lerpPts };
