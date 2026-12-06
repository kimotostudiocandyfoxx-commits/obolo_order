/**
 * Client 2026-12-06 (水星のホーム, decided): a person's home mini is LAYERED, never painted per person — the angled mini of
 * their player ship with an empty booth (GPT-2.5 Sunburst, one per design, 10 colours on klein with the design's own
 * outline), their existing chibi standing big behind the booth, and the boat's in-front parts over the chibi's lower body.
 * The rule (scripts/planet-home/merc-layer/compose.py, the trial the client approved):
 *  - each design has a rig, traced once at 1024 px: the top edge of everything in front of the DJ (speaker tops, the
 *    booth's back-top edge — the DJ shows only above it, so the cut follows the booth's angle), the booth's x range, how
 *    far the body may reach at the cut row (never ending in mid-air beside the occluders), and pieces above the edge that
 *    stay in front (lanterns, fire bowls, spikes);
 *  - each chibi is measured from its alpha: the head top on its body axis (raised fists and props don't count), the cut
 *    about 56 % down (moved up to 42 % when the body spreads wide there, and higher still for a wide body that would
 *    otherwise shrink: crab legs, tentacles);
 *  - the head+chest is a fixed share of the boat's width (the same look on every boat), shrunk only when needed, and the
 *    anchor slides along the booth to the best spot where the head is fully clear of every in-front piece.
 * The same code bakes the residents' minis (scripts) and each member's (api look.mini): no model, no cost.
 */

export type Pt = readonly [number, number];

export interface LayerRig {
  /** the occluders' top edge, x ascending, flat beyond its ends (1024 px frame) */
  edge: readonly Pt[];
  /** the booth's x range: the anchor slides inside its middle half */
  booth: readonly [number, number];
  /** how far the body may reach at the cut row */
  span: readonly [number, number];
  /** pieces above the edge that stay in front of the DJ */
  front: readonly (readonly Pt[])[];
  /** the boat's width in the frame (its alpha's x extent; the same for every colour of a design) */
  bw: number;
  /** head+chest height as a share of the boat's width (default LAYER_F) */
  f?: number;
}

/** the frame every rig and boat picture is drawn in (px) */
export const LAYER_FRAME = 1024;
/** the head+chest height against the boat's width */
export const LAYER_F = 0.32;
/** the figure's height above the cut, at most this share of the boat's width (tall heads, raised props) */
export const LAYER_TALL = 0.48;

/** the 12 designs' rigs (design/cast/merc-layer/rig.json, traced on the angled empty-booth boats) */
export const LAYER_RIGS: Readonly<Record<string, LayerRig>> = {
  g01: { edge: [[280, 386], [360, 386], [361, 451], [600, 468], [612, 447], [710, 447]], booth: [361, 600], span: [285, 705], front: [], bw: 905 },
  g02: { edge: [[311, 420], [372, 420], [378, 452], [650, 481], [651, 478], [755, 478]], booth: [378, 650], span: [315, 750], front: [[[699, 430], [709, 430], [722, 480], [686, 480]]], bw: 835 },
  g03: { edge: [[280, 360], [388, 360], [389, 412], [620, 432], [621, 415], [715, 415]], booth: [389, 620], span: [285, 710], front: [], bw: 832 },
  g04: { edge: [[292, 300], [378, 300], [379, 337], [585, 360], [586, 347], [660, 347]], booth: [379, 585], span: [296, 656], front: [[[672, 332], [684, 332], [692, 370], [712, 395], [712, 420], [640, 420], [648, 395], [664, 370]]], bw: 969 },
  g05: { edge: [[315, 362], [420, 362], [421, 474], [645, 497]], booth: [421, 645], span: [318, 645], front: [], bw: 875 },
  g06: { edge: [[336, 322], [426, 322], [427, 421], [670, 464], [681, 405], [770, 405]], booth: [427, 670], span: [340, 766], front: [], bw: 828 },
  g07: { edge: [[305, 413], [390, 413], [394, 420], [640, 463], [641, 475], [705, 475]], booth: [394, 640], span: [308, 702], front: [], bw: 865 },
  g08: { edge: [[301, 430], [377, 430], [380, 446], [662, 489], [775, 489]], booth: [380, 662], span: [305, 770], front: [[[338, 335], [398, 335], [402, 388], [408, 392], [408, 432], [324, 432], [324, 392], [334, 388]], [[702, 405], [765, 405], [768, 448], [778, 455], [778, 495], [686, 495], [686, 455], [698, 448]]], bw: 872 },
  g09: { edge: [[370, 405], [440, 405], [442, 462], [658, 490], [660, 457], [735, 457]], booth: [442, 658], span: [374, 732], front: [], bw: 837 },
  g10: { edge: [[386, 384], [665, 410]], booth: [386, 665], span: [386, 665], front: [], bw: 901 },
  g11: { edge: [[335, 395], [425, 395], [428, 452], [645, 480], [646, 472], [735, 472]], booth: [428, 645], span: [338, 732], front: [], bw: 751 },
  g12: { edge: [[322, 532], [608, 574]], booth: [322, 608], span: [322, 608], front: [], bw: 773 },
};

