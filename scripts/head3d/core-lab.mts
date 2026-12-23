// Stage 3B lab: runs the REAL core adapters (RunwareHead3dModeller + GltfTransformDeriver + the fit) on SYNTHETIC figures, exactly as the core job does.
// Dispatch-only (head3d-e2e.yml, script=core). The Runware key is the GitHub secret, never printed.
//   tsx scripts/head3d/core-lab.mts <dir>   <dir>/people.json = { people: [{ id, ears, figure }] }   env: RUNWARE_API_KEY, M3D_TOOLS (sharp, gltf-transform), HEAD3D_LIBS_DIR, ONLY, DRY, MAX_YEN
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { GltfTransformDeriver, loadDeriveLibs } from '../../apps/core/src/head3d/derive.ts';
import { analyseHead } from '../../apps/core/src/head3d/fit.ts';
import { sharpOps } from '../../apps/core/src/head3d/imageOps.ts';
import { RunwareHead3dModeller } from '../../apps/core/src/head3d/runware.ts';

const DIR = process.argv[2];
const DRY = process.env.DRY === '1';
const MAX = Number(process.env.MAX_YEN || 130);
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const cfg = JSON.parse(readFileSync(`${DIR}/people.json`, 'utf8'));
const OUT = `${DIR}/out`;
mkdirSync(OUT, { recursive: true });
const log = (s: string) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} core-lab ${s}\n`); console.log(s); };
const sharp = createRequire(`${process.env.M3D_TOOLS}/x.js`)('sharp');
const ops = sharpOps(sharp);
const libs = await loadDeriveLibs(process.env.HEAD3D_LIBS_DIR);
if (!libs) throw new Error('derive libraries not found');
const deriver = await GltfTransformDeriver.create({}, libs);
const people = cfg.people.filter((p: { id: string }) => !ONLY.length || ONLY.includes(p.id));
log(`${people.length} people, dry=${DRY}, estimate ¥${(people.length * 62).toFixed(0)}, cap ¥${MAX}; derive libs ok`);
if (DRY) process.exit(0);
if (people.length * 62 > MAX * 1.2) throw new Error('estimate over the cap');
const modeller = new RunwareHead3dModeller({ apiKey: process.env.RUNWARE_API_KEY!, ops, yenPerUsd: 155, userCapYen: 120 });
let total = 0;
for (const p of people) {
  const dir = `${OUT}/${p.id}/core`;
  mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  try {
    const r = await modeller.model({ figure: readFileSync(p.figure), earsId: p.ears });
    const t1 = Date.now();
    const t = await deriver.derive(r.rawGlb);
    const t2 = Date.now();
    const front = await ops.rgba(r.frontView, 1024), fig = await ops.rgba(readFileSync(p.figure), 1024);
    const a = analyseHead(front, fig, t.chin);
    for (const k of ['r', 'm', 's'] as const) writeFileSync(`${dir}/${k}.glb`, t[k]);
    writeFileSync(`${dir}/front.webp`, r.frontView);
    writeFileSync(`${dir}/card.webp`, await ops.card(r.frontView));
    writeFileSync(`${dir}/result.json`, JSON.stringify({ yen: +r.yen.toFixed(2), attempts: r.attempts, modelSeconds: +((t1 - t0) / 1000).toFixed(1), deriveSeconds: +((t2 - t1) / 1000).toFixed(1), chin: t.chin, tris: t.tris, bytes: { r: t.r.length, m: t.m.length, s: t.s.length }, fit: a.fit, colours: a.colours }, null, 1));
    total += r.yen;
    log(`${p.id}: ok ¥${r.yen.toFixed(1)}, model ${((t1 - t0) / 1000).toFixed(0)} s, derive ${((t2 - t1) / 1000).toFixed(0)} s, tris ${JSON.stringify(t.tris)}, fit ${JSON.stringify(a.fit)}`);
  } catch (e) {
    const he = e as { code?: string; message?: string; spentYen?: number };
    total += he.spentYen ?? 0;
    log(`${p.id}: FAILED ${he.code ?? ''} ${String(he.message ?? e).slice(0, 160)} (spent ¥${(he.spentYen ?? 0).toFixed(1)})`);
  }
  if (total >= MAX) { log('cap reached, stopping'); break; }
}
log(`total ¥${total.toFixed(1)}`);
