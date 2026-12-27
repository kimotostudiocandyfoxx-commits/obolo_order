// HUMAN 3D QA: render the 2D parts compositor (scripts/profile/hparts-compose.mjs) for the same specs as the 3D sheets.
//   node scripts/profileart/h3d-cmp2d.mjs <outdir> <par|vis>      env: M3D_TOOLS (sharp)
// par: 20 base-only specs (12 skin tones with the sakura robe, 8 robe colours on tone 5), unwarped head, no glasses, no hair / ears  ->  <outdir>/2d-<name>.png + specs.json (3D spec list in the same order) + list.txt
// vis: 6 full specs (hair / beard / cover / ears / contour / look) for the 2D | 3D contact sheet
import { mkdirSync, writeFileSync } from 'node:fs';
import { makeComposer, makeHumanComposer } from '../profile/hparts-compose.mjs';
const [out, kind = 'par'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const S3 = (o = {}) => ({ skin: 3, hair: null, beard: null, cover: null, ears: null, contour: 'round', color: 'sakura', look: null, ...o });
const specs = [], names = [];
if (kind === 'par') {
  for (let i = 0; i < 12; i++) { specs.push(S3({ skin: i })); names.push(`s${i}`); }
  for (const c of ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri']) { specs.push(S3({ skin: 5, color: c })); names.push(`c-${c}`); }
} else {
  const v = [S3({ skin: 4, hair: { id: 'short', c: 2 }, ears: 'dog', look: 'normal' }), S3({ skin: 2, hair: { id: 'long', c: 1 }, ears: 'cat', look: 'soft', color: 'sky' }), S3({ skin: 8, hair: { id: 'curls', c: 0 }, beard: { id: 'goatee', c: 'same' }, ears: 'rabbit', look: 'bold', color: 'wakaba' }), S3({ skin: 6, cover: { id: 'hijab', c: 'robe' }, ears: 'deer', look: 'normal', color: 'fuji' }), S3({ skin: 1, hair: { id: 'bun', c: 3 }, ears: 'sheep', look: 'soft', contour: 'wide', color: 'coral' }), S3({ skin: 10, cover: { id: 'turban', c: 4 }, beard: { id: 'full', c: 'same' }, ears: 'koala', look: 'bold', contour: 'slim', color: 'ruri' })];
  v.forEach((s, i) => { specs.push(s); names.push(`v${i}`); });
}
const to2d = (s) => ({ skin: s.skin, robe: s.color, ears: s.ears, look: s.look ?? undefined, contour: kind === 'par' ? undefined : s.contour, hair: s.hair ? { id: `hair-${s.hair.id}`, c: s.hair.c } : null, beard: s.beard ? { id: `beard-${s.beard.id}`, c: s.beard.c } : null, cover: s.cover ? { id: s.cover.id, c: s.cover.c } : null });
const C = kind === 'par' ? await makeComposer('design/concepts/moon/human-parts', '.') : await makeHumanComposer('design/concepts/moon/human-parts', '.');
const sharp = (await import('../profile/hparts-lib.mjs')).sharp;
for (const [i, s] of specs.entries()) { const png = await C.compose(to2d(s), kind === 'par' ? { only: 'base', noGlasses: true, bg: { r: 255, g: 0, b: 255, alpha: 1 } } : { bg: { r: 243, g: 236, b: 217, alpha: 1 } }); await sharp(png).toFile(`${out}/2d-${names[i]}.png`); }
writeFileSync(`${out}/specs.json`, JSON.stringify(specs)); writeFileSync(`${out}/list.txt`, names.join('\n') + '\n'); console.log('2D rendered', names.length);
