import { clamp, HOME_MAX, lerpPts, swayAt, type AllowedArea } from './layout';
import { setsOn } from './setMode';
import { BOTTOM_SAFE_PX, liftForBati, TOP_BAR_PX, uiScale } from './viewport';

/**
 * Client 2026-12-06 (惑星の UI を火星の水準に): the drifting homes (Jupiter, Venus, Uranus, Pluto, Neptune) get Mars's
 * rules — three rows with a strong depth step (far 0.8 · middle 1.04 · near 1.38), the figures sized to the screen
 * (a big screen is not an empty one: an iPad shows them about 1.7× a phone's), every name readable on its own top layer,
 * and a nearer figure never covers a farther one's face or name. One table upright, one turned sideways; the numbers
 * are checked on every phone shape (rows.test.ts).
 *
 * [x, feet, size, row]: the figure's centre across and where its feet are (fractions of the screen), its size (× the
 * 104 px figure × figScale), its row (0 far, 1 middle, 2 near)
 */
export type RowSpot = readonly [x: number, feet: number, size: number, row: 0 | 1 | 2];

// client 2026-12-08 (ホームの設計): the seat stands low on the left and the vehicle and your place high on the sides — the
// near row keeps one big figure (right of the seat), the far row stays under the two far things (homeObjects.ts)
export const ROW_SPOTS: readonly RowSpot[] = [
  [0.18, 0.5, 0.8, 0],
  [0.5, 0.49, 0.8, 0],
  [0.82, 0.5, 0.8, 0],
  [0.15, 0.68, 1.04, 1],
  [0.5, 0.67, 1.04, 1],
  [0.85, 0.68, 1.04, 1],
  [0.62, 0.9, 1.38, 2],
];
/** sideways: three far ones, two middle ones out to the sides, two near ones between them — all in the middle (the things
 * stand in the strips down the sides) */
export const ROW_SPOTS_LAND: readonly RowSpot[] = [
  [0.36, 0.47, 0.72, 0],
  [0.5, 0.45, 0.72, 0],
  [0.64, 0.47, 0.72, 0],
  [0.275, 0.765, 0.9, 1],
  [0.725, 0.765, 0.9, 1],
  [0.414, 0.85, 1.1, 2],
  [0.586, 0.85, 1.1, 2],
];

/**
 * client 2026-12-08 (ホームの設計, the homes repainted as stage sets — homeSet.ts): the painted seat takes the bottom left
 * and the vehicle and your place the two back corners, so the seven keep to the open middle and the right — the far row
 * between the two back things, the middle row and the near ones right of the seat (the same seven places as above)
 */
export const ROW_SPOTS_SET: readonly RowSpot[] = [
  [0.37, 0.505, 0.7, 0],
  [0.57, 0.49, 0.7, 0],
  [0.79, 0.52, 0.7, 0],
  [0.6, 0.69, 0.95, 1],
  [0.85, 0.715, 0.95, 1],
  [0.69, 0.925, 1.25, 2],
  [0.42, 0.985, 1.05, 2],
];
export const ROW_SPOTS_LAND_SET: readonly RowSpot[] = [
  [0.44, 0.46, 0.7, 0],
  [0.58, 0.44, 0.7, 0],
  [0.72, 0.47, 0.7, 0],
  [0.52, 0.72, 0.88, 1],
  [0.8, 0.76, 0.88, 1],
  [0.43, 0.9, 1.05, 2],
  [0.66, 0.9, 1.05, 2],
];

/** the figure's box (px at size 1; PlanetTemplate .fig): 104 wide, the picture its top 104, scaled about (x, y + 8) */
export const FIG_PX = 104;
/** a figure's scale on this screen: by the short side and the shape (an iPad ≈ 1.7, a small Android ≈ 0.8) */
export const figScale = (W: number, H: number): number =>
  // a computer screen may go a little bigger (2.6), so a 1080p / 1440p home is not an empty one
  W > H ? clamp(H / 430, 0.62, H >= 700 ? 2.6 : 2) : clamp(Math.min(W / 390, H / 800), 0.8, 1.75);