/**
 * one-off boats for a character (client 2026-12-06: e.g. イカチョロ gets his own funny boat, made apart): the character
 * key → its own boat picture(s) and rig, overriding the design/colour pick of its player ship. `boat` is the full 1024
 * frame with the booth empty (served from the web app's public folder), `glow` its light colour. Add an entry here (and
 * the pictures) and the bake picks it up.
 */
export interface SpecialBoat {
  boat: string;
  rig: LayerRig;
  glow: string;
}
export const SPECIAL_BOATS: Readonly<Record<string, SpecialBoat>> = {
  // client 2026-12-06: イカチョロ (the muscular gag character) on his one-off protein-shaker boat
  // (design/cast/ikachoro/mini-shaker, traced like the 12 designs)
  ika: {
    boat: '/planets/mercury-ship/lay/special-ika.webp',
    glow: '#ffb347',
    rig: { edge: [[372, 338], [382, 334], [452, 312], [652, 372], [662, 392]], booth: [452, 652], span: [376, 656], front: [], bw: 974 },
  },
};

/** per-character tuning of the head+chest size (all-head characters look huge at the common size) */
export const LAYER_CHAR_SCALE: Readonly<Record<string, number>> = {};

/** the public path of a design×colour's angled empty-booth boat (full frame, alpha) */
export const layerBoatPath = (ship: string) => `/planets/mercury-ship/lay/boat-${ship}.webp`;
/** its home-size copy, shown until a member's mini is baked */
export const layerEmptyPath = (ship: string) => `/planets/mercury-ship/lay/empty-${ship}.webp`;

/** the design of a ship id (g03-sky → g03) */
export const designOfShip = (ship: string): string => ship.split('-')[0];

/** the rig and boat picture for a person: their character's special boat, else their ship's design */
export function layerOf(ship: string, key?: string | null): { rig: LayerRig; boat: string; special: boolean } | null {
  const sp = key ? SPECIAL_BOATS[key] : undefined;
  if (sp) return { rig: sp.rig, boat: sp.boat, special: true };
  const rig = LAYER_RIGS[designOfShip(ship)];
  return rig ? { rig, boat: layerBoatPath(ship), special: false } : null;
}

