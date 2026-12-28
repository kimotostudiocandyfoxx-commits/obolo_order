// Human 3D, round 7 (PROFILE-HUMAN-3D.md "Round 7"): hair as SCULPTED CLUMP VOLUMES that grow out of the real head / body surface.
// What changed against round 6 (shells that looked like flat panels and, for long hair, FLOATED beside the shoulders):
//  * the lower hair ("mass") follows a measured body envelope (head ellipse -> neck -> shoulders / hood back, `bodyW` / `bodyB`) instead of flaring out by a free `widen` factor: it can never be wider than the shoulders;
//  * front locks are tapered half tubes laid ON the chest (they start inside the scalp volume and end in a pointed tip resting on the robe), not flat ribbons hanging in the air;
//  * clump relief: the outer radius is modulated by a clump profile (round ridge, sharp valley) across the mass and radially across the dome; the hem is cut into clump tips;
//  * every vertex carries aux = (clump u, flow t, clump id) for the shell shader (valley darkening, strand streaks along the flow, tip lightening, per-clump sheen);
//  * a style = a parameter set of one generator (dome + fringe + mass + locks + tail / bun), so men's and women's styles share quality; 20 ids (the 2D catalog ids first).
// One MeshBuf = one draw with beard / cover. Budget per hair <= 3000 triangles.
import { MeshBuf, clamp, smooth, type V3 } from './geom';
import { ep, D2R, type Head } from './parts';

type RGB = [number, number, number];
/** hair ids that exist in the 2D catalog (catalog.json) and are built here in 3D */
export const HAIR3D_CAT_IDS = ['short', 'pixie', 'wavy', 'bob', 'long', 'ponytail', 'twintails', 'buzz', 'undercut', 'fade'] as const;
/** 3D-only catalog ids (round 7; the 2D maker has no sprite for them yet) */
export const HAIR3D_NEW_IDS = ['sidepart', 'slick', 'quiff', 'curly', 'messy', 'spiky', 'manbun', 'shaggy', 'longbangs', 'bobbangs', 'halfup'] as const;
export const HAIR3D_IDS = [...HAIR3D_CAT_IDS, ...HAIR3D_NEW_IDS] as const;
export type Hair3dId = (typeof HAIR3D_IDS)[number];
/** radial factor of the crown per style (the ears sit on it) */
export const HAIR3D_Q: Record<Hair3dId, number> = {
  short: 1.13, pixie: 1.13, wavy: 1.14, bob: 1.14, long: 1.14, ponytail: 1.11, twintails: 1.1, buzz: 1.06, undercut: 1.12, fade: 1.09,
  sidepart: 1.13, slick: 1.11, quiff: 1.14, curly: 1.15, messy: 1.16, spiky: 1.1, manbun: 1.08, shaggy: 1.16, longbangs: 1.14, bobbangs: 1.14, halfup: 1.12,
};
/** sex tag + group of every style (the catalog JSON mirrors this): m = men's, f = women's, u = unisex; typical = the ordinary set first, rare later */
export const HAIR3D_META: Record<Hair3dId, { sex: 'm' | 'f' | 'u'; group: 'typical' | 'rare'; ja: string; en: string }> = {
  short: { sex: 'u', group: 'typical', ja: 'ショート', en: 'Short' }, pixie: { sex: 'f', group: 'typical', ja: 'ピクシー', en: 'Pixie' }, wavy: { sex: 'u', group: 'typical', ja: 'ゆるウェーブ', en: 'Wavy medium' },
  bob: { sex: 'f', group: 'typical', ja: 'ボブ', en: 'Bob' }, long: { sex: 'f', group: 'typical', ja: 'ロング', en: 'Long' }, ponytail: { sex: 'u', group: 'typical', ja: 'ポニーテール', en: 'Ponytail' },
  twintails: { sex: 'f', group: 'typical', ja: 'ツインテール', en: 'Twin tails' }, buzz: { sex: 'm', group: 'typical', ja: '坊主', en: 'Buzz crop' }, undercut: { sex: 'm', group: 'typical', ja: 'ツーブロック', en: 'Undercut' },
  fade: { sex: 'm', group: 'typical', ja: 'フェード', en: 'Fade' }, sidepart: { sex: 'm', group: 'typical', ja: '七三分け', en: 'Side part' }, slick: { sex: 'm', group: 'typical', ja: 'オールバック', en: 'Slicked back' },
  quiff: { sex: 'm', group: 'typical', ja: 'クイッフ', en: 'Quiff' }, curly: { sex: 'u', group: 'typical', ja: 'くせ毛ショート', en: 'Short curly' }, messy: { sex: 'm', group: 'typical', ja: 'ミディアムマッシュ', en: 'Messy medium' },
  spiky: { sex: 'm', group: 'typical', ja: 'ツンツン', en: 'Spiky' }, manbun: { sex: 'm', group: 'typical', ja: 'マンバン', en: 'Man bun' }, shaggy: { sex: 'u', group: 'typical', ja: 'シャギー', en: 'Shaggy medium' },
  longbangs: { sex: 'f', group: 'typical', ja: 'ぱっつんロング', en: 'Long with bangs' }, bobbangs: { sex: 'f', group: 'typical', ja: 'ぱっつんボブ', en: 'Bob with bangs' }, halfup: { sex: 'f', group: 'typical', ja: 'ハーフアップ', en: 'Half up' },
};
const wrapDeg = (a: number) => ((a + 540) % 360) - 180;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const shade = (base: RGB, k: number, add = 0): RGB => [clamp(base[0] * k + add, 0, 1), clamp(base[1] * k + add, 0, 1), clamp(base[2] * k + add, 0, 1)];
/** root-dark -> crown-light gradient (+ slightly lighter tips low on the curtain); t = 0 at the hairline / hem edge, 1 at the crown */
const gradient = (base: RGB) => (t: number, tipLight = 0): RGB => shade(base, 0.80 + 0.26 * smooth(0, 0.85, t) + 0.10 * tipLight, 0.012 * smooth(0, 1, t));
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** clump profile: 1 at the clump centre, 0 at the valley (round ridge, sharp valley) */
const ridge = (cu: number) => Math.pow(Math.abs(Math.sin(Math.PI * cu)), 0.55);

