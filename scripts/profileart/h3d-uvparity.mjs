// HUMAN 3D QA: robe / trim / boot parity in UV space. The recoloured albedo atlas (harness uvdump, the real shader) is averaged with the region masks (mask weight = texel weight) and compared with
// (a) the 2D compositor's recoloured region mean (2D region map, whole region), (b) the palette tint the region is meant to reach (OKLab of {L, C, h}).  dE x 100.
//   node scripts/profileart/h3d-uvparity.mjs <dir 2d> <dir uv dumps> <public/human3d dir>      env: M3D_TOOLS
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { rgbToOklab } from '../profile/recolour-core.mjs';
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp');
const [d2, du, pub] = process.argv.slice(2); const names = readFileSync(`${d2}/list.txt`, 'utf8').trim().split('\n').filter((n) => n.startsWith('c-') || n === 's5');
const pal = JSON.parse(readFileSync('apps/web/lib/profile/palettes.json', 'utf8')).colours;
const raw = async (f) => sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const mk = {}; for (const k of ['A', 'B']) { const r = await raw(`${pub}/human.mask${k}.png`); mk[k] = r.data; }
const N = 512; const lab2d = (await raw('design/concepts/moon/human-parts/base.region.png')).data; const L2 = new Uint8Array(1024 * 1536); for (let i = 0; i < L2.length; i++) L2[i] = Math.round(lab2d[i * 3] / 16);
const tl = (t) => { const a = t.C * Math.cos((t.h * Math.PI) / 180), b = t.C * Math.sin((t.h * Math.PI) / 180); return [t.L, a, b]; };
const out = {};
for (const n of names) {
  const colour = n === 's5' ? 'sakura' : n.slice(2); const uv = (await raw(`${du}/uv-${n}.png`)).data, a2 = (await raw(`${d2}/2d-${n}.png`)).data; out[n] = {};
  for (const [g, ch, ids, key] of [['robe', 0, [1, 12], 'A'], ['trim', 1, [11], 'A'], ['boot', 2, [3], 'A']]) {
    let sw = 0; const s3 = [0, 0, 0]; for (let y = 0; y < 1024; y++) for (let x = 0; x < 1024; x++) { const w = mk[key][((y >> 1) * N + (x >> 1)) * 3 + ch] / 255; if (w < 0.5) continue; const q = rgbToOklab(uv[(y * 1024 + x) * 3], uv[(y * 1024 + x) * 3 + 1], uv[(y * 1024 + x) * 3 + 2]); for (let k = 0; k < 3; k++) s3[k] += q[k]; sw++; }
    const s2 = [0, 0, 0]; let c2 = 0; for (let i = 0; i < L2.length; i++) { if (!ids.includes(L2[i])) continue; const q = rgbToOklab(a2[i * 3], a2[i * 3 + 1], a2[i * 3 + 2]); for (let k = 0; k < 3; k++) s2[k] += q[k]; c2++; }
    const m3 = s3.map((v) => v / sw), m2 = s2.map((v) => v / c2), tt = tl(pal[colour].tints[g]); const de = (u, v) => +(100 * Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2])).toFixed(2);
    out[n][g] = { vs2D: de(m3, m2), vsTint: de(m3, tt), vs2DtoTint: de(m2, tt), texels3D: sw };
  }
}
console.log(JSON.stringify(out));
const mean = (g, k) => +(names.reduce((s, n) => s + out[n][g][k], 0) / names.length).toFixed(2);
for (const g of ['robe', 'trim', 'boot']) console.log(g, 'mean over', names.length, 'colours: 3D vs 2D', mean(g, 'vs2D'), '| 3D vs tint', mean(g, 'vsTint'), '| 2D vs tint', mean(g, 'vs2DtoTint'));
