/**
 * Planet SURFACES (colours from the planet-jump art, lib/bluena/skyLook.ts SKY_PAL; the Moon view shows the MOON, never the Earth)
 * Temporary: code-painted for the seated sky planet (prototype, ?sky=1): painted by code at start (value-noise on the sphere, so no seam and no pole pinch), NOT generated images.
 * Each is an RGBA byte array for a THREE.DataTexture (no canvas, so no premultiplied-alpha loss); the alpha is unused (0).
 * Painting runs in time slices (`paintSlice`) so the first frames are never blocked; swap these for the owner's real surfaces later (same uv layout: u = longitude, v = latitude).
 */
import { SKY_PAL, hexRgb } from '@/lib/bluena/skyLook';
export type SkyKind = 'moon' | 'jupiter' | 'mercury';

const perm = new Uint8Array(512);
{ let s = 90210; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; const p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
const lat3 = (x: number, y: number, z: number) => perm[perm[perm[x & 255] + (y & 255)] + (z & 255)] / 255;
const sm = (t: number) => t * t * (3 - 2 * t);
export function vnoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = sm(x - xi), fy = sm(y - yi), fz = sm(z - zi);
  const a = lat3(xi, yi, zi), b = lat3(xi + 1, yi, zi), c = lat3(xi, yi + 1, zi), d = lat3(xi + 1, yi + 1, zi), e = lat3(xi, yi, zi + 1), f = lat3(xi + 1, yi, zi + 1), g = lat3(xi, yi + 1, zi + 1), h = lat3(xi + 1, yi + 1, zi + 1);
  const x0 = a + (b - a) * fx, x1 = c + (d - c) * fx, x2 = e + (f - e) * fx, x3 = g + (h - g) * fx;
  const y0 = x0 + (x1 - x0) * fy, y1 = x2 + (x3 - x2) * fy;
  return y0 + (y1 - y0) * fz;
}
export function fbm(x: number, y: number, z: number, oct: number): number {
  let a = 0.5, s = 0, n = 0, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f + i * 17.3, y * f + i * 9.1, z * f + i * 5.7); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sstep = (a: number, b: number, v: number) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); };
type C3 = [number, number, number];
const mc = (a: C3, b: C3, t: number): C3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** integer-lattice hash (the cells are integers here): a table lookup, far cheaper than a sine hash */
const hash1 = (x: number, y: number, z: number) => lat3(x | 0, (y | 0) + 91, (z | 0) + 53);
/** craters: the nearest of 8 jittered cell centres on the sphere; returns a signed shade (-1 dark floor .. +1 bright rim) */
function craters(px: number, py: number, pz: number, scale: number, seed: number): number {
  const x = px * scale, y = py * scale, z = pz * scale, cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
  let best = 0, bd = 9;
  const ox = x - cx > 0.5 ? 0 : -1, oy = y - cy > 0.5 ? 0 : -1, oz = z - cz > 0.5 ? 0 : -1;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) {
    const gx = cx + ox + i, gy = cy + oy + j, gz = cz + oz + k;
    const h = hash1(gx + seed, gy, gz);
    if (h < 0.42) continue; // not every cell holds a crater
    const jx = gx + 0.2 + 0.6 * hash1(gx, gy + seed, gz), jy = gy + 0.2 + 0.6 * hash1(gx, gy, gz + seed), jz = gz + 0.2 + 0.6 * hash1(gx + 5, gy, gz + seed);
    const r = 0.16 + 0.26 * hash1(gx, gy + 3, gz + seed), d = Math.hypot(x - jx, y - jy, z - jz) / r;
    if (d < bd) { bd = d; best = d; }
  }
  if (bd >= 1.45) return 0;
  const d = best;
  if (d < 0.86) return -0.55 * (1 - sstep(0.1, 0.86, d) * 0.4); // the floor, a little darker
  return 0.7 * (1 - Math.abs(d - 1) / 0.45) * (d < 1 ? 1 : 0.7); // the lit rim and a soft ejecta ring
}

export type Painter = { kind: SkyKind; w: number; h: number; data: Uint8Array; y: number; done: boolean };
export const newPainter = (kind: SkyKind, w: number, h: number): Painter => ({ kind, w, h, data: new Uint8Array(w * h * 4), y: 0, done: false });

