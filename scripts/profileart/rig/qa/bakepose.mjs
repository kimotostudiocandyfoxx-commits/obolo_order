// SYNTHETIC T / A body for plumbing tests: the PUBLISHED wolf skinned into a T (or A) pose and written as an UNSKINNED glb (same uv / texture / colour), i.e. what a T-pose source mesh would look like to build.mjs.
// It carries the old rig's sleeve / shoulder damage (nothing here is a real T-pose generation): it only proves that  bake -> build.mjs (bind fit) -> render  works and shows the reverse-skinning (T -> standing) quality of the SAME mesh.
//   node qa/bakepose.mjs <animal> <T|A> <outdir> [name=<animal><T|A>syn]      env: RIG_SRC (source dir of the unskinned animal glb, default public/animal3d), M3D_TOOLS
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { loadModel, skinPose } from './cpurender.mjs'; import { writeGlb } from '../glb.mjs'; import { weld } from '../mesh.mjs';
const [an, kind, outDir, name = `${an}${kind}syn`] = process.argv.slice(2); mkdirSync(outDir, { recursive: true });
const M = await loadModel(an, 'build'); const a = kind === 'T' ? Math.PI / 2 - Math.atan2(0.035, 0.16) : 0.62; // upper-arm z rotation (rad): the standing arm hangs atan(0.035/0.16) = 12.3 deg outward, so T = 90 deg - 12.3 = 1.3555 rad (exactly horizontal: the mkfits bind arm), A = 0.62 (47.8 deg from the body, NOT the 40 deg of fits wolfA)
const pose = { upperArmL: [0, 0, a], upperArmR: [0, 0, -a] }; const { pos } = skinPose(M, pose);
const m = M.m; const n = pos.length / 3; const nor = new Float32Array(n * 3);
for (let t = 0; t < m.index.length; t += 3) { const [i, j, k] = [m.index[t], m.index[t + 1], m.index[t + 2]]; const u = [0, 1, 2].map((c) => pos[j * 3 + c] - pos[i * 3 + c]), v = [0, 1, 2].map((c) => pos[k * 3 + c] - pos[i * 3 + c]); const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [i, j, k]) for (let c = 0; c < 3; c++) nor[q * 3 + c] += f[c]; }
for (let i = 0; i < n; i++) { const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1; for (let c = 0; c < 3; c++) nor[i * 3 + c] /= l; }
const { extras, ...mat } = m.material; const keep = { ...(extras ?? {}) }; delete keep.sleevecut; // the cut bookkeeping belongs to the old rig
writeGlb(`${outDir}/${name}.glb`, { position: pos, normal: nor, uv: m.uv, index: m.index, image: m.image, imageMime: m.imageMime, material: { ...mat, ...(Object.keys(keep).length ? { extras: keep } : {}) } }, null);
const D = new URL('../../../../apps/web/public/animal3d', import.meta.url).pathname; for (const s of ['maskA', 'maskB', 'maskC', 'stats', 'looks']) { const f = `${D}/${an}.${s}.${s.startsWith('mask') ? 'png' : 'json'}`; if (existsSync(f)) copyFileSync(f, `${outDir}/${name}.${s}.${s.startsWith('mask') ? 'png' : 'json'}`); }
// plumbing twin: the same baked mesh WITH the old rig's own weights (ground truth), in <outdir>/keepw/: build = auto weights from the T mesh, keepw = the old weights, so the T -> standing maths (bind matrices) can be checked without the weight generator
mkdirSync(`${outDir}/keepw`, { recursive: true }); const { bonesOf } = await import('../skeleton.mjs');
writeGlb(`${outDir}/keepw/${name}.glb`, { position: pos, normal: nor, uv: m.uv, index: m.index, image: m.image, imageMime: m.imageMime, material: { ...mat, ...(Object.keys(keep).length ? { extras: keep } : {}) } }, { bones: bonesOf(M.fit).map((b) => ({ name: b.name, parent: b.parent, t: b.t, tip: b.tip })), joints: M.joints, weights: M.weights });
console.log(name, 'baked', n, 'verts', 'pose', JSON.stringify(pose));
