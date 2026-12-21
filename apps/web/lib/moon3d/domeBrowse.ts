import { snapFloor } from '@/lib/interior/ring';

/**
 * The seated view's collection browser (under the glass dome): FOLDERS stacked vertically, each folder a row of ROUND thumbnails
 * that slides sideways. Pure logic (layout / snapping / focus), no three.js; the data model and the folder / bundle operations are in collectionModel.ts (re-exported here): components/moon3d/DomeBrowser.ts draws it.
 *
 * Reused from Jupiter's interiors (lib/interior/ring.ts, components/interior/InteriorRoom.tsx):
 *   - a floor = a folder (vertical page snap, `snapFloor` is used as is: 70 px / flick thresholds, finger up = the next one)
 *   - the cover-flow WINDOW: only the ~7 works round the front are alive (WIN = 3), the front one ~15 % bigger, the far ones smaller and faded
 *   - the throw snap: nearest item after `vel * 0.22` (max 3 items), like snapRot (without the wrap: a folder is a line, not a loop)
 *   - tap a side work = bring it to the front; tap the front work = open it large
 * Units: angles in degrees as seen from the lying eye (45 deg up is straight ahead); sizes are angular sizes.
 */
export * from './collectionModel';

// ---- layout ----
export const BROWSE = {
  /** the front thumbnail's angular size and the gap between neighbours (true angle on the dome) */
  size: 17, gap: 2.4,
  /** the focused row's height above the gaze line (deg) and the row step */
  rowEl: 3, rowStep: 21,
  /** the window: items with |d| <= WIN are alive (7 meshes) */
  win: 3,
  /** at most this many rows alive (the focus +- 1, 2 while changing) */
  rowBufs: 4,
  /** the slot count per row */
  slots: 7,
  /** the row's gentle arc (deg per deg^2): the sides rise a little, like the glass rings seen from below */
  arc: 0.0007,
} as const;
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const szAt = (t: number) => 1 - 0.18 * Math.min(t, 1) - 0.06 * Math.min(Math.max(t - 1, 0), 2);
/** x = the angle to the RIGHT of the gaze line on the screen, y = the angle ABOVE it (true angles seen from the lying eye, so a row is a straight horizontal line on the screen, plus a tiny arc) */
export type Pose = { x: number; y: number; size: number; alpha: number };
/** the pose of the item at offset d (items, float) from the front in a row whose centre is at elevation `rowEl`; `s` = the row's scale */
export function itemPose(d: number, rowEl: number, s: number, out: Pose = { x: 0, y: 0, size: 0, alpha: 0 }): Pose {
  const a = Math.abs(d), sg = d < 0 ? -1 : 1;
  // size: the front is the largest (Jupiter's front frame is ~15 % bigger than the next), then a slow shrink
  const B = BROWSE.size * s, g = BROWSE.gap * s;
  const size = B * szAt(a);
  // true angular distance along the row: half sizes + gaps between neighbours, linear in between
  const step1 = B * (szAt(0) + szAt(1)) * 0.5 + g, step2 = B * (szAt(1) + szAt(2)) * 0.5 + g;
  const ang = a <= 1 ? a * step1 : step1 + (a - 1) * step2;
  // the true angle along a circle of constant elevation = dAz * cos(el)
  const y = rowEl;
  out.x = sg * ang;
  out.y = y + BROWSE.arc * ang * ang;
  out.size = size;
  out.alpha = sm(BROWSE.win + 0.6, BROWSE.win - 0.9, a) * (1 - 0.22 * Math.min(a, 1) - 0.1 * Math.min(Math.max(a - 1, 0), 2));
  return out;
}
/** a folder row at offset e (rows, float) from the focused one: its height above the gaze line, scale, alpha (neighbours smaller, partly faded) */
export function rowPose(e: number, rowEl: number = BROWSE.rowEl, step: number = BROWSE.rowStep): { el: number; s: number; alpha: number } {
  const a = Math.abs(e);
  return { el: rowEl - e * step, s: 1 - 0.30 * Math.min(a, 1) - 0.05 * Math.max(0, Math.min(a, 2) - 1), alpha: sm(1.7, 0.9, a) * (1 - 0.5 * Math.min(a, 1)) + (a < 0.001 ? 0 : 0) };
}
/** responsive scale: a narrow (phone portrait) view gets smaller thumbnails so three still fit across (hfov in degrees) */
export const viewScale = (hfovDeg: number) => Math.min(1, Math.max(0.5, hfovDeg / 66));
/** the focused row's elevation: a tall (phone portrait) view lowers it a little, so the row above keeps its whole label on the screen and the gap to the planet title shrinks (the vertical fov is the same, so a tall view has the room) */
export const rowElFor = (w: number, h: number): number => (w < h * 0.8 ? BROWSE.rowEl - 4.5 : BROWSE.rowEl);
/** the row spacing shrinks a little with the thumbnails so the label tabs still fit between rows */
export const rowStepFor = (scale: number) => BROWSE.rowStep * (0.7 + 0.3 * scale);

