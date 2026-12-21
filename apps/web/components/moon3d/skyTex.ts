/**
 * Temporary planet SURFACES for the seated sky planet (prototype, ?sky=1): painted by code at start (value-noise on the sphere, so no seam and no pole pinch), NOT generated images.
 * Each is an RGBA byte array for a THREE.DataTexture (no canvas, so no premultiplied-alpha loss); the alpha of the Earth day map is the ocean mask (specular), the cloud map is alpha only.
 * Painting runs in time slices (`paintSlice`) so the first frames are never blocked; swap these for the owner's real surfaces later (same uv layout: u = longitude, v = latitude).
 */
export type SkyKind = 'earth' | 'jupiter' | 'mercury' | 'clouds';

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
const hex = (h: string): C3 => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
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

function pixel(kind: SkyKind, lon: number, lat: number): [number, number, number, number] {
  const cl_ = Math.cos(lat), px = cl_ * Math.cos(lon), py = Math.sin(lat), pz = cl_ * Math.sin(lon);
  if (kind === 'earth') {
    const wx = fbm(px * 2.4 + 5, py * 2.4, pz * 2.4, 3) - 0.5, e0 = fbm(px * 2.1 + wx * 1.1, py * 2.1 + wx * 0.7, pz * 2.1 - wx * 1.1, 6);
    const e = e0 + (0.5 - Math.abs(py)) * 0.05;
    const sea = 0.52;
    if (e < sea) {
      const dpt = cl((sea - e) / 0.2);
      const c = mc(hex('#1f78b0'), hex('#071f55'), Math.pow(dpt, 0.7));
      const ice = sstep(1.05, 1.25, Math.abs(lat) + (fbm(px * 6, py * 6, pz * 6, 3) - 0.5) * 0.35);
      const o = mc(c, hex('#eaf2f8'), ice);
      return [o[0], o[1], o[2], ice > 0.5 ? 0 : 255];
    }
    const h = (e - sea) / 0.25, dry = sstep(0.55, 0.75, fbm(px * 2 + 40, py * 5, pz * 2, 4)) * (1 - sstep(0.5, 1.0, Math.abs(lat) / 0.9)) * sstep(0.05, 0.3, Math.abs(lat));
    let c = mc(hex('#cdbd82'), hex('#3d8040'), sstep(0.0, 0.18, h)); // beach to green
    c = mc(c, hex('#2a5f33'), sstep(0.2, 0.55, h) * (1 - dry));
    c = mc(c, hex('#c79e62'), dry * sstep(0.06, 0.25, h)); // dry belts
    c = mc(c, hex('#8a7b68'), sstep(0.62, 0.85, h)); // high ground
    const snow = Math.max(sstep(1.0, 1.2, Math.abs(lat) + (fbm(px * 5, py * 5, pz * 5, 3) - 0.5) * 0.3), sstep(1.05, 1.2, h));
    c = mc(c, hex('#f4f7fa'), snow);
    return [c[0], c[1], c[2], 0];
  }
  if (kind === 'jupiter') {
    const n = fbm(px * 2.3, py * 9, pz * 2.3, 5), n2 = fbm(px * 6 + 9, py * 24, pz * 6, 3);
    const band = Math.sin(py * 8.5 + (n - 0.5) * 2.8) * 0.5 + 0.5;
    let c = mc(hex('#efe2c8'), hex('#c98d5b'), sstep(0.25, 0.75, band));
    c = mc(c, hex('#8d5a3a'), sstep(0.62, 0.95, band) * 0.7);
    c = mc(c, hex('#fff6e4'), sstep(0.7, 0.95, n2) * 0.35 * (1 - band));
    // the great red spot with a swirl round it
    const gl = -0.33, dl = Math.atan2(Math.sin(lon - 1.2), Math.cos(lon - 1.2)), ex = (dl * Math.cos(lat)) / 0.24, ey = (lat - gl) / 0.115, r = Math.hypot(ex, ey);
    if (r < 1.5) { const spot = 1 - sstep(0.75, 1, r), ring = sstep(1.0, 1.15, r) * (1 - sstep(1.15, 1.5, r)); c = mc(c, hex('#f0e3cc'), ring * 0.55); c = mc(c, mc(hex('#b24d2c'), hex('#d57a4e'), fbm(px * 9, py * 9, pz * 9, 2)), spot); }
    return [c[0], c[1], c[2], 0];
  }
  if (kind === 'mercury') {
    const base = fbm(px * 3, py * 3, pz * 3, 4), sh = craters(px, py, pz, 5, 1) * 0.8 + craters(px, py, pz, 12, 7) * 0.6;
    const g = mix(0.46, 0.66, base) + sh * 0.2, tint = fbm(px * 1.6 + 3, py * 1.6, pz * 1.6, 3);
    return [cl(g * 255 * mix(1.0, 1.05, tint), 0, 255), cl(g * 255 * mix(0.97, 0.99, tint), 0, 255), cl(g * 255 * mix(0.94, 0.9, tint), 0, 255), 0];
  }
  // clouds: soft bands that wrap the planet, swirled by noise; alpha only
  const w = fbm(px * 3 + 2, py * 3, pz * 3, 3) - 0.5, n = fbm(px * 3.2 + w * 1.4, py * 7 + w * 1.2, pz * 3.2 - w * 1.4, 5);
  const band = 0.5 + 0.5 * Math.sin(py * 9 + w * 4), a = sstep(0.42 - 0.08 * band, 0.7, n * (0.8 + 0.3 * band));
  return [255, 255, 255, cl(a * 235, 0, 255)];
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
