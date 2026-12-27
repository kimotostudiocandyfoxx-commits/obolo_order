// overview: several animals x situations on one bake (3 columns).  node hparts-r4-earover.mjs <bake dir> <out.jpg> <animals> <sits>
import { makeComposer } from './hparts-compose.mjs'; import { situations, tile, sheet } from './hparts-r4-lib.mjs';
const [dir, out, an, sits] = process.argv.slice(2); const C = await makeComposer(dir, '.'); const S = situations(C.catalog).filter((s) => sits.split(',').includes(s.key)); const tiles = []; let k = 0;
for (const a of an.split(',')) for (const s of S) tiles.push(await tile(C, { skin: [2, 4, 6, 8, 10, 1, 5, 9][k++ % 8], robe: 'sky', ears: a, ...s.spec }, `${a} ${s.key}`));
console.log(await sheet(tiles, out, S.length));
