// Skin tone kept from the painted head to the chibi views (deep-skin check 2026-12-19: the chibi step drifted the deepest
// skins lighter and more orange, painted → chibi C* +7, hue +7-8° on d01 / d04). Free and local: the chibi's own skin
// colour (refFrom, CIE Lab) is moved to the painted head's (refTo) on the pixels close to it (full within ΔE 12, fading out
// at ΔE 30: hair, eyes, lips, beard and headwear stay); the move is capped (|ΔL| 12, |Δa| / |Δb| 15). Same code as
// apps/api/src/head3d/gates.ts matchSkin.   node skinmatch.mjs in.webp out.webp L,a,b(from) L,a,b(to)
import { createRequire } from 'node:module';
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const fi = (t) => (t > 0.206893 ? t ** 3 : (t - 16 / 116) / 7.787);
export function toLab(r, g, b) {
  const R = lin(r / 255), G = lin(g / 255), B = lin(b / 255);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
export function fromLab(L, a, b) {
  const y = (L + 16) / 116, X = fi(a / 500 + y) * 0.95047, Y = fi(y), Z = fi(y - b / 200) * 1.08883;
  const R = 3.2406 * X - 1.5372 * Y - 0.4986 * Z, G = -0.9689 * X + 1.8758 * Y + 0.0415 * Z, B = 0.0557 * X - 0.204 * Y + 1.057 * Z;
  return [R, G, B].map((c) => Math.max(0, Math.min(255, Math.round(gam(Math.max(0, c)) * 255))));
}
export async function matchSkin(buf, from, to) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]].map((v, k) => Math.max(-(k ? 15 : 12), Math.min(k ? 15 : 12, v)));
  if (Math.hypot(...d) < 3) return { buf, moved: 0 };
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = Buffer.from(data);
  let moved = 0;
  for (let i = 0; i < info.width * info.height; i++) {
    if (px[i * 4 + 3] < 32) continue;
    const lab = toLab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    const e = Math.hypot(lab[0] - from[0], lab[1] - from[1], lab[2] - from[2]);
    const w = Math.max(0, Math.min(1, 1 - (e - 12) / 18));
    if (!w) continue;
    const rgb = fromLab(lab[0] + w * d[0], lab[1] + w * d[1], lab[2] + w * d[2]);
    px[i * 4] = rgb[0]; px[i * 4 + 1] = rgb[1]; px[i * 4 + 2] = rgb[2];
    moved++;
  }
  return { buf: await sharp(px, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 90, alphaQuality: 95 }).toBuffer(), moved: moved / (info.width * info.height) };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [inp, outp, a, b] = process.argv.slice(2);
  const { readFileSync, writeFileSync } = await import('node:fs');
  const r = await matchSkin(readFileSync(inp), a.split(',').map(Number), b.split(',').map(Number));
  writeFileSync(outp, r.buf);
  console.log(JSON.stringify({ moved: +r.moved.toFixed(3) }));
}
