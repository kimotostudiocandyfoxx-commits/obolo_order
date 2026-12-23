import { alphaBox, measureFigure, type FigureMetrics, type Rgba } from './figureMetrics';
import type { HeadColours, HeadFit } from './types';

/**
 * Where the member's 3D head must sit on the canonical Moon body (apps/web/lib/trip3d/moonWalk.ts, public/lab/moon/friend_body_stand.glb) so that
 * the 3D figure agrees with the member's OWN 2D figure: the head's sunglasses are put where the 2D figure has its sunglasses (size: distance between
 * the lenses; height: the lens centre above the feet). Pure arithmetic over two measurements; no GL.
 *
 * The constants are the Moon body's own numbers (acceptance run, design/spec/moon-core/HEAD3D-3B.md):
 *   FIGURE_H  canonical figure height (feet to top of head) 0.7867 figure units = the 2D picture's box height
 *   HEAD_H    the nominal head height on the body (0.62 * headScale 0.5)
 *   SEAT_Y    where the chin sits: WALK.neck 0.47 + MOON_CHIN 0.12 * HEAD_H
 *   CAL_S     measured ratio rendered lens distance / predicted (Tripo's 3D lens spacing is 2.5 % narrower than the front picture's)
 *   DY_BIAS   measured residual of the height rule on 3 test heads (the 3D glasses were 1.3-1.7 % of the figure height too high)
 */
export const FIGURE_H = 0.7867;
export const HEAD_H = 0.31;
export const SEAT_Y = 0.47 + 0.12 * HEAD_H;
export const CAL_S = 0.975;
export const DY_BIAS = 0;
export const YAW_SIGN = 1;
/**
 * Long hair (braids, ponytails) makes the head picture tall, so the lenses are a smaller share of it (lensDistFrac below LONG_REF); the Tripo mesh of such a head
 * renders its lenses about 8 % closer than the picture predicts (measured on e07 / e10 long, run 51267977579): the scale is raised by HAIR_K per unit below LONG_REF.
 */
export const LONG_REF = 0.28;
export const HAIR_K = 1.2;
export const FIT_S_MIN = 0.85;
export const FIT_S_MAX = 2.0;
export const FIT_DY_MAX = 0.08;
export const FIT_DX_MAX = 0.04;
export const FIT_YAW_MAX = 0.08;
export const FIT_ROLL_MAX = 0.25;

export interface FitInputs {
  /** the head-only front view the 3D head was made from */
  head: FigureMetrics;
  /** the member's finished 2D figure */
  figure: FigureMetrics;
  /** chin height in head units (DerivedTiers.chin) */
  chin: number;
  /** where the 2D figure's head (its upper 40 %) is centred sideways, as a fraction of the figure height from the figure's box centre; used for the small turn */
  headCentreX?: number | null;
  /** comparison runs only: ignore the 2D head's tilt (and yaw) */
  noPose?: boolean;
}
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** null when either picture has no findable sunglasses (the head is then shown with the default fit: no scale, no offset) */
/** the chin from the face (chibi proportions: about 0.75 lens distances below the lens line): used when the mesh's lowest front-centre point is hair (braids) rather than chin */
export const chinFromFace = (h: FigureMetrics): number | null => (h.glassesYUp == null || h.lensDistFrac == null ? null : h.glassesYUp - 0.75 * h.lensDistFrac);
/** what the fit wanted before the clamps (the quality check compares it with what it got) */
export interface FitRaw { s: number; dy: number; dx: number; roll: number; chinMesh: number; chinFace: number | null; lensHead: number; lensFig: number }
export function solveHeadFit(i: FitInputs): { fit: HeadFit; raw: FitRaw } | null {
  const h = i.head, f = i.figure;
  const est = chinFromFace(h);
  const chin = est != null && Math.abs(est - i.chin) > 0.08 ? est : i.chin; // long hair in front of the chin: trust the face, not the mesh
  const chinOver = chin !== i.chin;
  if (h.lensDistFrac == null || h.glassesYUp == null || f.lensDistFrac == null || f.glassesYUp == null) return null;
  const s = ((f.lensDistFrac * FIGURE_H) / (h.lensDistFrac * HEAD_H * CAL_S)) * (1 + HAIR_K * Math.max(0, LONG_REF - h.lensDistFrac));
  const target = f.glassesYUp * FIGURE_H;
  const sc = clamp(s, FIT_S_MIN, FIT_S_MAX);
  // head tilt: the 2D figure's lens line is tilted (up to ~8 degrees), the head's own front view is level. The image y axis points down, so a positive 2D angle is clockwise = a negative roll
  const ang = (m: FigureMetrics) => (m.glasses ? Math.atan2(m.glasses.right.cy - m.glasses.left.cy, m.glasses.right.cx - m.glasses.left.cx) : 0);
  const rollRaw = i.noPose ? 0 : -(ang(f) - ang(h));
  const roll = clamp(rollRaw, -FIT_ROLL_MAX, FIT_ROLL_MAX);
  // the head turns about its chin (the kit seats the chin): the glasses relative to the chin rotate with it
  const gx0 = (h.glassesXFromCentre ?? 0) * HEAD_H * sc * CAL_S, gy0 = (h.glassesYUp - chin) * HEAD_H * sc;
  const gxr = gx0 * Math.cos(roll) - gy0 * Math.sin(roll), gyr = gx0 * Math.sin(roll) + gy0 * Math.cos(roll);
  const predicted = SEAT_Y + gyr;
  // sideways: the body's centre line is the clasp gem (x = 0 on the 3D body): the head goes where the 2D head is relative to the 2D clasp, so a figure drawn leaning or turned keeps its own offset
  const gx = (f.glassesXFromGem ?? f.glassesXFromCentre ?? 0) * FIGURE_H;
  const dxRaw = gx - gxr, dyRaw = target - predicted + DY_BIAS;
  const dx = clamp(dxRaw, -FIT_DX_MAX, FIT_DX_MAX);
  // the 2D face is turned a little when its glasses sit off the middle of its own head: turn the 3D head the same way (small, clamped)
  const off = i.headCentreX == null ? 0 : (f.glassesXFromCentre ?? 0) - i.headCentreX;
  const yaw = i.noPose ? 0 : clamp(YAW_SIGN * off * 2, -FIT_YAW_MAX, FIT_YAW_MAX);
  const fit: HeadFit = { s: +sc.toFixed(4), dy: +clamp(dyRaw, -FIT_DY_MAX, FIT_DY_MAX).toFixed(4), dx: +dx.toFixed(4), yaw: +yaw.toFixed(4), roll: +roll.toFixed(4), ...(chinOver ? { chin: +chin.toFixed(4) } : {}) };
  return { fit, raw: { s, dy: dyRaw, dx: dxRaw, roll: rollRaw, chinMesh: i.chin, chinFace: est, lensHead: h.lensDistFrac, lensFig: f.lensDistFrac } };
}
export function computeHeadFit(i: FitInputs): HeadFit | null {
  return solveHeadFit(i)?.fit ?? null;
}

