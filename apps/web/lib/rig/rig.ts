/**
 * The painted rig (client 2026-12-14, 「コードで自由に動かす」): a painted figure cut into parts (hood, sleeves, hands, robe…),
 * each part a small textured mesh skinned to a few bones — Live2D / Spine style, in our own code. The painting itself
 * moves, so the brush touch stays exactly as painted; ink strokes are drawn on top by lib/rig/ink.ts.
 *
 * One rig file (public/rig/<id>/rig.json) holds every view of a character (front, 3/4, side, back, poses). Coordinates
 * are the view picture's own pixels. Pure maths here (no DOM, no WebGL): the renderer (gl.ts) and the tests use it.
 */

export type Vec = [number, number];

export interface RigBone {
  id: string;
  parent?: string;
  /** the joint (rotation pivot) in view pixels */
  x: number;
  y: number;
  /** where the bone points to (the child joint / tip), for the auto weights */
  tx?: number;
  ty?: number;
}

export interface RigPart {
  id: string;
  /** the part's picture (cut out, transparent), relative to the rig file */
  src: string;
  /** where the picture sits in the view, pixels */
  x: number;
  y: number;
  w: number;
  h: number;
  /** drawing order (low first) */
  z: number;
  /** mesh cells across and down */
  grid?: [number, number];
  /** bones this part follows: one = rigid; several = smooth weights by distance to each bone */
  bones: string[];
  /** cloth: a soft sideways wave that grows towards `from` (0..1 of the part's height, the fixed end) */
  sway?: { amp: number; from?: 'top' | 'bottom'; speed?: number; phase?: number };
  /** breathing: scale about this y (view px) */
  breathe?: number;
  /** a face window part: blink / mouth drawn over it */
  face?: boolean;
}

export interface RigFace {
  /** eye centres, view px */
  eyes: [Vec, Vec];
  /** eye width, px */
  eyeW: number;
  mouth: Vec;
  mouthW: number;
  /** skin colour near the eyes (eyelid) 0..255 */
  skin: [number, number, number];
  /** the bone the face follows */
  bone: string;
  /**
   * Fitted face states (member look 4.3, client 2026-12-14): every eyelid / mouth state drawn once FROM the painted face's
   * own landmarks (design/style-ac/rig/m43/tools/facefit.py) into one atlas. `mouth` / `eyes` are the two boxes (view px)
   * every state covers; `cells[state]` = where that state's mouth (`m`) and eye (`e`) crops sit in the atlas (atlas px).
   * States: v_m v_i v_e v_a v_o v_u v_wide (visemes), blink_34 blink_67 blink_100, x_smile x_surprise x_sad.
   */
  states?: { src: string; mouth: [number, number, number, number]; eyes: [number, number, number, number]; cells: Record<string, { m?: Vec; e?: Vec }> };
}

export interface RigView {
  id: string;
  w: number;
  h: number;
  /** the feet line (view px): views are placed by it so turns don't jump */
  ground: number;
  /** the body's centre x */
  cx: number;
  bones: RigBone[];
  parts: RigPart[];
  face?: RigFace;
  /** hem points (view px) on a bone, for the ink strokes at the cloth tips */
  hem?: { bone: string; pts: Vec[] }[];
}

export interface RigDef {
  id: string;
  /** the figure's height in view px (hood top to soles) of the front view: the scale reference */
  height: number;
  views: Record<string, RigView>;
}

/** a bone's pose: rotation (radians, about its joint), offset (px) and scale */
export interface BonePose {
  rot?: number;
  dx?: number;
  dy?: number;
  sx?: number;
  sy?: number;
}
export type Pose = Record<string, BonePose>;

/** 2D affine [a, b, c, d, e, f]: x' = a x + c y + e, y' = b x + d y + f */
export type Mat = [number, number, number, number, number, number];
export const ID: Mat = [1, 0, 0, 1, 0, 0];

export function mul(m: Mat, n: Mat): Mat {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export function apply(m: Mat, x: number, y: number): Vec {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/** a bone's local matrix: about its joint, rotate and scale, then move */
function local(b: RigBone, p: BonePose | undefined): Mat {
  if (!p) return ID;
  const r = p.rot ?? 0;
  const sx = p.sx ?? 1;
  const sy = p.sy ?? 1;
  const c = Math.cos(r);
  const s = Math.sin(r);
  // T(joint + d) · R · S · T(-joint)
  const a = c * sx;
  const bb = s * sx;
  const cc = -s * sy;
  const d = c * sy;
  const ex = b.x + (p.dx ?? 0) - (a * b.x + cc * b.y);
  const fy = b.y + (p.dy ?? 0) - (bb * b.x + d * b.y);
  return [a, bb, cc, d, ex, fy];
}

/** every bone's world matrix (parents first; a bone whose parent is missing is a root) */
export function solve(bones: readonly RigBone[], pose: Pose): Map<string, Mat> {
  const byId = new Map(bones.map((b) => [b.id, b]));
  const out = new Map<string, Mat>();
  const visit = (b: RigBone): Mat => {
    const got = out.get(b.id);
    if (got) return got;
    const parent = b.parent ? byId.get(b.parent) : undefined;
    const m = mul(parent ? visit(parent) : ID, local(b, pose[b.id]));
    out.set(b.id, m);
    return m;
  };
  for (const b of bones) visit(b);
  return out;
}

/** distance from p to the segment a–b */
export function segDist(p: Vec, a: Vec, b: Vec): number {
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const l2 = vx * vx + vy * vy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * vx), p[1] - (a[1] + t * vy));
}

