// Offline per-colour texture bake of the figure body (stage 3B round 4, bake-off B): node scripts/head3d/bake-colours.mjs <body-fig.glb (cleaned)> <prefix of masks (.mask.png, .protect.png)> <outDir> <colour:style,...> [--masks=same|colour]
// Same recolour maths as the shader (robe3d.ts robeTexel, esbuild-bundled), run per texel on the CPU: the result is a plain texture with no runtime masks. --masks=colour adds a colour-range
// coat rule (every reddish texel outside the protected skin is coat), which removes the specks / halos the connected-component mask rules leave.
import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { writeFileSync, mkdirSync } from 'node:fs';
const req = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/x.js`);
const { NodeIO } = req('@gltf-transform/core'); const { ALL_EXTENSIONS } = req('@gltf-transform/extensions'); const sharp = req('sharp');
const [glb, pre, outDir, list, ...rest] = process.argv.slice(2); const MODE = (rest.find((a) => a.startsWith('--masks=')) || '--masks=same').slice(8);
mkdirSync(outDir, { recursive: true });
const TOOLS = process.env.TOOLS || '/tmp/claude-0/h3-tools';
execFileSync(`${TOOLS}/node_modules/.bin/esbuild`, [`${process.cwd()}/apps/web/lib/memberColor/robe3d.ts`, '--bundle', '--format=esm', `--outfile=${outDir}/robe3d.mjs`, '--log-level=warning', `--alias:@=${process.cwd()}/apps/web`]);
const { robeVec, robeTexel } = await import(`${outDir}/robe3d.mjs`);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(glb);
const tex = doc.getRoot().listTextures()[0];
const { data: px, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, N = W * H;
const mk = (await sharp(`${pre}.mask.png`).ensureAlpha().resize(W, H, { fit: 'fill' }).raw().toBuffer()), pr = await sharp(`${pre}.protect.png`).resize(W, H, { fit: 'fill' }).raw().toBuffer();
const LIN = new Float64Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const SRGB = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hueOf = (rgb) => { const l = Math.cbrt(0.4122214708 * rgb[0] + 0.5363325363 * rgb[1] + 0.0514459929 * rgb[2]), m = Math.cbrt(0.2119034982 * rgb[0] + 0.6806995451 * rgb[1] + 0.1073969566 * rgb[2]), s = Math.cbrt(0.0883024619 * rgb[0] + 0.2817188376 * rgb[1] + 0.6299787005 * rgb[2]); const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s; return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 }; };
const angDist = (h, c) => Math.abs((((h - c + 180) % 360) + 360) % 360 - 180);
for (const cs of list.split(',')) {
  const [colour, style] = cs.split(':'); const v = robeVec(colour, style); const out = Buffer.from(px);
  for (let o = 0; o < N; o++) {
    const rgb = [LIN[px[o * 4]], LIN[px[o * 4 + 1]], LIN[px[o * 4 + 2]]];
    let coat = mk[o * 4] / 255, trim = mk[o * 4 + 1] / 255; const gem = mk[o * 4 + 2] / 255, tas = mk[o * 4 + 3] / 255, protect = pr[o] / 255;
    if (MODE === 'colour') { const q = hueOf(rgb); const red = (1 - ss(10, 22, angDist(q.h, 29))) * ss(0.05, 0.085, q.C) * (q.L < 0.8 ? 1 : 0); coat = Math.max(coat, red * (1 - trim)); }
    coat *= 1 - protect; trim *= 1 - protect;
    const r = robeTexel(rgb, { coat, trim, gem, tas }, 0, v);
    out[o * 4] = SRGB(r[0]); out[o * 4 + 1] = SRGB(r[1]); out[o * 4 + 2] = SRGB(r[2]);
  }
  tex.setImage(await sharp(out, { raw: { width: W, height: H, channels: 4 } }).removeAlpha().webp({ quality: 90 }).toBuffer()).setMimeType('image/webp');
  writeFileSync(`${outDir}/body-${colour}-${style}.glb`, Buffer.from(await io.writeBinary(doc)));
  console.log('baked', cs, MODE);
}
