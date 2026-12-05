import { SHIP_SCENES } from "@obolo/shared";
import { SHIP_DIR } from "./ship";

/**
 * Client 2026-12-05 (way (b), decided): a person's Mercury island page (〔マイアイランド〕/〔〇〇のアイランド〕). The
 * background is the island painted once for their player ship (design/cast/island, scripts/planet-home/island-queue.py):
 * the island in the centre-back with an open middle — the big spinning record of the song being played rises there —
 * their mini boat floating on the water by the dock (it bobs and drifts a little), and the pier in front where their
 * songs stand as round records along the boards, swiped left/right. Nothing is painted per member, so the page costs
 * nothing.
 */

/** where things sit on an island picture, as fractions of its 9:16 box */
export interface IslandLayout {
  /** the big record: centre x, centre y, diameter (of the box width) */
  disc: readonly [number, number, number];
  /** the boat's moored spot ON the water by the dock: centre x, waterline y, width (of the box width) */
  dock: readonly [number, number, number];
  /** the pier's boards, measured on the picture (client 2026-12-05): the records stand along this line (x, y fractions) */
  pier: readonly (readonly [number, number])[];
}

export const ISLAND_DEFAULT: IslandLayout = {
  disc: [0.5, 0.36, 0.4],
  dock: [0.6, 0.71, 0.24],
  pier: [
    [0.05, 0.72],
    [0.3, 0.77],
    [0.6, 0.82],
    [0.95, 0.88],
  ],
};

/**
 * measured per painted island (client 2026-12-05: the records follow each pier; the boat floats on open water near the
 * dock — measured on sheets of the 21 pictures with a 0.05 grid): the pier's front run as a polyline, the water spot
 */
export const ISLAND_LAYOUTS: Readonly<Record<string, Partial<IslandLayout>>> = {
  "01": { pier: [[0.08, 0.71], [0.2, 0.8], [0.45, 0.85], [0.7, 0.88], [0.97, 0.92]], dock: [0.55, 0.72, 0.22] },
  "02": { pier: [[0.05, 0.62], [0.3, 0.67], [0.55, 0.73], [0.66, 0.8], [0.55, 0.88], [0.35, 0.97]], dock: [0.84, 0.71, 0.22] },
  "03": { pier: [[0.15, 0.65], [0.4, 0.7], [0.65, 0.75], [0.85, 0.8], [0.8, 0.86], [0.5, 0.92], [0.2, 0.99]], dock: [0.25, 0.8, 0.24] },
  "04": { pier: [[0.12, 0.66], [0.1, 0.72], [0.25, 0.8], [0.5, 0.87], [0.75, 0.93], [0.95, 0.98]], dock: [0.6, 0.75, 0.22] },
  "06": { pier: [[0.25, 0.6], [0.15, 0.67], [0.25, 0.75], [0.5, 0.82], [0.75, 0.9], [0.95, 0.95]], dock: [0.65, 0.73, 0.22] },
  "07": { pier: [[0.0, 0.7], [0.4, 0.76], [0.7, 0.8], [1.0, 0.84]], dock: [0.58, 0.69, 0.22] },
  "08": { pier: [[0.3, 0.6], [0.15, 0.68], [0.2, 0.77], [0.45, 0.85], [0.75, 0.92], [0.98, 0.98]], dock: [0.62, 0.73, 0.22] },
  "09": { pier: [[0.0, 0.7], [0.3, 0.73], [0.6, 0.77], [0.9, 0.82], [1.0, 0.84]], dock: [0.58, 0.67, 0.22] },
  "10": { pier: [[0.0, 0.68], [0.3, 0.73], [0.6, 0.79], [0.85, 0.85], [1.0, 0.9]], dock: [0.58, 0.68, 0.22] },
  "11": { pier: [[0.75, 0.64], [0.55, 0.73], [0.3, 0.79], [0.05, 0.86]], dock: [0.8, 0.81, 0.24] },
  "12": { pier: [[0.15, 0.6], [0.3, 0.7], [0.5, 0.8], [0.75, 0.92], [0.85, 0.98]], dock: [0.8, 0.71, 0.22] },
  "13": { pier: [[0.05, 0.7], [0.3, 0.75], [0.6, 0.8], [0.85, 0.85], [1.0, 0.88]], dock: [0.55, 0.7, 0.2] },
  "14": { pier: [[0.15, 0.68], [0.05, 0.73], [0.2, 0.8], [0.45, 0.86], [0.7, 0.92], [0.95, 0.98]], dock: [0.6, 0.77, 0.22] },
  "16": { pier: [[0.05, 0.95], [0.25, 0.88], [0.5, 0.82], [0.75, 0.77], [1.0, 0.73]], dock: [0.45, 0.71, 0.22] },
  "17": { pier: [[0.0, 0.66], [0.3, 0.71], [0.6, 0.76], [0.9, 0.81], [1.0, 0.83]], dock: [0.55, 0.63, 0.2] },
  "18": { pier: [[0.12, 0.7], [0.3, 0.76], [0.6, 0.79], [0.98, 0.81]], dock: [0.6, 0.72, 0.2] },
  "19": { pier: [[0.92, 0.72], [0.6, 0.8], [0.3, 0.86], [0.02, 0.92]], dock: [0.4, 0.71, 0.22] },
  "20": { pier: [[0.03, 0.75], [0.3, 0.79], [0.6, 0.8], [0.9, 0.77], [1.0, 0.74]], dock: [0.42, 0.7, 0.2] },
  "21": { pier: [[0.0, 0.67], [0.3, 0.72], [0.6, 0.79], [0.85, 0.84], [1.0, 0.88]], dock: [0.55, 0.65, 0.2] },
  "22": { pier: [[0.4, 0.65], [0.15, 0.7], [0.1, 0.74], [0.3, 0.78], [0.6, 0.83], [0.95, 0.88]], dock: [0.62, 0.74, 0.22] },
  "23": { pier: [[0.35, 0.68], [0.15, 0.74], [0.25, 0.79], [0.55, 0.84], [0.85, 0.88], [1.0, 0.9]], dock: [0.66, 0.76, 0.22] },
};

