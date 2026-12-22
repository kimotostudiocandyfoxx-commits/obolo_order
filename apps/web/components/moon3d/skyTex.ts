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
const C = { mWhite: rgb(P.moon.white), mPale: rgb(P.moon.pale), mGrey: rgb(P.moon.grey), mBlue: rgb(P.moon.blue), mShade: rgb(P.moon.shade), mCrater: rgb(P.moon.crater),
  jLight: rgb(P.jupiter.light), jPale: rgb(P.jupiter.pale), jMid: rgb(P.jupiter.mid), jDeep: rgb(P.jupiter.deep), jDark: rgb(P.jupiter.dark), jCocoa: rgb(P.jupiter.cocoa), jCream: rgb(P.jupiter.cream),
  sMint: rgb(P.mercury.mint), sTeal: rgb(P.mercury.teal), sDeep: rgb(P.mercury.deep), sCream: rgb(P.mercury.cream), sSand: rgb(P.mercury.sand), sSandD: rgb(P.mercury.sandDeep) };

function pixel(kind: SkyKind, lon: number, lat: number): [number, number, number, number] {
  const cl_ = Math.cos(lat), px = cl_ * Math.cos(lon), py = Math.sin(lat), pz = cl_ * Math.sin(lon);
  if (kind === 'moon') {
    // the watercolour Moon disc: pale blue-grey and white washes, soft LIGHTER craters (a pale floor with a faint blue-grey ring), no hard shadows
    const warp = fbm(px * 2 + 3, py * 2, pz * 2, 3) - 0.5, base = fbm(px * 2.6 + warp * 0.8, py * 2.6 + warp * 0.6, pz * 2.6 - warp * 0.8, 4);
    let c = mc(C.mGrey, C.mWhite, sstep(0.25, 0.75, base));
    c = mc(c, C.mBlue, sstep(0.55, 0.85, fbm(px * 1.7 + 11, py * 1.7 + 4, pz * 1.7, 3)) * 0.4);
    const sh = craters(px, py, pz, 4, 1) * 1.1 + craters(px, py, pz, 8, 7) * 0.9 + craters(px, py, pz, 16, 13) * 0.45;
    c = sh < 0 ? mc(c, C.mCrater, cl(-sh * 0.9)) : mc(c, C.mShade, cl(sh * 0.5));
    return [c[0], c[1], c[2], 0];
  }
  if (kind === 'jupiter') {
    // the watercolour Jupiter disc: fresh green with lighter horizontal bands (soft wobble), a few thin darker lines
    const n = fbm(px * 2.3, py * 8, pz * 2.3, 5), n2 = fbm(px * 5 + 9, py * 20, pz * 5, 3), wob = (n - 0.5) * 2.4;
    const band = Math.sin(py * 9 + wob) * 0.5 + 0.5, fine = Math.sin(py * 23 + wob * 2.2 + (n2 - 0.5) * 2) * 0.5 + 0.5;
    // G-J2 (owner pick 2026-12-22): sage green stripes, evenly spaced cocoa stripes and one wide cream band across the middle
    let c = mc(C.jMid, C.jPale, sstep(0.25, 0.8, band));
    c = mc(c, C.jDeep, sstep(0.82, 1.0, fine) * 0.3 * (1 - band * 0.6));
    const stripe = Math.sin(py * 7.4 + wob * 0.9 + 0.8) * 0.5 + 0.5;
    c = mc(c, C.jCocoa, sstep(0.66, 0.92, stripe) * (0.55 + 0.35 * sstep(0.3, 0.8, n2)));
    c = mc(c, C.jCream, Math.exp(-Math.pow((py + (n - 0.5) * 0.12) / 0.2, 2)) * 0.9);
    c = mc(c, C.jLight, sstep(0.72, 0.95, n2) * 0.12);
    return [c[0], c[1], c[2], 0];
  }
  // mercury: the watercolour disc: teal / mint on top, cream and sand swirls below
  const w = fbm(px * 2.2 + 7, py * 2.2, pz * 2.2, 3) - 0.5, wv = fbm(px * 2.6 + w * 1.8, py * 2.6 + w * 1.4, pz * 2.6 - w * 1.8, 5);
  const k = sstep(-0.62, -0.08, lat + w * 0.5); // the texture rows run bottom-up: 0 = teal on the TOP of the screen .. 1 = sand below
  let top = mc(C.sTeal, C.sMint, sstep(0.3, 0.75, wv)); top = mc(top, C.sDeep, sstep(0.62, 0.9, fbm(px * 5, py * 5, pz * 5, 3)) * 0.25);
  const sw = Math.sin((wv * 11 + py * 4) * Math.PI) * 0.5 + 0.5; let low = mc(C.sSand, C.sCream, sstep(0.3, 0.8, sw)); low = mc(low, C.sSandD, sstep(0.8, 1.0, sw) * 0.5);
  const c = mc(top, low, k);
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
