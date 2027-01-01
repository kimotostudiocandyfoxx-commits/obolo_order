// Ship the per-genre favourite cottages: raw Tripo GLB (spent-saturn-model-saturnTC<X>.json) -> apps/web/public/saturn/fav-cottage-<x>.glb + .anchors.json  (saturn-process.mjs: one mesh, one material, 1024 tex, base y=0, centred, height = HEIGHT[x] world-prop units, +z front; Tripo leaves the door on -x, so --yaw 270, checked with a 4-yaw turntable)
//   node scripts/profileart/saturn-cottage-ship.mjs A B C ...     env: M3D_TOOLS. Prints the letters to add to COTTAGE_AVAILABLE in lib/saturnplay/cottageSet.ts
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const D = 'design/concepts/moon/profile-art', OUT = 'apps/web/public/saturn', TMP = process.env.TMPDIR || '/tmp';
const HEIGHT = { a: 1.9, b: 1.9, c: 1.9, d: 1.9, e: 2.5, f: 1.9, g: 2.1, h: 1.7 }; // fav-cottage is 1.9 tall; the tall tower gets a bit more, the wide porch house a bit less
const done = [];
for (const K of process.argv.slice(2)) {
  const k = K.toLowerCase(), f = `${D}/spent-saturn-model-saturnTC${K.toUpperCase()}.json`; if (!existsSync(f)) { console.log(K, 'no model yet'); continue; }
  mkdirSync(TMP, { recursive: true }); const raw = `${TMP}/saturnTC${K}.raw.glb`; writeFileSync(raw, Buffer.from(JSON.parse(readFileSync(f, 'utf8')).glb_base64, 'base64'));
  const out = `${OUT}/fav-cottage-${k}.glb`; const line = execFileSync('node', ['scripts/profileart/saturn-process.mjs', raw, out, '--tris', '2500', '--scale', String(HEIGHT[k]), '--yaw', '270'], { encoding: 'utf8' }).trim().split('\n').pop(); const r = JSON.parse(line);
  const size = r.size.map((v) => +v.toFixed(3));
  writeFileSync(`${OUT}/fav-cottage-${k}.anchors.json`, JSON.stringify({ version: 1, unit: `1.0 = one rider figure height; cottage ${k.toUpperCase()} (saturnTC${K.toUpperCase()}) is ${HEIGHT[k]} tall`, front: '+z', size, door: { pos: [0, 0.05, +(size[2] * 0.3).toFixed(2)], width: 0.45, height: 0.6 }, pivot: 'centre of the body on y=0', budget: { tris: r.tris, draws: 1 } }, null, 1) + '\n');
  console.log(K, r.tris, 'tris', r.bytes, 'bytes', JSON.stringify(size)); done.push(k);
}
console.log('COTTAGE_AVAILABLE +=', JSON.stringify(done));
