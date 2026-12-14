// The painted rig's lab (client 2026-12-14, 「コードで自由に動かす」 — the coordinator's extra tests, ≤ ¥250):
//  1) Hunyuan 3D 3.1 Rapid turns the new hood member's front painting into a GLB (one run, about ¥58), used only as a
//     structure reference for repainting views/poses (never shown in the app);
//  2) a model search on Runware for layer-splitting / segmentation models (free).
// Reads design/style-ac/rig/lab/jobs.json; writes design/style-ac/rig/lab/out (GLB + log.md).
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const DIR = 'design/style-ac/rig/lab';
const jobs = JSON.parse(readFileSync(`${DIR}/jobs.json`, 'utf8'));
mkdirSync(`${DIR}/out`, { recursive: true });
const LOG = `${DIR}/out/log.md`;
if (!existsSync(LOG)) writeFileSync(LOG, '# Rig lab runs\n\n');

const api = async (body) => {
  const res = await fetch('https://api.runware.ai/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 400)}`);
  return j;
};

for (const job of jobs.models ?? []) {
  if (existsSync(`${DIR}/out/${job.id}.glb`)) continue;
  const t0 = Date.now();
  try {
    const taskUUID = randomUUID();
    const mime = job.src.endsWith('.png') ? 'image/png' : 'image/jpeg';
    const img = `data:${mime};base64,${readFileSync(job.src).toString('base64')}`;
    const first = await api([{ taskType: '3dInference', taskUUID, model: 'tencent:hunyuan-3d@3.1-rapid', settings: { geometryOnly: false, pbr: false }, inputs: { image: img }, deliveryMethod: 'async', includeCost: true }]);
    let d = (first.data ?? []).find((r) => r.taskUUID === taskUUID && r.outputs);
    for (let k = 0; !d && k < 80; k++) {
      await new Promise((r) => setTimeout(r, 5000));
      const j = await api([{ taskType: 'getResponse', taskUUID }]);
      const r = (j.data ?? []).find((x) => x.taskUUID === taskUUID);
      if (r?.status === 'error') throw new Error(JSON.stringify(r).slice(0, 400));
      if (r?.outputs?.files?.length) d = r;
    }
    if (!d) throw new Error('the model did not come back in time');
    const buf = Buffer.from(await (await fetch(d.outputs.files[0].url, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
    writeFileSync(`${DIR}/out/${job.id}.glb`, buf);
    appendFileSync(LOG, `- 3D ${job.id}: ok, $${d.cost ?? 0} (about ¥${Math.round((d.cost ?? 0) * 155)}), ${Math.round(buf.length / 1024)} KB, ${Math.round((Date.now() - t0) / 1000)} s\n`);
  } catch (e) {
    appendFileSync(LOG, `- 3D ${job.id}: failed (${String(e.message ?? e).slice(0, 300)})\n`);
  }
}

for (const term of jobs.search ?? []) {
  try {
    const j = await api([{ taskType: 'modelSearch', taskUUID: randomUUID(), search: term, limit: 15 }]);
    const list = (j.data?.[0]?.results ?? []).map((m) => `${m.air} (${m.category ?? ''}${m.architecture ? ', ' + m.architecture : ''}) ${m.name ?? ''}`);
    appendFileSync(LOG, `- search "${term}": ${list.length ? '\n  - ' + list.join('\n  - ') : 'nothing'}\n`);
  } catch (e) {
    appendFileSync(LOG, `- search "${term}": failed (${String(e.message ?? e).slice(0, 300)})\n`);
  }
}

// 3) Qwen-Image-Layered (found by the search): split the front painting into RGBA layers. The request shape is not
// documented here, so a few shapes are tried in turn and every answer is logged.
for (const job of jobs.layered ?? []) {
  if (existsSync(`${DIR}/out/${job.id}-0.png`)) continue;
  const img = `data:image/png;base64,${readFileSync(job.src).toString('base64')}`;
  const shapes = [
    { inputs: { image: img }, settings: { layers: job.layers ?? 4 } },
    { seedImage: img, settings: { layers: job.layers ?? 4 } },
    { inputs: { image: img } },
    { seedImage: img },
    { referenceImages: [img] },
  ];
  let done = false;
  for (const [k, sh] of shapes.entries()) {
    if (done) break;
    const t0 = Date.now();
    try {
      const taskUUID = randomUUID();
      const j = await api([{ taskType: 'imageInference', taskUUID, model: 'alibaba:qwen-image@layered', positivePrompt: job.prompt, width: job.w, height: job.h, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, ...sh }]);
      const rows = (j.data ?? []).filter((r) => r.taskUUID === taskUUID);
      const urls = rows.flatMap((r) => [r.imageURL, ...(r.outputs?.files ?? []).map((f) => f.url), ...(r.images ?? []).map((x) => x.imageURL ?? x.url)]).filter(Boolean);
      let n = 0;
      for (const u of urls) writeFileSync(`${DIR}/out/${job.id}-${n++}.png`, Buffer.from(await (await fetch(u)).arrayBuffer()));
      const cost = rows.reduce((a, r) => a + (r.cost ?? 0), 0);
      appendFileSync(LOG, `- layered ${job.id} shape ${k}: ok, ${n} pictures, $${cost} (about ¥${Math.round(cost * 155)}), ${Math.round((Date.now() - t0) / 1000)} s; keys ${JSON.stringify(Object.keys(rows[0] ?? {}))}\n`);
      done = n > 0;
    } catch (e) {
      appendFileSync(LOG, `- layered ${job.id} shape ${k}: failed (${String(e.message ?? e).slice(0, 300)})\n`);
    }
  }
}
console.log(readFileSync(LOG, 'utf8'));
