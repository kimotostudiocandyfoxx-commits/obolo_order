// Human 3D, round 6 (PROFILE-HUMAN-3D.md "Round 6"): the TYPICAL hairstyles as soft, puffy shells that match the mochi head (short, pixie fringe, wavy side-swept, bob, long with front locks, ponytail).
// All on the real head surface (ep = headmap + contour warp), thick rounded volume (radial scale up to ~1.14 at the crown, 1.0 at the hairline so there is no gap), a smooth analytic hairline (no jagged sin ribs),
// vertex colour = root-dark -> tip-light gradient; strands / sheen / fuzz rim are in the shell shader (partMaterials.createShellMaterial). One MeshBuf = one draw with beard / cover.
import { MeshBuf, clamp, smooth, type V3 } from './geom';
import { ep, D2R, type Head } from './parts';

type RGB = [number, number, number];
export const HAIR3D_IDS = ['short', 'pixie', 'wavy', 'bob', 'long', 'ponytail'] as const;
export type Hair3dId = (typeof HAIR3D_IDS)[number];
/** radial factor of the crown per style (the ears sit on it) */
export const HAIR3D_Q: Record<Hair3dId, number> = { short: 1.13, pixie: 1.13, wavy: 1.14, bob: 1.14, long: 1.14, ponytail: 1.11 };
const wrapDeg = (a: number) => ((a + 540) % 360) - 180;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const shade = (base: RGB, k: number, add = 0): RGB => [clamp(base[0] * k + add, 0, 1), clamp(base[1] * k + add, 0, 1), clamp(base[2] * k + add, 0, 1)];
/** root-dark -> crown-light gradient (+ slightly lighter tips low on the curtain); t = 0 at the hairline / hem edge, 1 at the crown */
const gradient = (base: RGB) => (t: number, tipLight = 0): RGB => shade(base, 0.80 + 0.26 * smooth(0, 0.85, t) + 0.10 * tipLight, 0.012 * smooth(0, 1, t));

