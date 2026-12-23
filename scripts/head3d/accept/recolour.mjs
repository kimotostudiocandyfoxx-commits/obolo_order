// node scripts/head3d/accept/recolour.mjs <figure webp 512x768> <3d render dir> <id> <outDir> : the 2D recolour (robeMasks.ts + recolourPixels) of the figure for 8 colours x 2 styles, a grid
// against the 3D renders <dir>/<id>.<colour>.<style>.png, and the per-region colour difference (OKLab dE x 100, means over the region masks of the PLAIN 3D render and of the 2D figure)
import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const TOOLS = process.env.TOOLS || '/tmp/claude-0/h3-tools'; const sharp = createRequire('/tmp/claude-0/m3d-tools/x.js')('sharp');
const [fig, rdir, id, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const entry = `${out}/entry.ts`;
writeFileSync(entry, `export { robeMasksFromPixels } from '${process.cwd()}/apps/web/lib/memberColor/robeMasks'; export { recolourPixels, rgbToOklab } from '${process.cwd()}/apps/web/lib/memberColor/robeRecolour';`);
execFileSync(`${TOOLS}/node_modules/.bin/esbuild`, [entry, '--bundle', '--format=esm', `--outfile=${out}/rc.mjs`, '--log-level=warning', `--alias:@=${process.cwd()}/apps/web`]);
const { robeMasksFromPixels, recolourPixels, rgbToOklab } = await import(`${out}/rc.mjs`);
const COLORS = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'], STYLES = ['whitish', 'full'];
const load = async (f) => { const { data } = await sharp(f).ensureAlpha().resize(512, 768, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true }); return new Uint8ClampedArray(data); };
const fig2 = await load(readFileSync(fig)); const m2 = robeMasksFromPixels(fig2);
const plain = await load(`${rdir}/${id}.png`);
// the 3D region masks as the camera sees them (mask-view renders: dbg1 = coat, trim, gem; dbg2 = tassels + cords)
const d1 = await load(`${rdir}/${id}.dbg1.png`), d2 = await load(`${rdir}/${id}.dbg2.png`); const m3 = { coat: new Uint8Array(512 * 768), trim: new Uint8Array(512 * 768), gem: new Uint8Array(512 * 768), tas: new Uint8Array(512 * 768) }; for (let i = 0; i < 512 * 768; i++) { if (d1[i * 4 + 3] < 200) continue; m3.coat[i] = d1[i * 4]; m3.trim[i] = d1[i * 4 + 1]; m3.gem[i] = d1[i * 4 + 2]; m3.tas[i] = d2[i * 4]; }
const mean = (rgba, m, key) => { let s = [0, 0, 0], w = 0; const lab = [0, 0, 0]; for (let i = 0; i < 512 * 768; i++) { const k = m[key][i] / 255; if (k < 0.5) continue; rgbToOklab(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], lab); s[0] += lab[0] * k; s[1] += lab[1] * k; s[2] += lab[2] * k; w += k; } return w ? s.map((x) => x / w) : null; };
const dE = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100 : null);
const rows = []; const tiles = [];
// skin-like pixels of the plain render (hands, face, neck) below the face: must not change
const skin = []; { const lab = [0, 0, 0]; for (let i = 0; i < 512 * 768; i++) { if (plain[i * 4 + 3] < 200) continue; rgbToOklab(plain[i * 4], plain[i * 4 + 1], plain[i * 4 + 2], lab); const C = Math.hypot(lab[1], lab[2]), H = ((Math.atan2(lab[2], lab[1]) * 180) / Math.PI + 360) % 360, y = Math.floor(i / 512); if (y > 330 && y < 520 && lab[0] > 0.45 && lab[0] < 0.78 && C > 0.05 && C < 0.1 && H > 38 && H < 75 && !(m3 && (m3.coat[i] > 40 || m3.trim[i] > 40))) skin.push(i); } }
for (const c of COLORS) for (const st of STYLES) {
  const a = Uint8ClampedArray.from(fig2); recolourPixels(a, m2, c, st);
  const b = await load(`${rdir}/${id}.${c}.${st}.png`);
  const r = { colour: c, style: st };
  for (const k of ['coat', 'trim', 'gem', 'tas']) r[k] = +(dE(mean(a, m2, k), mean(b, m3, k)) ?? NaN).toFixed(1);
  let sd = 0; for (const i of skin) { const l1 = rgbToOklab(plain[i * 4], plain[i * 4 + 1], plain[i * 4 + 2], [0, 0, 0]), l2 = rgbToOklab(b[i * 4], b[i * 4 + 1], b[i * 4 + 2], [0, 0, 0]); sd += Math.hypot(l1[0] - l2[0], l1[1] - l2[1], l1[2] - l2[2]); } r.skinDE = +((sd / Math.max(1, skin.length)) * 100).toFixed(2); r.skinPx = skin.length;
  rows.push(r);
  const crop = async (buf) => sharp(Buffer.from(buf), { raw: { width: 512, height: 768, channels: 4 } }).extract({ left: 60, top: 200, width: 392, height: 330 }).composite([]).flatten({ background: '#ebe6d7' }).png().toBuffer();
  tiles.push(await crop(a), await crop(b));
}
console.table(rows); writeFileSync(`${out}/${id}.regions.json`, JSON.stringify(rows));
const tw = 392, th = 330, cols = 4; // pairs (2D | 3D) x 4 per row
const comp = tiles.map((t, k) => ({ input: t, left: (k % (cols * 2)) * tw, top: Math.floor(k / (cols * 2)) * th }));
await sharp({ create: { width: tw * cols * 2, height: th * Math.ceil(tiles.length / (cols * 2)), channels: 3, background: '#ebe6d7' } }).composite(comp).resize({ width: 2400 }).jpeg({ quality: 85 }).toFile(`${out}/${id}.grid.jpg`);