const P = SKY_PAL, rgb = (h: string): C3 => hexRgb(h);
const C = { mCream: rgb(P.moon.cream), mLight: rgb(P.moon.light), mGrey: rgb(P.moon.grey), mLav: rgb(P.moon.lav), mMare: rgb(P.moon.mare), mDeep: rgb(P.moon.deep),
  jCream: rgb(P.jupiter.cream), jPeach: rgb(P.jupiter.peach), jGold: rgb(P.jupiter.gold), jOr: rgb(P.jupiter.orange), jBr: rgb(P.jupiter.brown), jGr: rgb(P.jupiter.green), jGrD: rgb(P.jupiter.greenDark), jSpot: rgb(P.jupiter.spot), jSw: rgb(P.jupiter.swirl),
  sDeep: rgb(P.mercury.deep), sSea: rgb(P.mercury.sea), sMid: rgb(P.mercury.mid), sLight: rgb(P.mercury.light), sFoam: rgb(P.mercury.foam), sMint: rgb(P.mercury.mint), sVio: rgb(P.mercury.violet), sSand: rgb(P.mercury.sand) };

function pixel(kind: SkyKind, lon: number, lat: number): [number, number, number, number] {
  const cl_ = Math.cos(lat), px = cl_ * Math.cos(lon), py = Math.sin(lat), pz = cl_ * Math.sin(lon);
  if (kind === 'moon') {
    // planet jump's Moon: pearl grey and cream, lavender in the shade, soft blue-lavender maria; the craters tint toward lavender instead of going black (painterly, no harsh contrast)
    const warp = fbm(px * 2 + 3, py * 2, pz * 2, 3) - 0.5, base = fbm(px * 3 + warp * 0.8, py * 3 + warp * 0.6, pz * 3 - warp * 0.8, 5);
    const maria = sstep(0.5, 0.62, fbm(px * 1.5 + 11, py * 1.5 + 4, pz * 1.5, 4) + 0.06 * (fbm(px * 7, py * 7, pz * 7, 2) - 0.5));
    let c = mc(C.mCream, C.mLight, sstep(0.3, 0.75, base));
    c = mc(c, C.mGrey, sstep(0.35, 0.7, fbm(px * 4 + 21, py * 4, pz * 4, 3)) * 0.55);
    c = mc(c, C.mMare, maria * 0.78);
    const sh = craters(px, py, pz, 4, 1) * 1.25 + craters(px, py, pz, 9, 7) * 0.95 + craters(px, py, pz, 19, 13) * 0.5;
    c = sh < 0 ? mc(c, C.mDeep, cl(-sh * 0.95)) : mc(c, [255, 252, 246], cl(sh * 0.7));
    const lav = sstep(0.45, 0.8, fbm(px * 2.2 + 31, py * 2.2, pz * 2.2, 3)); c = mc(c, C.mLav, lav * 0.3);
    return [c[0], c[1], c[2], 0];
  }
  if (kind === 'jupiter') {
    // the painted globe: cream / orange stripes, forest-green belts, a gold swirl (the great spot as a spiral); bands are painted with wobble, then streaked
    const n = fbm(px * 2.3, py * 9, pz * 2.3, 5), n2 = fbm(px * 6 + 9, py * 24, pz * 6, 3), wob = (n - 0.5) * 2.8;
    const ph = py * 8.5 + wob, band = Math.sin(ph) * 0.5 + 0.5, band2 = Math.sin(ph * 0.5 + 1.3 + (n2 - 0.5)) * 0.5 + 0.5;
    let c = mc(C.jCream, C.jPeach, sstep(0.2, 0.5, band));
    c = mc(c, C.jGold, sstep(0.45, 0.75, band));
    c = mc(c, C.jOr, sstep(0.72, 0.95, band) * 0.9);
    c = mc(c, C.jBr, sstep(0.9, 1.0, band) * 0.6);
    const belt = sstep(0.68, 0.9, band2) * (1 - sstep(0.6, 0.95, band)); // the green belts sit between the warm stripes
    c = mc(c, mc(C.jGr, C.jGrD, fbm(px * 8, py * 20, pz * 8, 3)), belt * 0.78);
    c = mc(c, C.jCream, sstep(0.72, 0.95, n2) * 0.3 * (1 - band));
    const gl = -0.33, dl = Math.atan2(Math.sin(lon - 1.2), Math.cos(lon - 1.2)), ex = (dl * Math.cos(lat)) / 0.26, ey = (lat - gl) / 0.125, r = Math.hypot(ex, ey);
    if (r < 1.6) { const ang = Math.atan2(ey, ex), sw = 0.5 + 0.5 * Math.sin(ang * 2 + r * 9), spot = 1 - sstep(0.7, 1, r), ring = sstep(0.95, 1.12, r) * (1 - sstep(1.12, 1.6, r));
      c = mc(c, C.jSw, ring * 0.6); c = mc(c, mc(C.jSpot, C.jSw, sw * 0.7), spot); }
    return [c[0], c[1], c[2], 0];
  }
  // mercury: the night sea of the painted globe: deep navy to cobalt waves with white foam crests, small dark islands with sand rims, a mint and violet aurora over the north
  const w = fbm(px * 2.5 + 7, py * 2.5, pz * 2.5, 3) - 0.5, wv = fbm(px * 3 + w * 1.6, py * 3 + w * 1.3, pz * 3 - w * 1.6, 5);
  const stripe = Math.sin((wv * 14 + py * 3) * Math.PI) * 0.5 + 0.5, depth = sstep(0.3, 0.7, fbm(px * 1.4 + 2, py * 1.4, pz * 1.4, 4));
  let c = mc(C.sDeep, C.sSea, sstep(0.2, 0.8, wv * 0.6 + depth * 0.5));
  c = mc(c, C.sMid, sstep(0.55, 0.95, stripe) * (0.35 + 0.4 * depth));
  c = mc(c, C.sLight, sstep(0.86, 1.0, stripe * (0.7 + 0.5 * wv)) * 0.45);
  const crest = sstep(0.74, 0.92, fbm(px * 9, py * 9, pz * 9, 3) * (0.6 + 0.8 * stripe)); c = mc(c, C.sFoam, crest * 0.3);
  const isl = fbm(px * 2.2 + 50, py * 2.2, pz * 2.2, 4); if (isl > 0.66) { const k = sstep(0.66, 0.72, isl); c = mc(c, C.sSand, k * 0.35 * (1 - sstep(0.72, 0.8, isl))); c = mc(c, C.sDeep, sstep(0.72, 0.8, isl) * 0.8); }
  const au = sstep(0.55, 1.1, lat) * (0.5 + 0.5 * Math.sin(lon * 3 + w * 8)); c = mc(c, mc(C.sMint, C.sVio, 0.5 + 0.5 * Math.sin(lon * 2 + lat * 7)), au * 0.6);
  return [c[0], c[1], c[2], 0];
}

