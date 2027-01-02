// Mask A clean-up (after the regularise step, before the albedo clean): drop the recolour classes that leak where they do not belong - robe / trim on the hands, any class on the boot soles, boot class above y 0.16, and robe / trim texels whose albedo colour is far from the class median (dark trousers, white chest fur, hands painted pink).
//   node a3d-mask-clean.mjs <unskinned glb> <mask dir> <name e.g. dogA>
import { createRequire } from 'node:module'; import { join } from 'node:path'; import { copyFileSync, existsSync } from 'node:fs'; import { buildAtlas } from './a3d-atlas.mjs'; import { makeExcl } from './a3d-excl.mjs';
const sharp = createRequire(join(process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools', 'x.js'))('sharp'); const [glb, md, nm] = process.argv.slice(2);
const A = await buildAtlas(glb); const W = A.W; const X = makeExcl(nm); const p = `${md}/${nm}.maskA.png`; const pre = p.replace('.png', '.preClean.png'); if (!existsSync(pre)) copyFileSync(p, pre);
const mi = sharp(pre); const meta = await mi.metadata(); const MW = meta.width, ch = meta.channels; const raw = await mi.raw().toBuffer(); const f = W / MW;
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lab = (r, g, b) => { const R = lin(r), G = lin(g), B = lin(b); const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
const cls = new Uint8Array(MW * MW), col = new Float32Array(MW * MW * 3), pos = new Float32Array(MW * MW * 3), has = new Uint8Array(MW * MW);
for (let y = 0; y < MW; y++) for (let x = 0; x < MW; x++) { const i = y * MW + x, q = i * ch; cls[i] = raw[q + 1] >= 140 ? 2 : raw[q + 2] >= 140 ? 3 : raw[q] >= 140 ? 1 : 0; let n = 0, r = 0, g = 0, b = 0, px = 0, py = 0, pz = 0; for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) { const o = (y * f + dy) * W + x * f + dx; if (!A.cover[o]) continue; n++; r += A.TD[o * 3]; g += A.TD[o * 3 + 1]; b += A.TD[o * 3 + 2]; px += A.POS[o * 3]; py += A.POS[o * 3 + 1]; pz += A.POS[o * 3 + 2]; } if (n) { has[i] = 1; const l = lab(r / n, g / n, b / n); col.set(l, i * 3); pos.set([px / n, py / n, pz / n], i * 3); } }
const med = (a) => { a.sort((x, y) => x - y); return a[a.length >> 1] ?? 0; }; const ref = {}; for (const k of [1, 2]) { const L = [], a = [], b = []; for (let i = 0; i < MW * MW; i++) if (cls[i] === k && has[i]) { L.push(col[i * 3]); a.push(col[i * 3 + 1]); b.push(col[i * 3 + 2]); } ref[k] = [med(L), med(a), med(b)]; }
let nh = 0, ns = 0, nc = 0, nb = 0; const clear = (i) => { raw[i * ch] = raw[i * ch + 1] = raw[i * ch + 2] = 0; };
const TL = +(process.env.CLS_DL ?? 0.27), TC = +(process.env.CLS_DC ?? 0.11);
for (let i = 0; i < MW * MW; i++) { if (!cls[i] || !has[i]) continue; const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  if (X.sole(y)) { clear(i); ns++; continue; }
  if ((cls[i] === 1 || cls[i] === 2) && (X.hand(x, y, z) || X.tail(x, y, z))) { clear(i); nh++; continue; }
  if (cls[i] === 3 && y > 0.16) { clear(i); nb++; continue; }
  if (cls[i] === 1 || cls[i] === 2) { const r = ref[cls[i]]; const dL = Math.abs(col[i * 3] - r[0]), dc = Math.hypot(col[i * 3 + 1] - r[1], col[i * 3 + 2] - r[2]); if ((cls[i] === 1 && (dL > TL || dc > TC)) || (cls[i] === 2 && dL > 0.4)) { clear(i); nc++; } } }
await sharp(raw, { raw: { width: MW, height: MW, channels: ch } }).png().toFile(p); console.log(nm, 'mask A clean: hand', nh, 'sole', ns, 'boot>0.16', nb, 'colour-inconsistent', nc);