// ---- measured envelope of the body below the head (human.glb, mochi head): half width and back depth of head + hood + shoulders, margin included
const lerpTab = (ys: number[], vs: number[], y: number) => { if (y <= ys[0]) return vs[0]; for (let i = 1; i < ys.length; i++) if (y <= ys[i]) return mix(vs[i - 1], vs[i], (y - ys[i - 1]) / (ys[i] - ys[i - 1])); return vs[vs.length - 1]; };
const BY = [0.40, 0.50, 0.55, 0.60, 0.65, 0.70, 0.74];
export const bodyW = (y: number) => lerpTab(BY, [0.150, 0.152, 0.150, 0.153, 0.150, 0.150, 0.162], y);
export const bodyB = (y: number) => lerpTab(BY, [0.110, 0.122, 0.125, 0.158, 0.170, 0.158, 0.170], y);
const bodyF = (y: number) => lerpTab(BY, [0.115, 0.115, 0.105, 0.105, 0.105, 0.115, 0.150], y); // chest front (the locks rest here)
/** smooth max */
const smax = (a: number, b: number, k = 0.012) => { const h = clamp(0.5 + (0.5 * (a - b)) / k, 0, 1); return mix(b, a, h) + k * h * (1 - h); };

type CapOpt = {
  vol: number; hl: (thDeg: number) => number; nu?: number; nv?: number; ramp?: number; col: (t: number) => RGB; edge?: number;
  top?: (th: number, ph: number, v: number) => number; clumps?: number; clumpAmp?: number; seed?: number;
};
/** dome from the hairline (elevation hl(th) in degrees) to the crown; thickness grows smoothly from `edge` at the hairline to `vol`; radial clump relief */
function dome(b: MeshBuf, h: Head, o: CapOpt) {
  const nu = o.nu ?? 72, nv = o.nv ?? 12, ramp = o.ramp ?? 0.35, edge = o.edge ?? 1.03, N = o.clumps ?? 0, amp = o.clumpAmp ?? 0.006;
  b.grid(nu, nv, (u, v) => {
    const th = u * Math.PI * 2, p0 = o.hl(wrapDeg(th / D2R)) * D2R, ph = p0 + (v ** 0.92) * (Math.PI / 2 - p0);
    const cx = u * N, cid = Math.floor(cx), cu = cx - cid;
    let s = edge + (o.vol - edge) * smooth(0, ramp, v) + (o.top ? o.top(th, ph, v) : 0);
    if (N) s += amp * (ridge(cu) - 0.62) * smooth(0.02, 0.4, v) * (1 - 0.7 * smooth(0.85, 1, v));
    const p = ep(h, th, ph, s), c = o.col(v);
    return [p[0], p[1], p[2], c[0], c[1], c[2], N ? cu : 0.5, 1 - v, hash(cid + (o.seed ?? 0))];
  });
}
type MassOpt = {
  thA0: number; thA1: number; yTop: number; yHem: number; hem?: (thDeg: number, cu: number) => number; clumps: number; amp?: number; col: (t: number, tip: number) => RGB; nu?: number; nv?: number;
  q?: number; inset?: number; wave?: number; waveF?: number; flare?: number; seed?: number;
};
/** hair hanging around the back / sides of the head and down over the shoulders: a clumped surface that follows the body envelope (never wider than the shoulders) */
function mass(b: MeshBuf, h: Head, o: MassOpt) {
  const nu = o.nu ?? 56, nv = o.nv ?? 10, q = o.q ?? 1.13, N = o.clumps, amp = o.amp ?? 0.007, cy = h.c[1], rxH = h.r[0] * q, rzH = h.r[2] * q, ryH = h.r[1] * q;
  b.grid(nu, nv, (u, v) => {
    const thA = mix(o.thA0, o.thA1, smooth(0.0, 0.9, v)), thd = 180 + (u - 0.5) * 2 * thA, th = thd * D2R, side = Math.abs(u - 0.5) * 2;
    const cx = u * N, cid = Math.floor(cx), cu = cx - cid;
    const hemY = o.yHem + (o.hem ? o.hem(thd - 180, cu) : 0), y = mix(o.yTop, hemY, v);
    const t = clamp((cy - y) / ryH, 0, 1), eW = rxH * Math.sqrt(Math.max(0, 1 - t * t)), eB = rzH * Math.sqrt(Math.max(0, 1 - t * t));
    let W = smax(eW, bodyW(y) + (o.inset ?? 0)) * (1 + (o.flare ?? 0) * v), B = smax(eB, bodyB(y) + (o.inset ?? 0)) * (1 + (o.flare ?? 0) * v);
    const grow = smooth(0, 0.18, v); // the top starts inside the dome volume and grows out: no ridge where the mass leaves the cap
    const k = mix(0.97, 1, grow) * (1 + amp * (ridge(cu) - 0.62) * grow / 0.15) * (1 - 0.05 * smooth(0.82, 1, v) * (1 - ridge(cu) * 0.4));
    const wv = (o.wave ?? 0) * Math.sin((y * (o.waveF ?? 60)) + th * 2.0 + (o.seed ?? 0)) * smooth(0.1, 0.5, v);
    const F = h.r[2] * 0.78;
    const cs = Math.cos(th), z = h.c[2] + (cs < 0 ? B : F) * k * cs - 0.0 * side, x = W * k * Math.sin(th) + wv;
    const c = o.col(v, 1);
    return [x, y, z, c[0], c[1], c[2], cu, v, hash(cid + (o.seed ?? 0) * 3)];
  });
}
/** a front lock: a tapered half tube resting on the chest, starting inside the scalp volume beside the ear and ending in a pointed tip on the robe */
export function lock(b: MeshBuf, h: Head, sg: number, o: { thS: number; yTop: number; yBot: number; w?: number; t?: number; col: (t: number, tip: number) => RGB; nu?: number; nv?: number; clump?: number; seed?: number; curl?: number }) {
  const nu = o.nu ?? 8, nv = o.nv ?? 10, w0 = o.w ?? 0.05, t0 = o.t ?? 0.03;
  const start = ep(h, sg * o.thS * D2R, -4 * D2R, 1.1);
  b.grid(nu, nv, (u, v) => {
    const y = mix(o.yTop, o.yBot, v), s1 = smooth(0, 0.55, v), s2 = smooth(0.3, 1, v);
    // centre line: from the head side (beside the ear) via the jaw / neck side onto the shoulder front
    const bx = sg * (bodyW(y) * 0.93), bz = bodyF(y) - 0.012;
    const hx = sg * Math.abs(start[0]) * mix(1, 0.86, smooth(0, 0.4, v)), hz = start[2] * mix(1, 0.9, s1);
    const cxp = mix(hx, bx, s2) + sg * (o.curl ?? 0) * Math.sin(v * Math.PI), czp = mix(hz, bz, s2);
    const top = 0.12 + 0.88 * smooth(0, 0.28, v) /* round 8: the lock emerges from the hair mass (no flat cut at its upper end) */, w = w0 * top * (0.92 + 0.12 * Math.sin(v * Math.PI)) * Math.sqrt(Math.max(0.02, 1 - smooth(0.7, 1, v) ** 2)), tt = t0 * (0.35 + 0.65 * top) * (0.8 + 0.3 * Math.sin(Math.min(1, v * 1.4) * Math.PI * 0.5)) * (1 - 0.6 * smooth(0.75, 1, v));
    const ph = u * Math.PI, side = Math.cos(ph), out = Math.sin(ph);
    const nx = sg * 0.42, nz = 0.91, nl = Math.hypot(nx, nz); // outward direction at the chest
    const sx = nz / nl, sz = -nx / nl * sg; // sideways, perpendicular to out in the horizontal plane
    const ridgeK = 1 + 0.18 * (ridge(((u * 2) % 1)) - 0.6) * 0.5;
    const c = o.col(v * 0.8, 1);
    return [cxp + sx * w * side + (nx / nl) * tt * out * ridgeK, y, czp + sz * w * side + (nz / nl) * tt * out * ridgeK, c[0], c[1], c[2], (u * 3) % 1, v, hash((o.seed ?? 0) + sg)];
  });
}
/** tapered, curved tube (ponytail / tails / braids): centre path P(v), radius R(v) */
function tube(b: MeshBuf, path: (v: number) => V3, rad: (v: number) => number, col: (v: number) => RGB, nu = 14, nv = 14, seed = 0, clumps = 3) {
  b.grid(nu, nv, (u, v) => {
    const c = path(v), c2 = path(Math.min(1, v + 0.02)), c1 = path(Math.max(0, v - 0.02)); let tx = c2[0] - c1[0], ty = c2[1] - c1[1], tz = c2[2] - c1[2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    // frame: side axis X, normal = T x X
    let nx = ty * 0 - tz * 0, ny = tz * 1 - tx * 0, nz = tx * 0 - ty * 1; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const a = u * Math.PI * 2, cu = (u * clumps) % 1, r = rad(v) * (1 + 0.07 * (ridge(cu) - 0.62)), cx = Math.cos(a) * r, cn = Math.sin(a) * r, k = col(v);
    return [c[0] + cx + nx * cn, c[1] + ny * cn, c[2] + nz * cn, k[0], k[1], k[2], cu, v, hash(seed + Math.floor(u * clumps))];
  });
}

export function buildHair3d(b: MeshBuf, h: Head, id: Hair3dId, base: RGB, tie: RGB) {
  const g = gradient(base), hy = h.c[1], ry = h.r[1];
  // smooth analytic hairline (degrees of elevation) per azimuth: front forehead, temples, over the ear, nape
  const line = (front: number, temple: number, nape: number, side = 0) => (thd: number) => {
    const a = Math.abs(thd) / 180;
    let e = mix(front, temple, smooth(0.10, 0.36, a)); e = mix(e, nape, smooth(0.42, 0.85, a));
    return e - side * 16 * smooth(-0.15, 0.5, Math.sin(thd * D2R)); // side part: the hair is longer on the + side
  };
  const front = (thd: number) => 1 - smooth(0.12, 0.45, Math.abs(thd) / 180);
  const col = (t: number) => g(t);
  const longMass = (yHem: number, o: Partial<MassOpt> = {}) => mass(b, h, { thA0: 100, thA1: 96, yTop: hy + ry * 0.45, yHem, clumps: 9, amp: 0.008, col: (t, tip) => g(0.5 + 0.35 * t, tip), hem: (thd, cu) => -0.028 * (1 - ridge(cu)) + 0.012 * Math.cos(thd * D2R * 2), nu: 60, nv: 10, ...o });
  switch (id) {
    case 'short':
      dome(b, h, { vol: 1.13, edge: 1.03, hl: (thd) => line(34, 14, -46)(thd) + 1.8 * Math.cos(thd * D2R * 4) * front(thd), col, ramp: 0.4, nu: 72, nv: 9, clumps: 18, clumpAmp: 0.006 });
      break;
    case 'pixie': // short with a soft side-swept fringe over the forehead (lower on the left, lifted at the right)
      dome(b, h, { vol: 1.13, edge: 1.03, hl: (thd) => line(30, 12, -44)(thd) - 9 * front(thd) * smooth(-0.9, 0.3, Math.sin(thd * D2R + 0.35)) + 2.6 * Math.cos(thd * D2R * 5) * front(thd), col, ramp: 0.3, nu: 80, nv: 9, clumps: 22, clumpAmp: 0.006, seed: 2 });
      break;
    case 'wavy': // medium, side part, gentle waves, ends at the jaw / neck
      dome(b, h, { vol: 1.14, edge: 1.03, hl: line(31, 10, -40, 0.8), col, ramp: 0.4, nu: 72, nv: 9, clumps: 16, clumpAmp: 0.007 });
      longMass(0.715, { thA0: 104, thA1: 98, wave: 0.006, waveF: 70, hem: (thd, cu) => -0.02 * (1 - ridge(cu)) + 0.016 * Math.sin(thd * D2R * 5) });
      break;
    case 'bob':
    case 'bobbangs':
      dome(b, h, { vol: 1.14, edge: 1.03, hl: id === 'bobbangs' ? (thd) => line(24, 10, -42)(thd) - 3 * front(thd) : line(30, 10, -42), col, ramp: 0.4, nu: 72, nv: 9, clumps: 16, clumpAmp: 0.006 });
      longMass(0.722, { thA0: 104, thA1: 100, inset: -0.004, hem: (thd, cu) => -0.012 * (1 - ridge(cu)) });
      break;
    case 'long':
    case 'longbangs':
      dome(b, h, { vol: 1.14, edge: 1.03, hl: id === 'longbangs' ? (thd) => line(24, 10, -42)(thd) - 3 * front(thd) : line(30, 10, -42, 0.35), col, ramp: 0.4, nu: 72, nv: 9, clumps: 18, clumpAmp: 0.006 });
      longMass(0.52, { thA0: 100, thA1: 88 });
      break;
    case 'halfup': // long, pulled up into a small top knot at the crown, front strands free
      dome(b, h, { vol: 1.12, edge: 1.03, hl: line(42, 12, -40), col, ramp: 0.4, nu: 72, nv: 9, clumps: 18, clumpAmp: 0.006 });
      b.ball([0, hy + ry * 1.0 + 0.045, -h.r[2] * 0.18], [0.065, 0.055, 0.065], (n) => g(0.7 + 0.25 * n[1]), 14, 9);
      longMass(0.53, { thA0: 98, thA1: 88, yTop: hy + ry * 0.2 });
      break;
    case 'ponytail': {
      dome(b, h, { vol: 1.11, edge: 1.03, hl: line(40, 6, -34), col, ramp: 0.4, nu: 72, nv: 9, clumps: 18, clumpAmp: 0.006 });
      const A = ep(h, Math.PI, 40 * D2R, 1.08);
      const path = (v: number): V3 => [A[0] + 0.01 * Math.sin(v * 5), A[1] + 0.02 * Math.sin(v * Math.PI * 0.6) - 0.24 * v * v - 0.02 * v, A[2] - 0.03 - 0.085 * Math.sin(v * Math.PI * 0.62) - 0.02 * v];
      tube(b, path, (v) => 0.03 + 0.05 * Math.sin(Math.min(1, v * 1.5) * Math.PI * 0.55) * (1 - 0.7 * smooth(0.45, 1, v)), (v) => g(0.45 + 0.45 * v, v), 18, 16, 5, 4);
      tube(b, (v) => path(0.03 + 0.06 * v), () => 0.043, () => tie, 16, 2);
      break;
    }
    case 'twintails': {
      dome(b, h, { vol: 1.12, edge: 1.03, hl: (thd) => line(26, 12, -36)(thd) - 3 * front(thd), col, ramp: 0.4, nu: 72, nv: 9, clumps: 18, clumpAmp: 0.006 });
      for (const sg of [1, -1]) {
        const A = ep(h, sg * 92 * D2R, 28 * D2R, 1.06);
        const path = (v: number): V3 => [A[0] + sg * (0.035 * Math.sin(Math.min(1, v * 1.6) * Math.PI * 0.5) + 0.02 * v), A[1] - 0.33 * v + 0.012 * Math.sin(v * Math.PI), A[2] - 0.02 - 0.03 * v];
        tube(b, path, (v) => 0.036 + 0.05 * Math.sin(Math.min(1, v * 1.8) * Math.PI * 0.5) * (1 - 0.8 * smooth(0.4, 1, v)), (v) => g(0.45 + 0.45 * v, v), 16, 14, 6 + sg, 4);
        tube(b, (v) => path(0.03 + 0.06 * v), () => 0.045, () => tie, 14, 2);
      }
      break;
    }
    case 'buzz': // very short crop, high hairline, tight to the skull
      dome(b, h, { vol: 1.055, edge: 1.02, hl: (thd) => line(42, 24, -22)(thd), col: (t) => g(0.25 + 0.5 * t), ramp: 0.5, nu: 72, nv: 8 });
      break;
    case 'fade': // skin fade: hair only on top, the sides and nape stay skin-close
      dome(b, h, { vol: 1.1, edge: 1.02, hl: (thd) => mix(38, 32, smooth(0.1, 0.4, Math.abs(thd) / 180)) + 8 * smooth(0.35, 0.6, Math.abs(thd) / 180) - 14 * smooth(0.65, 0.9, Math.abs(thd) / 180) + 6 * (1 - front(thd)) * 0, col: (t) => g(0.25 + 0.6 * t), ramp: 0.7, nu: 72, nv: 10, clumps: 14, clumpAmp: 0.005 });
      break;
    case 'undercut': // short sides, a fuller top swept to one side
      dome(b, h, { vol: 1.16, edge: 1.02, hl: (thd) => mix(26, 28, smooth(0.1, 0.4, Math.abs(thd) / 180)) + 4 * smooth(0.35, 0.55, Math.abs(thd) / 180) - 8 * smooth(0.65, 0.9, Math.abs(thd) / 180) - 8 * front(thd) * smooth(-0.6, 0.5, Math.sin(thd * D2R)), col: (t) => g(0.2 + 0.7 * t), ramp: 0.75, nu: 72, nv: 10, clumps: 16, clumpAmp: 0.007,
        top: (th, ph, v) => 0.03 * smooth(0.25, 0.9, v) * (0.6 + 0.4 * Math.cos(th - 0.5)) * (th > Math.PI ? 0.6 : 1) });
      break;
    case 'sidepart': // 7:3 side part: short sides, a swept fringe and a little lift
      dome(b, h, { vol: 1.13, edge: 1.03, hl: (thd) => line(32, 12, -40)(thd) - 5 * front(thd) * smooth(-0.9, 0.2, Math.sin(thd * D2R + 0.3)) + 6 * front(thd) * smooth(0.0, 1.0, -Math.sin(thd * D2R + 0.3)), col, ramp: 0.45, nu: 80, nv: 10, clumps: 20, clumpAmp: 0.007, seed: 7,
        top: (th, ph) => { const a = wrapDeg(th / D2R), fr = front(a); return 0.02 * fr * smooth(0.4, 1.2, ph) * (0.6 + 0.4 * Math.sin(th + 0.8)); } });
      break;
    case 'quiff': // a lifted front pompadour with short tapered sides
      dome(b, h, { vol: 1.12, edge: 1.03, hl: (thd) => mix(40, 18, smooth(0.1, 0.4, Math.abs(thd) / 180)) + 2 * smooth(0.45, 0.8, Math.abs(thd) / 180) - 18 * smooth(0.7, 0.95, Math.abs(thd) / 180), col, ramp: 0.45, nu: 80, nv: 10, clumps: 18, clumpAmp: 0.007, seed: 9,
        top: (th, ph, v) => { const a = wrapDeg(th / D2R), fr = front(a); return 0.075 * fr * Math.exp(-(((ph - 0.95) / 0.36) ** 2)) * (0.8 + 0.2 * Math.cos(th * 3)); } });
      break;
    case 'slick': // slicked back: the forehead is free, the hair lies flat to the back with a soft volume
      dome(b, h, { vol: 1.11, edge: 1.025, hl: (thd) => mix(56, 22, smooth(0.15, 0.4, Math.abs(thd) / 180)) - 6 * smooth(0.65, 0.9, Math.abs(thd) / 180), col: (t) => g(0.3 + 0.55 * t), ramp: 0.5, nu: 80, nv: 11, clumps: 24, clumpAmp: 0.005, seed: 11,
        top: (th, ph) => 0.012 * Math.max(0, Math.cos(th - Math.PI)) * smooth(0.2, 0.9, ph) });
      break;
    case 'curly': // short curly: a bumpy cap
      dome(b, h, { vol: 1.12, edge: 1.035, hl: (thd) => line(34, 14, -34)(thd) + 3 * Math.cos(thd * D2R * 6) * front(thd), col, ramp: 0.45, nu: 96, nv: 14,
        top: (th, ph, v) => (0.016 * (Math.abs(Math.sin(th * 11 + ph * 3)) * Math.abs(Math.sin(ph * 12 + th * 2.2))) - 0.004) * smooth(0.04, 0.3, v) });
      break;
    case 'messy': // medium messy: bigger, ear-covering, irregular clumps, nape fluff
      dome(b, h, { vol: 1.16, edge: 1.03, hl: (thd) => line(22, 0, -40)(thd) + 4 * Math.sin(thd * D2R * 5) * front(thd), col, ramp: 0.4, nu: 72, nv: 10, clumps: 11, clumpAmp: 0.014, seed: 13,
        top: (th, ph, v) => 0.012 * Math.sin(th * 5 + 1.3) * Math.sin(ph * 4 + 0.6) * smooth(0.1, 0.6, v) });
      mass(b, h, { thA0: 96, thA1: 92, yTop: hy + ry * 0.2, yHem: 0.76, clumps: 11, amp: 0.012, col: (t, tip) => g(0.5 + 0.35 * t, tip), hem: (thd, cu) => -0.026 * (1 - ridge(cu)), nu: 56, nv: 8, seed: 3 });
      break;
    case 'shaggy': // medium layered: low side fringe, covers the ears, ragged hem at the collar
      dome(b, h, { vol: 1.15, edge: 1.03, hl: (thd) => line(20, 2, -38)(thd) - 5 * front(thd) * smooth(-0.9, 0.3, Math.sin(thd * D2R + 0.2)), col, ramp: 0.4, nu: 72, nv: 10, clumps: 13, clumpAmp: 0.011, seed: 15 });
      mass(b, h, { thA0: 104, thA1: 96, yTop: hy + ry * 0.35, yHem: 0.73, clumps: 13, amp: 0.012, col: (t, tip) => g(0.5 + 0.35 * t, tip), hem: (thd, cu) => -0.04 * (1 - ridge(cu)) + 0.012 * Math.sin(thd * D2R * 3), nu: 60, nv: 8, seed: 5 });
      break;
    case 'spiky': // short spiky: pointed tufts all over the top
      dome(b, h, { vol: 1.07, edge: 1.025, hl: line(34, 12, -36), col: (t) => g(0.2 + 0.7 * t), ramp: 0.35, nu: 88, nv: 12, clumps: 0,
        top: (th, ph, v) => { const a = Math.abs(Math.sin(th * 7)), c = Math.abs(Math.sin(ph * 7 + th * 1.5)); return 0.085 * Math.pow(a * c, 2.2) * smooth(0.12, 0.45, v); } });
      break;
    case 'manbun': // short sides, hair pulled up into a bun at the crown
      dome(b, h, { vol: 1.07, edge: 1.025, hl: (thd) => line(52, 14, -30)(thd), col: (t) => g(0.3 + 0.55 * t), ramp: 0.5, nu: 72, nv: 9, clumps: 18, clumpAmp: 0.004 });
      b.ball([0, hy + ry * 1.0 + 0.05, -h.r[2] * 0.22], [0.068, 0.06, 0.068], (n) => g(0.7 + 0.25 * n[1]), 16, 10);
      break;
  }
}

// ---- round 8: what the sheet hull cannot give (free geometry on top of the hull, same draw as beard / cover)
/** side locks that frame the face (hair falls in front of the ears, along the cheeks to the shoulders). thS = azimuth where the lock leaves the head (deg, 0 = front), yTop / yBot = height range, w / t = half width / thickness */
export const SHEET_LOCKS: Partial<Record<string, { thS: number; yTop: number; yBot: number; w: number; t: number }>> = {
  long: { thS: 63, yTop: 0.9, yBot: 0.58, w: 0.044, t: 0.028 }, longbangs: { thS: 63, yTop: 0.9, yBot: 0.58, w: 0.044, t: 0.028 }, halfup: { thS: 64, yTop: 0.89, yBot: 0.62, w: 0.04, t: 0.028 },
  wavy: { thS: 64, yTop: 0.89, yBot: 0.66, w: 0.046, t: 0.03 }, bob: { thS: 64, yTop: 0.88, yBot: 0.72, w: 0.046, t: 0.03 }, bobbangs: { thS: 64, yTop: 0.88, yBot: 0.72, w: 0.046, t: 0.03 }, shaggy: { thS: 66, yTop: 0.88, yBot: 0.73, w: 0.04, t: 0.028 },
};
/** back cap: the real back of the head (and the nape down to the hood) wrapped by a thin hair shell, so a gap of the visual hull (the views disagree behind the ears / at the nape) never shows bare skin; the hull sits outside of it */
export function sheetBackCap(b: MeshBuf, h: Head, base: RGB) {
  const g = gradient(base);
  // temples: hair over the side of the head above the ear (the sheet side views leave a bare skin patch there), from the face edge back to the ear
  for (const sg of [1, -1]) b.grid(8, 5, (u, v) => { const th = sg * (60 + 56 * u) * D2R, ph0 = 15 - 11 * smooth(0, 1, u), ph = (ph0 + (66 - ph0) * v) * D2R, p = ep(h, th, ph, 1.04), c = g(0.9); return [p[0], p[1], p[2], c[0], c[1], c[2]]; }, sg < 0);
  b.grid(18, 8, (u, v) => {
    const hw = 72 * Math.sqrt(Math.min(1, 0.25 + 0.75 * smooth(0, 0.5, v))), th = (180 + (u - 0.5) * 2 * hw) * D2R, ph = (-56 + 112 * v) * D2R, s = 1.04 - 0.05 * (1 - smooth(0, 0.12, v)), p = ep(h, th, ph, s), c = g(0.85 + 0.1 * v);
    return [p[0], p[1], p[2], c[0], c[1], c[2]];
  });
}
/** returns the number of vertices of the back cap (the first vertices of the buffer) */
export function buildSheetExtras(b: MeshBuf, h: Head, id: string, base: RGB): number {
  sheetBackCap(b, h, base); const nCap = b.pos.length / 3;
  const L = SHEET_LOCKS[id]; if (!L) return nCap;
  const g = gradient(base);
  for (const sg of [1, -1]) lock(b, h, sg, { ...L, col: (t, tip) => { const c = g(0.7 + 0.3 * (1 - t), tip); return [Math.min(1, c[0] * 1.22 + 0.01), Math.min(1, c[1] * 1.22 + 0.01), Math.min(1, c[2] * 1.22 + 0.01)]; }, nu: 6, nv: 10, clump: 3, seed: 21 });
  return nCap;
}
