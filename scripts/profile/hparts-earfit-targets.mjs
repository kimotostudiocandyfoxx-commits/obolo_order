// dump the ear root targets (before the fit table's dx / dy / rot) for all animals x head situations -> JSON for hparts-earfit.py.  node hparts-earfit-targets.mjs <human-parts dir> <out.json> [ears dir]
import { writeFileSync } from 'node:fs';
import { makeComposer, EARS } from './hparts-compose.mjs';
const [dir, out, earsDir] = process.argv.slice(2); const C = await makeComposer(dir, '.', earsDir ? { earsDir } : {});
const cat = JSON.parse((await import('node:fs')).readFileSync(`${dir}/catalog.json`, 'utf8')); const V0 = { bald: {}, short: { hair: { id: 'hair-short', c: 1 } }, long: { hair: { id: 'hair-long', c: 3 } }, curls: { hair: { id: 'hair-curls', c: 0 } }, braids: { hair: { id: 'hair-braids', c: 5 } }, hijab: { cover: { id: 'hijab', c: 2 } }, turban: { cover: { id: 'turban', c: 4 } } };
const V = { bald: {} }; for (const [id, p] of Object.entries(cat.parts)) { const k = id.replace(/^(hair|cover)-/, ''); if (p.slot === 'hair') V[k] = { hair: { id, c: 1 } }; else if (p.slot === 'cover') V[k] = { cover: { id, c: 2 } }; }
const res = {}; for (const e of EARS) for (const [vn, v] of Object.entries(V)) res[`${e}.${vn}`] = await C.earTargets({ skin: 4, robe: 'sky', ears: e, ...v });
writeFileSync(out, JSON.stringify(res)); console.log('ok', Object.keys(res).length);