/** the cell of the shared atlas for a row buffer and an item: rows use (folder index mod rowBufs), items (index mod slots), so a sliding item keeps its cell */
export const cellOf = (folder: number, item: number) => (((folder % BROWSE.rowBufs) + BROWSE.rowBufs) % BROWSE.rowBufs) * BROWSE.slots + (((item % BROWSE.slots) + BROWSE.slots) % BROWSE.slots);
/** the item indexes alive for a (float) position in a folder of n: round(x) +- WIN, clipped to the folder */
export function windowOf(x: number, n: number): { from: number; to: number } {
  const c = Math.round(x);
  return { from: Math.max(0, c - BROWSE.win), to: Math.min(n - 1, c + BROWSE.win) };
}
/** the rows alive for a float focus f of n folders (|r - f| < 1.7: at most 4) */
export function rowsOf(f: number, n: number): { from: number; to: number } {
  return { from: Math.max(0, Math.ceil(f - 1.7)), to: Math.min(n - 1, Math.floor(f + 1.7)) };
}

// ---- snapping ----
/** where a folder row rests after a sideways drag: the nearest item after a short throw (vel in items/s), clipped (no loop) */
export function snapItem(x: number, vel: number, n: number): number {
  if (n <= 0) return 0;
  const want = Math.round(x + Math.max(-3, Math.min(3, vel * 0.22)));
  return Math.max(0, Math.min(n - 1, want));
}
/** the folder after a vertical drag (Jupiter's page snap; dy < 0 = finger up = the next folder, vel in px/ms) */
export const snapFolder = (cur: number, dyPx: number, velPx: number, n: number) => snapFloor(cur, dyPx, velPx, n);
/** a drag past the ends is resisted (rubber band), `over` in items */
export const rubber = (x: number, n: number) => (x < 0 ? x * 0.35 : x > n - 1 ? n - 1 + (x - (n - 1)) * 0.35 : x);
/** pixels per item / per folder at the screen (vertical fov in degrees, view height in px, the view scale) */
export const pxPerItem = (H: number, fovV: number, s: number) => Math.max(36, (H * (BROWSE.size * s + BROWSE.gap * s) * 0.9) / fovV);
export const pxPerFolder = (H: number, fovV: number, s: number) => Math.max(60, (H * rowStepFor(s)) / fovV);

/** exponential approach used for the slides (rate per second); reduced effects = a very fast approach, no flourish */
export const approach = (cur: number, target: number, rate: number, dt: number) => {
  const d = target - cur;
  if (Math.abs(d) < 0.0008) return target;
  return cur + d * (1 - Math.exp(-rate * dt));
};

// ---- the browse state (focus, positions); pure so it can be tested ----
export type BrowseState = { n: number; counts: number[]; f: number; tf: number; x: number[]; tx: number[] };
export const newState = (counts: number[], f0 = 0): BrowseState => ({ n: counts.length, counts, f: f0, tf: f0, x: counts.map(() => 0), tx: counts.map(() => 0) });
export const focusFolder = (s: BrowseState) => Math.max(0, Math.min(s.n - 1, Math.round(s.f)));
export const focusIndex = (s: BrowseState) => { const f = focusFolder(s); return Math.max(0, Math.min(s.counts[f] - 1, Math.round(s.x[f]))); };
export function stepFolder(s: BrowseState, dir: 1 | -1) { s.tf = Math.max(0, Math.min(s.n - 1, Math.round(s.tf) + dir)); }
export function stepItem(s: BrowseState, dir: 1 | -1) { const f = focusFolder(s); s.tx[f] = Math.max(0, Math.min(s.counts[f] - 1, Math.round(s.tx[f]) + dir)); }
/** bring the tapped work to the front: returns 'open' when it already is the front one */
export function tapItem(s: BrowseState, row: number, idx: number): 'open' | 'moved' | 'none' {
  if (row < 0 || row >= s.n || idx < 0 || idx >= s.counts[row]) return 'none';
  if (row !== focusFolder(s) || Math.round(s.tf) !== row) { s.tf = row; if (Math.abs(row - s.f) > 0.5) return 'moved'; }
  if (idx === Math.round(s.x[row]) && row === focusFolder(s)) return 'open';
  s.tx[row] = idx;
  return 'moved';
}
/** one frame of the easing (rate 0 = jump) */
export function tickState(s: BrowseState, dt: number, rate: number): boolean {
  let moving = false;
  const nf = rate > 0 ? approach(s.f, s.tf, rate, dt) : s.tf;
  if (nf !== s.f) { s.f = nf; moving = true; }
  for (let i = 0; i < s.n; i++) { const nx = rate > 0 ? approach(s.x[i], s.tx[i], rate * 1.15, dt) : s.tx[i]; if (nx !== s.x[i]) { s.x[i] = nx; moving = true; } }
  return moving;
}