const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
function median(a: number[]) {
  const s = [...a].sort((x, y) => x - y);
  return s[s.length >> 1] ?? 0;
}
/** skin = the median colour of the cheeks just below the lenses, hair = the median colour of the top of the head (both from the front view) */
export function sampleColours(img: Rgba, m: FigureMetrics): HeadColours | null {
  const g = m.glasses, box = alphaBox(img);
  if (!g || !box) return null;
  const px = (x: number, y: number) => {
    const i = (Math.round(y) * img.width + Math.round(x)) * 4;
    return img.data[i + 3] > 200 ? [img.data[i], img.data[i + 1], img.data[i + 2]] : null;
  };
  const take = (x0: number, x1: number, y0: number, y1: number) => {
    const rs: number[] = [], gs: number[] = [], bs: number[] = [];
    for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) { const p = px(x, y); if (p) { rs.push(p[0]); gs.push(p[1]); bs.push(p[2]); } }
    return rs.length < 8 ? null : hex(median(rs), median(gs), median(bs));
  };
  const d = g.dist;
  const skin = take(g.cx - d * 0.9, g.cx + d * 0.9, g.cy + d * 0.45, g.cy + d * 0.75) ?? take(g.cx - d * 0.2, g.cx + d * 0.2, g.cy + d * 0.45, g.cy + d * 0.7);
  const hair = take(g.cx - d * 0.5, g.cx + d * 0.5, box.y0 + (box.y1 - box.y0) * 0.1, box.y0 + (box.y1 - box.y0) * 0.22);
  return skin && hair ? { skin, hair } : null;
}

/** the whole analysis of one finished head: fit and colours (null parts when the sunglasses cannot be found) */
/** the lens positions of the head-only front picture in the unit frame (the picture's box = the unit box: x from the box centre, y up from the box bottom, both over the box height) */
export function glassesHintOf(head: FigureMetrics): { l: [number, number]; r: [number, number]; rad: number } | null {
  const g = head.glasses; if (!g) return null;
  const b = head.box, h = head.h, cx = (b.x0 + b.x1) / 2;
  return { l: [(g.left.cx - cx) / h, (b.y1 - g.left.cy) / h], r: [(g.right.cx - cx) / h, (b.y1 - g.right.cy) / h], rad: g.lensW / 2 / h };
}
export function analyseHead(front: Rgba, figure: Rgba, chin: number, o: { noPose?: boolean; faceChin?: boolean } = {}): { fit: HeadFit | null; colours: HeadColours | null; raw: FitRaw | null; hint?: { l: [number, number]; r: [number, number]; rad: number } | null } {
  const head = measureFigure(front), fig = measureFigure(figure);
  if (!head || !fig) return { fit: null, colours: null, raw: null };
  const est = o.faceChin ? chinFromFace(head) : null;
  const r = solveHeadFit({ head, figure: fig, chin: est ?? chin, headCentreX: fig ? headCentreX(figure, fig) : null, ...(o.noPose ? { noPose: true } : {}) });
  return { fit: r?.fit ?? null, raw: r?.raw ?? null, colours: sampleColours(front, head), hint: glassesHintOf(head) };
}

/** the centre of the figure's upper 40 % (head, hair, ears) relative to the whole figure's box centre, as a fraction of the figure height */
export function headCentreX(img: Rgba, m: FigureMetrics): number | null {
  const { data, width: W } = img, b = m.box, y1 = b.y0 + Math.round(m.h * 0.4);
  let x0 = W, x1 = -1;
  for (let y = b.y0; y < y1; y++) for (let x = b.x0; x <= b.x1; x++) if (data[(y * W + x) * 4 + 3] > 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
  return x1 < 0 ? null : ((x0 + x1) / 2 - (b.x0 + b.x1) / 2) / m.h;
}