export interface Mesh {
  part: RigPart;
  cols: number;
  rows: number;
  /** rest positions, view px, (cols+1)*(rows+1) */
  rest: Float32Array;
  uv: Float32Array;
  idx: Uint16Array;
  /** per vertex: up to 2 bone indices into `bones` and their weights */
  bi: Uint8Array;
  bw: Float32Array;
  bones: string[];
}

/** the part's grid mesh and its weights (inverse-distance to the listed bones, squared, top two kept) */
export function buildMesh(part: RigPart, bones: readonly RigBone[]): Mesh {
  const [cols, rows] = part.grid ?? [4, 6];
  const n = (cols + 1) * (rows + 1);
  const rest = new Float32Array(n * 2);
  const uv = new Float32Array(n * 2);
  const bi = new Uint8Array(n * 2);
  const bw = new Float32Array(n * 2);
  const list = part.bones.map((id) => bones.find((b) => b.id === id)).filter((b): b is RigBone => !!b);
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++) {
      const i = r * (cols + 1) + c;
      const u = c / cols;
      const v = r / rows;
      const x = part.x + u * part.w;
      const y = part.y + v * part.h;
      rest[i * 2] = x;
      rest[i * 2 + 1] = y;
      uv[i * 2] = u;
      uv[i * 2 + 1] = v;
      if (list.length <= 1) {
        bi[i * 2] = 0;
        bw[i * 2] = 1;
        continue;
      }
      const ws = list.map((b, k) => {
        const d = segDist([x, y], [b.x, b.y], [b.tx ?? b.x, b.ty ?? b.y]);
        return { k, w: 1 / (1 + d * d * 0.004) ** 2 };
      });
      ws.sort((a, b) => b.w - a.w);
      const s = ws[0].w + ws[1].w;
      bi[i * 2] = ws[0].k;
      bi[i * 2 + 1] = ws[1].k;
      bw[i * 2] = ws[0].w / s;
      bw[i * 2 + 1] = ws[1].w / s;
    }
  const idx = new Uint16Array(cols * rows * 6);
  let k = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + cols + 1;
      const e = d + 1;
      idx.set([a, b, d, b, e, d], k);
      k += 6;
    }
  return { part, cols, rows, rest, uv, idx, bi, bw, bones: list.map((b) => b.id) };
}

export interface Extras {
  t: number;
  /** cloth sway strength 0.. (1 = the part's own amp) */
  sway?: number;
  /** breathing 0..1 phase amount */
  breath?: number;
  /** wind push, px sideways at the free end */
  wind?: number;
}

/** the deformed vertex positions of a mesh, view px, into `out` */
export function deform(m: Mesh, world: Map<string, Mat>, ex: Extras, out: Float32Array): Float32Array {
  const mats = m.bones.map((id) => world.get(id) ?? ID);
  const p = m.part;
  const n = m.rest.length / 2;
  const sw = p.sway;
  const amp = sw ? sw.amp * (ex.sway ?? 1) : 0;
  const sp = sw?.speed ?? 1;
  const ph = sw?.phase ?? 0;
  const br = p.breathe !== undefined ? 1 + 0.012 * (ex.breath ?? 0) : 1;
  for (let i = 0; i < n; i++) {
    let x = m.rest[i * 2];
    let y = m.rest[i * 2 + 1];
    if (br !== 1) {
      const cx = p.x + p.w / 2;
      x = cx + (x - cx) * (1 + (br - 1) * 0.6);
      y = p.breathe! + (y - p.breathe!) * br;
    }
    if (amp || ex.wind) {
      const v = m.uv[i * 2 + 1];
      const f = sw?.from === 'bottom' ? 1 - v : v; // 0 at the fixed end
      const g = f * f;
      x += g * (amp * Math.sin(ex.t * 1.7 * sp + ph + v * 2.2) + (ex.wind ?? 0));
      y += g * amp * 0.18 * Math.sin(ex.t * 2.3 * sp + ph + 1.3);
    }
    const a = mats[m.bi[i * 2]];
    let rx: number;
    let ry: number;
    const w1 = m.bw[i * 2 + 1];
    if (w1 > 0.001 && mats.length > 1) {
      const b = mats[m.bi[i * 2 + 1]];
      const w0 = m.bw[i * 2];
      const pa = apply(a, x, y);
      const pb = apply(b, x, y);
      rx = pa[0] * w0 + pb[0] * w1;
      ry = pa[1] * w0 + pb[1] * w1;
    } else [rx, ry] = apply(a, x, y);
    out[i * 2] = rx;
    out[i * 2 + 1] = ry;
  }
  return out;
}