export const spotsFor = (W: number, H: number) => (setsOn() ? (W > H ? ROW_SPOTS_LAND_SET : ROW_SPOTS_SET) : W > H ? ROW_SPOTS_LAND : ROW_SPOTS);
/** how far a figure drifts sideways on its spot (px; motion.ts ROW_DRIFT_PX) */
const DRIFT_X = 6;
/**
 * client 2026-12-06 (audit H6): a spot's centre across (fraction), moved in from the side so the whole picture — a
 * Neptune bubble fills all of it — and its drift stay on the screen (a narrow phone: the side spots come in a little)
 */
export const spotX = (x: number, k: number, W: number): number => {
  const half = (FIG_PX / 2) * k + DRIFT_X + 3;
  return half * 2 >= W ? 0.5 : clamp(x * W, half, W - half) / W;
};
export const rowSpot = (slot: number, W = 390, H = 844): RowSpot => {
  const all = spotsFor(W, H);
  const s = all[((slot % all.length) + all.length) % all.length];
  const { lift, squeeze } = layoutFit(all, W, H);
  return lift || squeeze !== 1 ? [squeezeX(s[0], squeeze), s[1] - lift / H, s[2], s[3]] : s;
};

/**
 * client 2026-12-07: the whole layout kept clear of the {bati} button's corner (bottom right). First it moves up — all
 * rows together, so the gaps between them (the no-cover rules) stay as they are — but never so far that a far face goes
 * under the top bar; when that is not enough (a phone turned sideways), the layout is drawn in from the right (every
 * right part's x drawn in toward the middle, the left part as it is) so the right column passes left of the button.
 */
/** the left part stays where it is; the right part is drawn in toward it (q: 1 = as is) */
const SQUEEZE_FROM = 0.4;
const squeezeX = (x: number, q: number) => (x <= SQUEEZE_FROM ? x : SQUEEZE_FROM + (x - SQUEEZE_FROM) * q);
const fitCache = new Map<string, { lift: number; squeeze: number }>();
function layoutFit(all: readonly RowSpot[], W: number, H: number): { lift: number; squeeze: number } {
  const key = `${W}x${H}${setsOn() ? 's' : ''}`;
  const hit = fitCache.get(key);
  if (hit) return hit;
  const boxOf = ([x0, feet, size, r]: RowSpot, lift: number, squeeze: number) => {
    const k = size * figScale(W, H);
    const cx = spotX(squeezeX(x0, squeeze), k, W) * W;
    const f = feet * H - lift;
    const n = nameBox(cx, f + 2, nameFontPx(r, W, H));
    const half = (FIG_PX / 2) * k;
    return { cx, half, l: Math.min(cx - half, n.l) - DRIFT_X, r: Math.max(cx + half, n.r) + DRIFT_X, bottom: n.b + DRIFT_X, faceTop: f - FIG_PX * k + FIG_PX * k * FILL.t };
  };
  let need = 0;
  let room = Infinity;
  for (const s of all) {
    const b = boxOf(s, 0, 1);
    need = Math.max(need, liftForBati(b.l, b.r, b.bottom, W, H));
    room = Math.min(room, b.faceTop - DRIFT_X - 1 - TOP_BAR_PX * uiScale(W, H));
  }
  const lift = Math.max(0, Math.min(need, Math.floor(room)));
  let squeeze = 1;
  // still reaching the corner: draw the right part in until every spot is clear (at most to 60%)
  for (let i = 0; i < 80 && squeeze > 0.6; i++) {
    if (all.every((s) => { const b = boxOf(s, lift, squeeze); return liftForBati(b.l, b.r, b.bottom, W, H) === 0; })) break;
    squeeze -= 0.005;
  }
  const fit = { lift, squeeze };
  if (fitCache.size > 64) fitCache.clear();
  fitCache.set(key, fit);
  return fit;
}