/** the occluders' top edge at x (flat beyond its ends) */
export function lineY(edge: readonly Pt[], x: number): number {
  if (x <= edge[0][0]) return edge[0][1];
  for (let i = 0; i + 1 < edge.length; i++) {
    const [x0, y0] = edge[i];
    const [x1, y1] = edge[i + 1];
    if (x0 <= x && x <= x1) return x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return edge[edge.length - 1][1];
}

/** point in polygon (even-odd) */
export function inPoly(poly: readonly Pt[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** whether the DJ may show at a frame point: above the occluders' edge and outside every in-front piece */
export function showsAt(rig: LayerRig, x: number, y: number): boolean {
  if (y >= lineY(rig.edge, x)) return false;
  return !rig.front.some((p) => inPoly(p, x, y));
}

/** an alpha picture (one byte per pixel, row-major) */
export interface Alpha {
  w: number;
  h: number;
  a: Uint8Array;
}

/** a chibi measured from its alpha (px of that picture) */
export interface ChibiMetrics {
  w: number;
  h: number;
  headTop: number;
  /** the cut row: what shows above the booth */
  cut: number;
  bbox: readonly [number, number, number, number];
  /** the body's centre at the cut row */
  bcx: number;
  /** the body's x extent at the cut row */
  cutL: number;
  cutR: number;
}

const ON = 40;

function rowsExtent(al: Alpha, y0: number, y1: number): [number, number] | null {
  let l = Infinity;
  let r = -Infinity;
  for (let y = Math.max(0, y0); y < Math.min(al.h, y1); y++) {
    const o = y * al.w;
    for (let x = 0; x < al.w; x++) {
      if (al.a[o + x] > ON) {
        if (x < l) l = x;
        if (x > r) r = x;
      }
    }
  }
  return l <= r ? [l, r] : null;
}

/** the chibi's metrics at a given cut row */
export function metricsAt(al: Alpha, base: Omit<ChibiMetrics, 'cut' | 'bcx' | 'cutL' | 'cutR'>, cut: number): ChibiMetrics {
  const e = rowsExtent(al, cut - 12, cut + 4);
  const [l, r] = e ?? [base.bbox[0], base.bbox[2]];
  return { ...base, cut, bcx: (l + r) / 2, cutL: l, cutR: r };
}

/**
 * measure a chibi (port of chars.py): the head top on the body axis (the median x of the lower 45 %, a central band of
 * 12 % of the width — raised fists and held props sit off it) and the cut about 56 % down from it, moved up (to 42 % at
 * most) when the body spreads wide there
 */
export function analyseChibi(al: Alpha): ChibiMetrics | null {
  const { w, h, a } = al;
  let top = -1;
  let bot = -1;
  let bx0 = Infinity;
  let bx1 = -Infinity;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (a[y * w + x] > ON) {
        if (top < 0) top = y;
        bot = y;
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
      }
    }
  }
  if (top < 0) return null;
  const H = bot - top + 1;
  const xs: number[] = [];
  for (let y = top + Math.floor(H * 0.55); y <= bot; y++) for (let x = 0; x < w; x++) if (a[y * w + x] > ON) xs.push(x);
  xs.sort((p, q) => p - q);
  const cx = xs.length ? xs[Math.floor(xs.length / 2)] : Math.round((bx0 + bx1) / 2);
  const band = Math.max(6, Math.floor((bx1 - bx0) * 0.12));
  let headTop = top;
  find: for (let y = top; y <= bot; y++) {
    for (let x = Math.max(0, cx - band); x <= Math.min(w - 1, cx + band); x++) {
      if (a[y * w + x] > ON) {
        headTop = y;
        break find;
      }
    }
  }
  const widthAt = (y: number) => {
    const e = rowsExtent(al, y - 12, y + 4);
    return e ? e[1] - e[0] + 1 : 0;
  };
  const cands: [number, number][] = [];
  for (let f = 0.56; f > 0.41; f -= 0.02) cands.push([f, widthAt(Math.floor(headTop + f * (bot - headTop)))]);
  const wmin = Math.min(...cands.map((c) => c[1]));
  const fBest = (cands.find((c) => c[1] <= 1.15 * wmin) ?? cands[0])[0];
  const cut = Math.floor(headTop + fBest * (bot - headTop));
  return metricsAt(al, { w, h, headTop, bbox: [bx0, top, bx1, bot] }, cut);
}

/** a chibi placed on a boat: its scale and its top-left in the frame */
export interface Placement {
  s: number;
  ox: number;
  oy: number;
  /** the share of the head band left visible */
  face: number;
}

/** share of the head band (top 45 % of the head+chest height) left visible by the in-front parts */
export function faceVisible(rig: LayerRig, al: Alpha, m: ChibiMetrics, s: number, ox: number, oy: number): number {
  const y0 = m.headTop;
  const y1 = Math.floor(m.headTop + 0.45 * (m.cut - m.headTop));
  // sample the chibi's own pixels (every 2nd at big sizes)
  const step = al.w > 400 ? 2 : 1;
  let n = 0;
  let seen = 0;
  for (let y = y0; y < y1; y += step) {
    for (let x = 0; x < al.w; x += step) {
      if (al.a[y * al.w + x] <= 60) continue;
      n++;
      if (showsAt(rig, ox + x * s, oy + y * s)) seen++;
    }
  }
  return n ? seen / n : 1;
}

/**
 * place a chibi on a boat by rule (port of compose.py place): head+chest height = f × the boat's width; the body at the
 * cut row inside the occluders' span; the figure inside the frame and not a giant; the anchor slides along the booth's
 * middle half to the best spot where the head is clear of every in-front piece (nearer the centre is better)
 */
export function placeOn(rig: LayerRig, al: Alpha, m: ChibiMetrics, tune = 1): Placement {
  const [xl, xr] = rig.booth;
  const bw = xr - xl;
  const visH = Math.max(1, m.cut - m.headTop);
  const s0 = ((rig.f ?? LAYER_F) * tune * rig.bw) / visH;
  const [sa, sb] = rig.span;
  const centre = (xl + xr) / 2;
  const [bx0, by0, bx1] = m.bbox;
  let best: { score: number; p: Placement } | null = null;
  for (let ax = xl + 0.25 * bw; ax <= xr - 0.25 * bw + 1; ax += 5) {
    const ay = lineY(rig.edge, ax);
    let s = s0;
    s = Math.min(s, (0.98 * (ax - sa)) / Math.max(1, m.bcx - m.cutL), (0.98 * (sb - ax)) / Math.max(1, m.cutR - m.bcx));
    s = Math.min(s, (ay - 10) / Math.max(1, m.cut - by0));
    s = Math.min(s, (LAYER_TALL * rig.bw) / Math.max(1, m.cut - by0));
    s = Math.min(s, (ax - 6) / Math.max(1, m.bcx - bx0), (LAYER_FRAME - 6 - ax) / Math.max(1, bx1 - m.bcx));
    const ox = ax - m.bcx * s;
    const oy = ay - m.cut * s;
    const face = faceVisible(rig, al, m, s, ox, oy);
    const score = face >= 0.985 ? s * (1 - (0.25 * Math.abs(ax - centre)) / (0.5 * bw)) : -2 + face;
    if (!best || score > best.score) best = { score, p: { s, ox, oy, face } };
  }
  return best!.p;
}

/**
 * place with the cut chosen too: the measured cut first; a body so wide at it that the head would shrink below 85 % of
 * the common size (crab legs, tentacles on a narrow booth) moves the cut up (to 30 % at most), keeping the size that is
 * nearest the common one — the visible part stays head and chest, never a floating head
 */
export function placeChibi(rig: LayerRig, al: Alpha, m0: ChibiMetrics, tune = 1): { m: ChibiMetrics; p: Placement } {
  const headSize = (m: ChibiMetrics, p: Placement) => p.s * (m0.cut - m0.headTop);
  const target = (rig.f ?? LAYER_F) * tune * rig.bw;
  let m = m0;
  let p = placeOn(rig, al, m, tune);
  if (headSize(m, p) >= 0.85 * target) return { m, p };
  const bot = m0.bbox[3];
  for (let f = (m0.cut - m0.headTop) / (bot - m0.headTop) - 0.04; f >= 0.3; f -= 0.04) {
    const mm = metricsAt(al, m0, Math.floor(m0.headTop + f * (bot - m0.headTop)));
    // the common size is kept for the measured head+chest, so a higher cut does not blow the head up
    const pp = placeOn(rig, al, mm, (tune * (mm.cut - mm.headTop)) / Math.max(1, m0.cut - m0.headTop));
    if (pp.face >= 0.985 && headSize(mm, pp) > headSize(m, p) + 0.5) {
      m = mm;
      p = pp;
    }
    if (headSize(m, p) >= 0.85 * target) break;
  }
  return { m, p };
}

/** an alpha picture downscaled by an integer step (box max), for measuring big chibis quickly */
export function shrinkAlpha(al: Alpha, maxH: number): { al: Alpha; k: number } {
  const k = Math.max(1, Math.ceil(al.h / maxH));
  if (k === 1) return { al, k };
  const w = Math.ceil(al.w / k);
  const h = Math.ceil(al.h / k);
  const a = new Uint8Array(w * h);
  for (let y = 0; y < al.h; y++) {
    const oy = Math.floor(y / k) * w;
    const src = y * al.w;
    for (let x = 0; x < al.w; x++) {
      const v = al.a[src + x];
      const i = oy + Math.floor(x / k);
      if (v > a[i]) a[i] = v;
    }
  }
  return { al: { w, h, a }, k };
}