export const islandPicture = (ship: string) => `${SHIP_DIR}/island/island-${SHIP_SCENES[ship] ? ship : "11"}.webp`;
export const islandLayoutOf = (ship: string): IslandLayout => ({ ...ISLAND_DEFAULT, ...(ISLAND_LAYOUTS[ship] ?? {}) });

/** landscape: the part of the 9:16 island shown — from 26% down (below most of the sky) over 62% of its height */
export const ISLAND_LAND_TOP = 0.26;
export const ISLAND_LAND_SPAN = 0.62;

/**
 * Client 2026-12-05: when a song plays on the island the camera moves in on the risen record and back out when it stops.
 * The island layer is scaled by `scale` and moved by (x, y) (transform-origin top left, screen px): the record's centre
 * (cx, cy) lands on the target, and the picture still covers the area it is shown in (area w×h from the top left).
 */
export function islandZoom(o: { cx: number; cy: number; disc: number; target: { x: number; y: number; d: number }; box: { left: number; top: number; width: number; height: number }; w: number; h: number }): { scale: number; x: number; y: number } {
  const scale = Math.min(3, Math.max(1, o.target.d / Math.max(1, o.disc)));
  const fit = (want: number, start: number, len: number, area: number) => {
    const lo = area - scale * (start + len);
    const hi = -scale * start;
    return lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, want));
  };
  return {
    scale,
    x: fit(o.target.x - scale * o.cx, o.box.left, o.box.width, o.w),
    y: fit(o.target.y - scale * o.cy, o.box.top, o.box.height, o.h),
  };
}