/** paint rows for about `ms` milliseconds; returns true when the whole map is done */
export function paintSlice(p: Painter, ms: number, now: () => number = () => performance.now()): boolean {
  const t0 = now();
  while (p.y < p.h && now() - t0 < ms) {
    const lat = (0.5 - (p.y + 0.5) / p.h) * Math.PI;
    for (let x = 0; x < p.w; x++) {
      const lon = ((x + 0.5) / p.w) * Math.PI * 2, c = pixel(p.kind, lon, lat), i = (p.y * p.w + x) * 4;
      p.data[i] = c[0]; p.data[i + 1] = c[1]; p.data[i + 2] = c[2]; p.data[i + 3] = c[3];
    }
    p.y++;
  }
  p.done = p.y >= p.h;
  return p.done;
}

/**
 * The painterly BRUSH overlay (one small tileable RGBA, 128 px): many soft stroke capsules, mostly horizontal with a little scatter. R = stroke brightness (0.5 = neutral), G / B = the stroke's flow
 * direction (0.5 = none), which the planet shader uses to nudge the surface colour sideways (the paint looks dragged, not printed). Seeded and cheap (~25 ms), wraps on both axes.
 */
export function brushData(size = 128): Uint8Array {
  const acc = new Float32Array(size * size), fx = new Float32Array(size * size), fy = new Float32Array(size * size), cnt = new Float32Array(size * size);
  let s = 31337; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 380; i++) {
    const cx = r() * size, cy = r() * size, ang = (r() - 0.5) * 0.7, len = 18 + r() * 34, wid = 2.2 + r() * 3.4, val = (r() - 0.5) * 2, ca = Math.cos(ang), sa = Math.sin(ang), ext = Math.ceil(len / 2 + wid + 1);
    for (let dy = -ext; dy <= ext; dy++) for (let dx = -ext; dx <= ext; dx++) {
      const u = dx * ca + dy * sa, v = -dx * sa + dy * ca, a = Math.abs(u) / (len / 2), b = Math.abs(v) / wid;
      if (a >= 1 || b >= 1) continue;
      const k = (1 - b * b) * (1 - a * a * a), x = (((Math.floor(cx) + dx) % size) + size) % size, y = (((Math.floor(cy) + dy) % size) + size) % size, j = y * size + x;
      acc[j] += val * k * (1 - 0.35 * b); fx[j] += ca * k * Math.sign(val || 1); fy[j] += sa * k * Math.sign(val || 1); cnt[j] += k;
    }
  }
  const out = new Uint8Array(size * size * 4);
  for (let j = 0; j < size * size; j++) {
    const n = cnt[j] || 1, v = cl(0.5 + acc[j] * 0.42, 0, 1);
    out[j * 4] = v * 255; out[j * 4 + 1] = cl(0.5 + (fx[j] / n) * 0.5, 0, 1) * 255; out[j * 4 + 2] = cl(0.5 + (fy[j] / n) * 0.5, 0, 1) * 255; out[j * 4 + 3] = 255;
  }
  return out;
}
