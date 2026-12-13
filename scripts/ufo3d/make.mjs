// Mars UFO as a real 3D model (client 2026-12-12, about ¥200 test): Runware's Hunyuan 3D 3.1 Rapid turns a painted
// UFO into a GLB (taskType 3dInference, image-to-3d, about $0.375 a run). Reads design/style-ac/marsufo3d/jobs.json,
// makes the jobs whose GLB is not there yet (at most 3 runs in all — the test's cap), saves
// design/style-ac/marsufo3d/out/<id>.glb and a log with the cost.
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const DIR = 'design/style-ac/marsufo3d';
const jobs = JSON.parse(readFileSync(`${DIR}/jobs.json`, 'utf8'));
mkdirSync(`${DIR}/out`, { recursive: true });
const LOG = `${DIR}/out/log.md`;
const done = existsSync(LOG) ? (readFileSync(LOG, 'utf8').match(/^- run [^:]+: ok/gm) ?? []).length : 0;
const MAX_RUNS = 4; // client 2026-12-13: one more run for ムーフォー option (c)
const todo = jobs.items.filter((j) => !existsSync(`${DIR}/out/${j.id}.glb`)).slice(0, Math.max(0, MAX_RUNS - done));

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

async function make(job) {
  const taskUUID = randomUUID();
  const img = `data:image/jpeg;base64,${readFileSync(`${DIR}/src/${job.src}`).toString('base64')}`;
  const first = await api([
    {
      taskType: '3dInference',
      taskUUID,
      model: 'tencent:hunyuan-3d@3.1-rapid',
      settings: { geometryOnly: false, pbr: !!job.pbr },
      inputs: { image: img },
      deliveryMethod: 'async',
      includeCost: true,
    },
  ]);
  let d = (first.data ?? []).find((r) => r.taskUUID === taskUUID && r.outputs);
  for (let k = 0; !d && k < 60; k++) {
    await new Promise((r) => setTimeout(r, 5000));
    const j = await api([{ taskType: 'getResponse', taskUUID }]);
    const r = (j.data ?? []).find((x) => x.taskUUID === taskUUID);
    if (r?.status === 'error') throw new Error(JSON.stringify(r).slice(0, 400));
    if (r?.outputs?.files?.length) d = r;
  }
  if (!d) throw new Error('the model did not come back in time');
  const url = d.outputs.files[0].url;
  const buf = Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
  writeFileSync(`${DIR}/out/${job.id}.glb`, buf);
  return { cost: d.cost ?? 0, bytes: buf.length };
}

if (!existsSync(LOG)) writeFileSync(LOG, '# Mars UFO 3D runs (Hunyuan 3D 3.1 Rapid via Runware)\n\n');
for (const job of todo) {
  const t0 = Date.now();
  try {
    const r = await make(job);
    appendFileSync(LOG, `- run ${job.id}: ok, $${r.cost} (about ¥${Math.round(r.cost * 155)}), ${Math.round(r.bytes / 1024)} KB, ${Math.round((Date.now() - t0) / 1000)} s\n`);
  } catch (e) {
    appendFileSync(LOG, `- run ${job.id}: failed (${String(e.message ?? e).slice(0, 300)})\n`);
  }
}
console.log(readFileSync(LOG, 'utf8'));