/** the 9:16 box the island is drawn in: covering a portrait screen; in landscape the full height, centred */
export function islandBox(w: number, h: number): { left: number; top: number; width: number; height: number } {
  if (w > h) {
    // client 2026-12-05: landscape — the island large on the left (its sky top and the far end of the pier cropped),
    // the song and controls in a glass panel on the right; no blurred empty half
    const width = Math.min((h / ISLAND_LAND_SPAN) * (9 / 16), w * 0.62);
    const height = width * (16 / 9);
    return { left: 0, top: -ISLAND_LAND_TOP * height, width, height };
  }
  const width = Math.max(w, h * (9 / 16));
  const height = width * (16 / 9);
  return { left: (w - width) / 2, top: (h - height) / 2, width, height };
}

/** how far apart neighbouring records stand along the pier (box widths, measured along the boards) */
export const RECORD_STEP = 0.23;
/** a record's diameter where the boards are at y = 0.8 (of the box width) — neighbours never overlap */
export const RECORD_SIZE = 0.18;
/** the record in front when the page opens: the middle one, so the records spread both ways along the pier */
export const firstFocus = (n: number) => Math.max(0, Math.floor((n - 1) / 2));

/** the pier in box-width units (y scaled by 16/9, so lengths are true), with running lengths */
function track(pier: IslandLayout["pier"]) {
  const pts = pier.map(([x, y]) => [x, (y * 16) / 9] as const);
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, len, total: len[len.length - 1] };
}

/** the point `s` along the pier (box-width units), as box fractions */
export function pierPoint(pier: IslandLayout["pier"], s: number): { x: number; y: number } {
  const { pts, len } = track(pier);
  if (pts.length < 2) return { x: pier[0]?.[0] ?? 0.5, y: pier[0]?.[1] ?? 0.8 };
  let i = 1;
  while (i < len.length - 1 && len[i] < s) i++;
  const t = Math.min(1, Math.max(0, (s - len[i - 1]) / (len[i] - len[i - 1] || 1)));
  return { x: pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, y: ((pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t) * 9) / 16 };
}

/** the pier's length (box-width units) */
export const pierLength = (pier: IslandLayout["pier"]) => track(pier).total;

/** where on the pier the record in front stands: the point nearest the middle of the screen, on the nearer boards */
export function pierFront(pier: IslandLayout["pier"]): number {
  const total = pierLength(pier);
  let best = 0;
  let score = Infinity;
  for (let k = 0; k <= 80; k++) {
    const s = (total * k) / 80;
    const p = pierPoint(pier, s);
    const sc = Math.abs(p.x - 0.5) * 1.6 + Math.abs(p.y - 0.84);
    if (sc < score) {
      score = sc;
      best = s;
    }
  }
  return best;
}

/**
 * a record on the pier, `d` places from the one in front (d may be fractional while dragging): its foot stands on the
 * boards RECORD_STEP·d along the pier from the front spot; nearer boards (lower on the picture) give a bigger record;
 * records past the pier's ends or more than 3 places out fade away
 */
export function recordAt(d: number, pier: IslandLayout["pier"] = ISLAND_DEFAULT.pier): { x: number; y: number; scale: number; opacity: number } {
  const total = pierLength(pier);
  const s = pierFront(pier) + d * RECORD_STEP;
  const p = pierPoint(pier, Math.min(total, Math.max(0, s)));
  const scale = Math.min(1.15, Math.max(0.65, 1 + (p.y - 0.8) * 1.6));
  const out = s < 0 ? -s : s > total ? s - total : 0;
  const far = Math.abs(d);
  const opacity = Math.max(0, Math.min(1, 1 - out / 0.06, far <= 3 ? 1 : 1 - (far - 3) / 0.8));
  return { x: p.x, y: p.y, scale, opacity };
}

/** the record in front after a drag of `steps` records (fractional; negative = dragged left) from `focus`, within the songs */
export function focusAfterDrag(focus: number, steps: number, n: number): number {
  if (n <= 0) return 0;
  return Math.min(n - 1, Math.max(0, Math.round(focus - steps)));
}

/** a swipe that closes the page: mostly downward and long enough */
export const isSwipeDown = (dx: number, dy: number, h: number) => dy > Math.max(80, h * 0.12) && dy > Math.abs(dx) * 1.5;
