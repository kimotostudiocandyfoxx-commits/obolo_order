// 3D goods lab (client 2026-12-16, グッズを3Dで作る魔法, ≤ ¥120 in all): free-form goods (figures, plush, odd shapes)
// made on Runware from one of the member's cut-out arts. Reads design/style-ac/goods3d/lab/jobs.json; writes
// design/style-ac/goods3d/lab/out/<id>.glb and appends every run (model, cost, seconds) to out/log.md.
// Standard goods (Tシャツ, マグ, トート, …) never come here: they are code templates (apps/web/lib/goods3d), ¥0 an item.
// A job whose output exists is skipped, so a re-run spends nothing on finished work. A model search is logged first so
// the notes can say which 3D models Runware offers today.
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const DIR = 'design/style-ac/goods3d/lab';
const OUT = `${DIR}/out`;
const jobs = JSON.parse(readFileSync(`${DIR}/jobs.json`, 'utf8'));
mkdirSync(OUT, { recursive: true });
const LOG = `${OUT}/log.md`;
if (!existsSync(LOG)) writeFileSync(LOG, '# 3D goods lab runs\n\n');
const YEN = 155;
const CAP = Number(jobs.capYen ?? 110);
let spent = 0;

const api = async (body, ms = 300_000) => {
  const res = await fetch('https://api.runware.ai/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 400)}`);
  return j;
};
const dataUri = (p) => `data:${p.endsWith('.png') ? 'image/png' : p.endsWith('.webp') ? 'image/webp' : 'image/jpeg'};base64,${readFileSync(p).toString('base64')}`;
const save = async (url, file) => writeFileSync(file, Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(180_000) })).arrayBuffer()));
const note = (s) => appendFileSync(LOG, `- ${s}\n`);

// which 3D models Runware lists (free): logged once a run
for (const search of jobs.search ?? []) {
  try {
    const j = await api([{ taskType: 'modelSearch', taskUUID: randomUUID(), search, limit: 20 }], 60_000);
    const names = (j.data?.[0]?.results ?? []).map((m) => `${m.air ?? m.name}${m.category ? ` (${m.category})` : ''}`);
    note(`search "${search}": ${names.length ? names.join(', ') : 'nothing'}`);
  } catch (e) {
    note(`search "${search}": failed (${String(e.message ?? e).slice(0, 200)})`);
  }
}

for (const job of jobs.models ?? []) {
  const file = `${OUT}/${job.id}.glb`;
  if (existsSync(file)) continue;
  if (spent * YEN + (job.estYen ?? 35) > CAP) {
    note(`3D ${job.id}: skipped (cap ¥${CAP})`);
    continue;
  }
  const t0 = Date.now();
  const model = job.model ?? 'tencent:hunyuan-3d@3.1-rapid';
  try {
    const taskUUID = randomUUID();
    // Hunyuan takes { geometryOnly, pbr }; other models (TRELLIS, Tripo) get their defaults: "settings": null in the job
    const settings = job.settings === null ? undefined : (job.settings ?? { geometryOnly: false, pbr: false });
    const first = await api([{ taskType: '3dInference', taskUUID, model, ...(settings ? { settings } : {}), inputs: { image: dataUri(job.src) }, deliveryMethod: 'async', includeCost: true }], 120_000);
    let d = (first.data ?? []).find((r) => r.taskUUID === taskUUID && r.outputs);
    for (let k = 0; !d && k < 90; k++) {
      await new Promise((r) => setTimeout(r, 5000));
      const j = await api([{ taskType: 'getResponse', taskUUID }], 120_000);
      const r = (j.data ?? []).find((x) => x.taskUUID === taskUUID);
      if (r?.status === 'error') throw new Error(JSON.stringify(r).slice(0, 400));
      if (r?.outputs?.files?.length) d = r;
    }
    if (!d) throw new Error('the model did not come back in time');
    await save(d.outputs.files[0].url, file);
    spent += d.cost ?? 0;
    note(`3D ${job.id} (${model}): ok, $${d.cost ?? 0} (about ¥${Math.round((d.cost ?? 0) * YEN)}), ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) {
    note(`3D ${job.id} (${model}): failed (${String(e.message ?? e).slice(0, 300)})`);
  }
}
note(`run total: about ¥${Math.round(spent * YEN)} (${new Date().toISOString()})`);
