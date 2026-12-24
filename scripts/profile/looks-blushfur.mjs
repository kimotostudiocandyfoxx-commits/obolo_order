// What colour does the cheek (blush region 7) turn into when the blush is switched off? = the fur around it.
//   M3D_TOOLS=<dir with sharp> node scripts/profile/looks-blushfur.mjs  -> per animal { region, L, C, h }: dominant region of the ring around the blush (dilated 6..28 px, outlines / dark pixels left out, lighter ~55% of the unrecoloured fur only);
//   'fixed' (0) = the unrecoloured fur: L/C/h = mean of the ring pixels of that region; any other region = that region's palette tint is used at runtime (L/C/h = its source mean here, for reference).
// The numbers are stored per animal in apps/web/lib/profile/looks.json (anchors.<animal>.blushFur).
import { ANIMALS, loadAnimal } from './io.mjs';
import { REGION_NAMES, rgbToOklab } from './recolour-core.mjs';

export async function blushFur(animal) {
  const { w, h, rgba, labels } = await loadAnimal(animal);
  let x0 = w, x1 = 0, y0 = h, y1 = 0; const isB = (p) => labels[p] === 7;
  for (let p = 0; p < w * h; p++) if (isB(p)) { const x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0) return null;
  const R = 28, r0 = 6; const near = new Uint8Array(w * h); // distance class via box scan (cheap: blush bbox only)
  const bx0 = Math.max(0, x0 - R), bx1 = Math.min(w - 1, x1 + R), by0 = Math.max(0, y0 - R), by1 = Math.min(h - 1, y1 + R);
  const bl = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isB(y * w + x)) bl.push(x, y);
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
    const p = y * w + x; if (isB(p)) continue; let dmin = 1e9;
    for (let i = 0; i < bl.length; i += 3) { const d = Math.hypot(bl[i] - x, bl[i + 1] - y); if (d < dmin) dmin = d; }
    if (dmin >= r0 && dmin <= R) near[p] = 1;
  }
  const cnt = {}, acc = {}; const Ls = [];
  for (let p = 0; p < w * h; p++) if (near[p] && labels[p] === 0) Ls.push(rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2])[0]);
  Ls.sort((p, q) => p - q); const Lmed = Ls[Math.floor(Ls.length * 0.45)]; // only the lighter ~55% of the ring: the muzzle / cheek fur, not the darker fur on the way up to the lens
  for (let p = 0; p < w * h; p++) { if (!near[p]) continue; const [L, a, b] = rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]); if (L < 0.5 || (labels[p] === 0 && L < Lmed)) continue; const k = labels[p];
    cnt[k] = (cnt[k] ?? 0) + 1; const s = (acc[k] ??= { L: 0, x: 0, y: 0, C: 0, n: 0 }); s.L += L; s.x += a; s.y += b; s.C += Math.hypot(a, b); s.n++; }
  const top = Object.entries(cnt).sort((p, q) => q[1] - p[1]); const k = Number(top[0][0]); const s = acc[k];
  return { region: REGION_NAMES[k], L: +(s.L / s.n).toFixed(4), C: +(s.C / s.n).toFixed(4), h: +((((Math.atan2(s.y, s.x) * 180) / Math.PI) + 360) % 360).toFixed(1), share: Object.fromEntries(top.map(([kk, n]) => [REGION_NAMES[kk], +(n / near.reduce((q, v) => q + v, 0)).toFixed(3)])) };
}
if (import.meta.url === `file://${process.argv[1]}`) { const out = {}; for (const a of ANIMALS) out[a] = await blushFur(a); console.log(JSON.stringify(out, null, 1)); }