/** the centre y (px) of a figure of scale k whose feet are at `feet` (px) */
export const centreForFeet = (feet: number, k: number) => feet - 8 - 44 * k;
export const feetOf = (y: number, k: number) => y + 8 + 44 * k;

/** the name under a figure: its type size (px) by row, a little larger on a big screen */
export const NAME_PX: readonly [number, number, number] = [11.5, 12.5, 14];
export const nameFontPx = (row: 0 | 1 | 2, W: number, H: number) => Math.round(NAME_PX[row] * uiScale(W, H) * 10) / 10;
/** the name's box for the no-cover test: as wide as a long name (MIKIE⭐︎DRILL), a plate around it */
const nameBox = (x: number, top: number, f: number) => {
  const w = 11 * f * 0.64 + 16;
  return { l: x - w / 2, r: x + w / 2, t: top, b: top + f * 1.25 + 6 };
};

/** where the drawn figure is in its 104 px picture (fractions): the sprites leave clear air around them */
const FILL = { l: 0.14, r: 0.86, t: 0.06 };

/**
 * a figure at a slot (px): its picture (`l r t b`), its face (the top 45%, the middle 56% across) and its name under its
 * feet — for the test that no nearer figure covers a farther one's face or name, and nothing is cut by the edges
 */
export function rowBox(slot: number, W: number, H: number) {
  const [x0, feet, size, row] = rowSpot(slot, W, H);
  const k = size * figScale(W, H);
  const x = spotX(x0, k, W);
  // (rowSpot already lifts a row clear of the {bati} button)
  const cx = x * W;
  const fb = feet * H;
  const top = fb - FIG_PX * k;
  const l = cx - (FIG_PX / 2) * k + FIG_PX * k * FILL.l;
  const r = cx - (FIG_PX / 2) * k + FIG_PX * k * FILL.r;
  const t = top + FIG_PX * k * FILL.t;
  const h = fb - t;
  const fw = r - l;
  return {
    l,
    r,
    t,
    b: fb,
    row,
    k,
    /** the whole 104 px picture (a Neptune bubble fills it) */
    pic: { l: cx - (FIG_PX / 2) * k, r: cx + (FIG_PX / 2) * k },
    face: { l: l + fw * 0.22, r: r - fw * 0.22, t, b: t + h * 0.45 },
    name: nameBox(cx, fb + 2, nameFontPx(row, W, H)),
  };
}

/** what must stay clear on this screen: under the top bar, above the home indicator (px) */
export const clearArea = (W: number, H: number) => ({ top: TOP_BAR_PX * uiScale(W, H), bottom: H - BOTTOM_SAFE_PX });

/** a dropped figure (after a drag): its size by how low it is, between the rows of this screen */
export function rowSizeAt(yFeet: number, W: number, H: number): { size: number; row: 0 | 1 | 2 } {
  const all = spotsFor(W, H);
  const far = all.filter((s) => s[3] === 0);
  const mid = all.filter((s) => s[3] === 1);
  const near = all.filter((s) => s[3] === 2);
  const avg = (a: readonly RowSpot[], i: 1 | 2) => a.reduce((m, s) => m + s[i], 0) / a.length;
  const P = [
    [avg(far, 1), avg(far, 2)],
    [avg(mid, 1), avg(mid, 2)],
    [avg(near, 1), avg(near, 2)],
  ] as const;
  const size = lerpPts(yFeet, P);
  const row: 0 | 1 | 2 = yFeet < (P[0][0] + P[1][0]) / 2 ? 0 : yFeet < (P[1][0] + P[2][0]) / 2 ? 1 : 2;
  return { size, row };
}

/** where a figure may be dropped (fractions of the screen, its feet): under the top bar, over the bottom */
export const rowArea: AllowedArea = (x, y) => ({ x: clamp(x, 0.08, 0.92), y: clamp(y, 0.42, 0.9) });

export const ROW_MAX = Math.min(HOME_MAX, ROW_SPOTS.length);
export { swayAt };
