// Uranus home as a painted 3D scene (client 2026-12-14, 天王星を3Dで試す, ≤ ¥600 in all): the generations the lab
// needs, on Runware. Reads design/style-ac/uranus3d/lab/jobs.json; writes design/style-ac/uranus3d/lab/out (+ log.md).
//  - edits: Seedream 5.0 pro repaints of the home painting with parts taken out (the plates behind the layers)
//  - paint: new painted pieces in the same touch (a sheet of clouds on a flat ground, keyed in the lab)
//  - models: Hunyuan 3D 3.1 Rapid from a painted object (the big balloon)
// A job whose output exists is skipped, so a re-run spends nothing on finished work.
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const DIR = 'design/style-ac/uranus3d/lab';
const OUT = `${DIR}/out`;
const jobs = JSON.parse(readFileSync(`${DIR}/jobs.json`, 'utf8'));
mkdirSync(OUT, { recursive: true });
const LOG = `${OUT}/log.md`;
if (!existsSync(LOG)) writeFileSync(LOG, '# Uranus 3D lab runs\n\n');
const YEN = 155;
let spent = 0;
const CAP = Number(jobs.capYen ?? 450);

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

const image = async (job) => {
  const sizes = job.sizes ?? [[1024, 1536], [1152, 1728], [1152, 2048]];
  let lastErr;
  for (const [width, height] of sizes) {
    try {
      const taskUUID = randomUUID();
      const j = await api([
        {
          taskType: 'imageInference',
          taskUUID,
          model: job.model ?? 'bytedance:seedream@5.0-pro',
          positivePrompt: job.prompt.slice(0, 3000),
          width,
          height,
          numberResults: 1,
          outputType: 'URL',
          outputFormat: 'PNG',
          includeCost: true,
          ...(job.refs?.length ? { referenceImages: job.refs.map(dataUri) } : {}),
        },
      ]);
      const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID);
      if (!d?.imageURL) throw new Error('no picture came back');
      return { url: d.imageURL, cost: d.cost ?? 0, size: `${width}x${height}` };
    } catch (e) {
      lastErr = e;
      if (!/width|height|size|dimension/i.test(String(e))) break;
    }
  }
  throw lastErr;
};

for (const job of [...(jobs.edits ?? []), ...(jobs.paint ?? [])]) {
  const file = `${OUT}/${job.id}.png`;
  if (existsSync(file)) continue;
  if (spent * YEN > CAP) {
    note(`${job.id}: skipped (cap ¥${CAP} reached)`);
    continue;
  }
  const t0 = Date.now();
  try {
    const r = await image(job).catch((e) => (/504|timeout/i.test(String(e)) ? image(job) : Promise.reject(e)));
    await save(r.url, file);
    spent += r.cost;
    note(`${job.id}: ok ${r.size}, $${r.cost.toFixed(3)} (about ¥${Math.round(r.cost * YEN)}), ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) {
    note(`${job.id}: failed (${String(e.message ?? e).slice(0, 300)})`);
  }
}

for (const job of jobs.models ?? []) {
  const file = `${OUT}/${job.id}.glb`;
  if (existsSync(file)) continue;
  if (spent * YEN > CAP) {
    note(`3D ${job.id}: skipped (cap)`);
    continue;
  }
  const t0 = Date.now();
  try {
    const taskUUID = randomUUID();
    const first = await api([{ taskType: '3dInference', taskUUID, model: job.model ?? 'tencent:hunyuan-3d@3.1-rapid', settings: { geometryOnly: false, pbr: false }, inputs: { image: dataUri(job.src) }, deliveryMethod: 'async', includeCost: true }], 120_000);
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
    note(`3D ${job.id}: ok, $${d.cost ?? 0} (about ¥${Math.round((d.cost ?? 0) * YEN)}), ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) {
    note(`3D ${job.id}: failed (${String(e.message ?? e).slice(0, 300)})`);
  }
}
// v3: 2× upscales of the graded plates (sharper when the camera dollies in close); alpha is put back in the lab build
for (const job of jobs.upscale ?? []) {
  const file = `${OUT}/${job.id}.png`;
  if (existsSync(file)) continue;
  if (spent * YEN > CAP) {
    note(`${job.id}: skipped (cap)`);
    continue;
  }
  try {
    const taskUUID = randomUUID();
    const j = await api([{ taskType: 'imageUpscale', taskUUID, inputImage: dataUri(job.src), upscaleFactor: job.factor ?? 2, outputType: 'URL', outputFormat: 'PNG', includeCost: true }]);
    const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID);
    if (!d?.imageURL) throw new Error('no picture came back');
    await save(d.imageURL, file);
    spent += d.cost ?? 0;
    note(`${job.id}: ok, $${d.cost ?? 0} (about ¥${Math.round((d.cost ?? 0) * YEN)})`);
  } catch (e) {
    note(`${job.id}: failed (${String(e.message ?? e).slice(0, 300)})`);
  }
}
note(`run total: about ¥${Math.round(spent * YEN)}`);
