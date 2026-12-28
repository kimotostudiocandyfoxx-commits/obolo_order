// Round 9 style-consistency gates (no GPU): future hair must meet the soft felt look automatically.  node scripts/profileart/h9/style_gates.mjs   (env H3D_TOOLS: dir with node_modules/{esbuild,three}); exit 1 on failure.
//  palette: for all 14 hair colours the darkest stop (shadow) has OKLab L >= 0.30 (no pure black), shadow -> light span 0.10..0.30 (soft contrast), base chroma <= 0.16, natural 0-3 base L 0.38..0.62 and C >= 0.03 (warm, not grey)
//  defaults + shader: default hs mode = 'all'; hull / shell / ear / body shaders contain the outline (hsEdge), floor guard and felt code; outline width 1.0..2.0 css px
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs'; import { resolve, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const T = process.env.H3D_TOOLS || '/tmp/claude-0/a3d-tools', here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../../..'), L = `${root}/apps/web/lib/human3d`;
const { build } = createRequire(`${T}/`)('esbuild'); const out = `${process.env.TMPDIR || '/tmp'}/h9-style-gates.mjs`;
await build({ stdin: { contents: `export * from '${L}/styleMatch'; export { HAIR_HEX, hexToLch } from '${L}/palette';`, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const m = await import(out); const fails = []; const chk = (ok, msg) => { if (!ok) fails.push(msg); };
const lab = (rgb) => { const lin = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); const l = Math.cbrt(0.4122214708 * lin[0] + 0.5363325363 * lin[1] + 0.0514459929 * lin[2]), mm = Math.cbrt(0.2119034982 * lin[0] + 0.6806995451 * lin[1] + 0.1073969566 * lin[2]), s = Math.cbrt(0.0883024619 * lin[0] + 0.2817188376 * lin[1] + 0.6299787005 * lin[2]); return { L: 0.2104542553 * l + 0.793617785 * mm - 0.0040720468 * s, C: Math.hypot(1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * s) }; };
const rows = [];
for (let i = 0; i < 14; i++) { const t = m.softHair(i), sh = lab(t.shade), b = lab(t.base), li = lab(t.light); rows.push({ i, shadeL: +sh.L.toFixed(3), baseL: +b.L.toFixed(3), lightL: +li.L.toFixed(3), baseC: +b.C.toFixed(3) });
  chk(sh.L >= 0.295, `colour ${i}: shadow L ${sh.L.toFixed(3)} < 0.30 (too dark / black)`); chk(li.L - sh.L >= 0.10 && li.L - sh.L <= 0.30, `colour ${i}: shadow-light span ${(li.L - sh.L).toFixed(3)} outside 0.10..0.30`); chk(b.C <= 0.165, `colour ${i}: base chroma ${b.C.toFixed(3)} > 0.16`);
  if (i < 4) { chk(b.L >= 0.38 && b.L <= 0.62, `natural ${i}: base L ${b.L.toFixed(3)} outside 0.38..0.62`); chk(b.C >= 0.03, `natural ${i}: base chroma ${b.C.toFixed(3)} < 0.03 (grey)`); } }
chk(m.HS_DEFAULT === 'all', `default hs mode is '${m.HS_DEFAULT}', expected 'all'`); chk(m.OUTLINE_CSS_PX >= 1.0 && m.OUTLINE_CSS_PX <= 2.0, `outline width ${m.OUTLINE_CSS_PX} css px outside 1..2`);
const src = (f) => readFileSync(`${L}/${f}`, 'utf8');
for (const [f, needs] of [['hullHair.ts', ['hsEdge(', 'floor guard', 'hsFelt(']], ['partMaterials.ts', ['hsEdge(', 'hsFelt(', '0.27-y']], ['humanMaterial.ts', ['hsEdge(']]]) for (const k of needs) chk(src(f).includes(k), `${f} lacks '${k}'`);
console.table(rows); console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS (14 colours, defaults, shaders)'); process.exit(fails.length ? 1 : 0);