type CapOpt = { vol: number; hl: (thDeg: number) => number; nu?: number; nv?: number; ramp?: number; col: (t: number) => RGB; bump?: (th: number, ph: number) => number; edge?: number };
/** dome from the hairline (elevation hl(th) in degrees) to the crown; thickness grows smoothly from `edge` at the hairline to `vol` */
function dome(b: MeshBuf, h: Head, o: CapOpt) {
  const nu = o.nu ?? 72, nv = o.nv ?? 12, ramp = o.ramp ?? 0.35, edge = o.edge ?? 1.035;
  b.grid(nu, nv, (u, v) => {
    const th = u * Math.PI * 2, p0 = o.hl(wrapDeg(th / D2R)) * D2R, ph = p0 + (v ** 0.92) * (Math.PI / 2 - p0);
    const s = edge + (o.vol - edge) * smooth(0, ramp, v) + (o.bump ? o.bump(th, ph) : 0), p = ep(h, th, ph, s), c = o.col(v);
    return [p[0], p[1], p[2], c[0], c[1], c[2]];
  });
}
/** hair hanging behind / around the head down to yBottom: profile controls the width and a turn-in at the hem */
function curtain(b: MeshBuf, h: Head, o: { thA: number; yTop: number; yBottom: number; k0: number; widen: number; back: number; turn: number; col: (t: number, tip: number) => RGB; hem?: (thDeg: number) => number; lift?: number; nu?: number; nv?: number }) {
  const nu = o.nu ?? 28, nv = o.nv ?? 8;
  b.grid(nu, nv, (u, v) => {
    const thA = o.thA + 14 * smooth(0.3, 1, v), thd = 180 + (u - 0.5) * 2 * thA, th = thd * D2R, side0 = Math.abs(wrapDeg(thd)) / thA, hem = (o.hem ? o.hem(wrapDeg(thd)) : 0) + (o.lift ?? 0) * smooth(0.55, 1, side0), y = mix(o.yTop, o.yBottom + hem, v);
    const side = side0; // 0 at the back centre, 1 at the open edge: the edge pulls in to meet the face side
    // the top starts INSIDE the dome (1.05) and grows out over the first 20 % so there is no ridge where the curtain leaves the cap; then a bulge and a turn-in at the hem
    const k = mix(1.1, o.k0, smooth(0, 0.4, v)) + o.widen * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.55) - o.turn * smooth(0.6, 1, v), rx = h.r[0] * k, rz = h.r[2] * k + o.back * v;
    const c = o.col(v, 1);
    return [h.c[0] + rx * Math.sin(th), y, h.c[2] + rz * Math.cos(th) * (1 - 0.1 * side * v), c[0], c[1], c[2]];
  });
}
/** a strand lock hanging in front of the ear beside the cheek (long hair): one flat tapered ribbon */
function lock(b: MeshBuf, h: Head, sg: number, o: { th0: number; th1: number; yTop: number; yBottom: number; col: (t: number, tip: number) => RGB; reach: number }) {
  b.grid(4, 8, (u, v) => {
    const thd = mix(o.th0, o.th1, u), th = sg * thd * D2R, y = mix(o.yTop, o.yBottom, v);
    const k = 1.1 + 0.05 * Math.sin(v * Math.PI) - 0.02 * v, rx = h.r[0] * k * (1 + 0.1 * v), rz = h.r[2] * k * (1 - 0.35 * v) + 0.0;
    const taper = 1 - 0.55 * smooth(0.35, 1, v) * Math.abs(u - 0.5) * 2, c = o.col(v * 0.7, 1);
    const x = h.c[0] + rx * Math.sin(th) * taper + sg * o.reach * v * v, z = h.c[2] + rz * Math.cos(th) + 0.012 * v;
    return [x, y, z, c[0], c[1], c[2]];
  });
}
/** tapered, curved tube (ponytail): centre path P(v), radius R(v) */
function tube(b: MeshBuf, path: (v: number) => V3, rad: (v: number) => number, col: (v: number) => RGB, nu = 14, nv = 14) {
  b.grid(nu, nv, (u, v) => {
    const c = path(v), c2 = path(Math.min(1, v + 0.02)), c1 = path(Math.max(0, v - 0.02)); let tx = c2[0] - c1[0], ty = c2[1] - c1[1], tz = c2[2] - c1[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    // frame: side axis X, normal = T x X
    let nx = ty * 0 - tz * 0, ny = tz * 1 - tx * 0, nz = tx * 0 - ty * 1; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const a = u * Math.PI * 2, r = rad(v), cx = Math.cos(a) * r, cn = Math.sin(a) * r, k = col(v);
    return [c[0] + cx + nx * cn, c[1] + ny * cn, c[2] + nz * cn, k[0], k[1], k[2]];
  });
}

export function buildHair3d(b: MeshBuf, h: Head, id: Hair3dId, base: RGB, tie: RGB) {
  const g = gradient(base), hy = h.c[1];
  // smooth analytic hairline (degrees of elevation) per azimuth: front forehead, temples, over the ear, nape
  const line = (front: number, temple: number, nape: number, side = 0) => (thd: number) => {
    const a = Math.abs(thd) / 180;
    let e = mix(front, temple, smooth(0.10, 0.36, a)); e = mix(e, nape, smooth(0.42, 0.85, a));
    return e - side * 16 * smooth(-0.15, 0.5, Math.sin(thd * D2R)); // side part: the hair is longer on the + side
  };
  const front = (thd: number) => 1 - smooth(0.12, 0.45, Math.abs(thd) / 180);
  switch (id) {
    case 'short':
      dome(b, h, { vol: 1.13, edge: 1.035, hl: (thd) => line(34, 14, -46)(thd) + 1.8 * Math.cos(thd * D2R * 4) * front(thd), col: (t) => g(t), ramp: 0.4, nu: 64, nv: 8 });
      break;
    case 'pixie': // short with a soft side-swept fringe over the forehead (lower on the left, lifted at the right)
      dome(b, h, { vol: 1.13, edge: 1.03, hl: (thd) => line(26, 12, -44)(thd) - 15 * front(thd) * smooth(-0.9, 0.3, Math.sin(thd * D2R + 0.35)) * (1 - 0.4 * Math.abs(Math.sin(thd * D2R * 3))) + 3.2 * Math.cos(thd * D2R * 5) * front(thd), col: (t) => g(t), ramp: 0.3, nu: 72, nv: 8 });
      break;
    case 'wavy': // medium, side part, gentle waves, ends at the jaw
      dome(b, h, { vol: 1.14, edge: 1.035, hl: line(30, 10, -42, 0.8), col: (t) => g(t), ramp: 0.4, nu: 64, nv: 8, bump: (th, ph) => 0.006 * Math.sin(th * 6 + ph * 5) });
      curtain(b, h, { thA: 120, yTop: hy + h.r[1] * 0.5, yBottom: 0.69, k0: 1.16, widen: 0.1, back: 0.008, turn: 0.25, col: (t, tip) => g(0.55 + 0.3 * t, tip), hem: (thd) => 0.014 * Math.sin(thd * D2R * 7) });
      lock(b, h, 1, { th0: 62, th1: 84, yTop: hy - h.r[1] * 0.05, yBottom: 0.70, col: (t, tip) => g(0.5 + 0.4 * t, tip), reach: 0.004 });
      break;
    case 'bob':
      dome(b, h, { vol: 1.14, edge: 1.035, hl: line(30, 10, -42), col: (t) => g(t), ramp: 0.4, nu: 64, nv: 8 });
      curtain(b, h, { thA: 121, yTop: hy + h.r[1] * 0.5, yBottom: 0.715, k0: 1.16, widen: 0.1, back: 0.006, turn: 0.34, lift: 0.02, col: (t, tip) => g(0.55 + 0.3 * t, tip), hem: (thd) => 0.004 * Math.sin(thd * D2R * 6) });
      for (const sg of [1, -1]) lock(b, h, sg, { th0: 62, th1: 84, yTop: hy - h.r[1] * 0.05, yBottom: 0.722, col: (t, tip) => g(0.5 + 0.4 * t, tip), reach: 0.004 });
      break;
    case 'long':
      dome(b, h, { vol: 1.14, edge: 1.035, hl: line(30, 10, -42, 0.35), col: (t) => g(t), ramp: 0.4, nu: 64, nv: 8 });
      curtain(b, h, { thA: 119, yTop: hy + h.r[1] * 0.5, yBottom: 0.575, k0: 1.16, widen: 0.17, back: 0.035, turn: 0.14, lift: 0.03, col: (t, tip) => g(0.55 + 0.35 * t, tip), hem: (thd) => 0.012 * Math.sin(thd * D2R * 6) });
      lock(b, h, 1, { th0: 64, th1: 86, yTop: hy - h.r[1] * 0.1, yBottom: 0.585, col: (t, tip) => g(0.5 + 0.4 * t, tip), reach: 0.012 });
      lock(b, h, -1, { th0: 64, th1: 86, yTop: hy - h.r[1] * 0.1, yBottom: 0.585, col: (t, tip) => g(0.5 + 0.4 * t, tip), reach: 0.012 });
      break;
    case 'ponytail': {
      dome(b, h, { vol: 1.11, edge: 1.035, hl: line(38, 6, -34), col: (t) => g(t), ramp: 0.4, nu: 64, nv: 8 });
      const A = ep(h, Math.PI, 40 * D2R, 1.08);
      const path = (v: number): V3 => [A[0] + 0.01 * Math.sin(v * 5), A[1] + 0.02 * Math.sin(v * Math.PI * 0.6) - 0.24 * v * v - 0.02 * v, A[2] - 0.03 - 0.085 * Math.sin(v * Math.PI * 0.62) - 0.02 * v];
      tube(b, path, (v) => 0.03 + 0.05 * Math.sin(Math.min(1, v * 1.5) * Math.PI * 0.55) * (1 - 0.7 * smooth(0.45, 1, v)), (v) => g(0.45 + 0.45 * v, v), 16, 14);
      tube(b, (v) => path(0.03 + 0.06 * v), () => 0.043, () => tie, 16, 2);
      break;
    }
  }
}
