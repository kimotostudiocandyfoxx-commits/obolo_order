// hair_simplify.mjs <hull.json> <out.json> <targetTris> : quadric simplification (meshoptimizer) of the hull; keeps boundary; writes {pos, idx} with 4 decimals.   env H3D_TOOLS (node_modules/meshoptimizer)
import { createRequire } from 'node:module'; import { readFileSync, writeFileSync } from 'node:fs';
const T = process.env.H3D_TOOLS || '/tmp/claude-0/a3d-tools'; const { MeshoptSimplifier } = createRequire(`${T}/`)('meshoptimizer');
const [inp, out, target = '2600'] = process.argv.slice(2); const j = JSON.parse(readFileSync(inp, 'utf8'));
await MeshoptSimplifier.ready;
const pos = new Float32Array(j.pos), idx = new Uint32Array(j.idx);
let [dst, err] = MeshoptSimplifier.simplify(idx, pos, 3, Number(target) * 3, 0.02, ['LockBorder'].slice(0, 0));
// compact the vertex set
const map = new Map(), P = []; const I = [];
for (const i of dst) { if (!map.has(i)) { map.set(i, P.length / 3); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } I.push(map.get(i)); }
writeFileSync(out, JSON.stringify({ pos: P.map((v) => +v.toFixed(4)), idx: I, stats: { verts: P.length / 3, tris: I.length / 3, error: err, from: j.idx.length / 3 } }));
console.log('tris', j.idx.length / 3, '->', I.length / 3, 'verts', P.length / 3, 'err', err.toFixed(4));
