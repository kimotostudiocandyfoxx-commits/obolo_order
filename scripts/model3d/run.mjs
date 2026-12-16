// The 3D modelling pipeline's generation step (client 2026-12-16: 勝ちパターンのモデリング, ≤ ¥1,000 for the trial).
// Reads design/style-ac/model3d/jobs.json, writes design/style-ac/model3d/out (+ log.md). Runs on GitHub Actions
// (the Runware key lives in Secret Manager there). A job whose output exists is skipped, so a re-run spends nothing
// on finished work; the run stops when the cap is reached.
//  - images: painted pictures (turnaround sheets) on an image model, with reference pictures
//  - models: 3D inference on any Runware 3D model; inputs from local pictures, single `image` or several `images`
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const DIR = process.env.M3D_DIR || 'design/style-ac/model3d';
const OUT = `${DIR}/out`;
const jobs = JSON.parse(readFileSync(`${DIR}/jobs.json`, 'utf8'));
const ONLY = (process.env.M3D_ONLY || '').split(',').filter(Boolean);
const want = (id) => !ONLY.length || ONLY.includes(id);
// models are not kept in git, so 'already made' is read from the log (a re-run never pays twice)
const madeBefore = (id) => new RegExp(`3D ${id} \\[[^\\]]*\\]: ok`).test(readFileSync(LOG, 'utf8'));
mkdirSync(OUT, { recursive: true });
const LOG = `${OUT}/log.md`;
if (!existsSync(LOG)) writeFileSync(LOG, '# 3D modelling pipeline runs\n\n');
const YEN = 155;
const CAP = Number(jobs.capYen ?? 300);
let spent = 0;

const api = async (body, ms = 300_000) => {
  const res = await fetch('https://api.runware.ai/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 500)}`);
  return j;
};
const mime = (p) => (p.endsWith('.png') ? 'image/png' : p.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
const dataUri = (p) => `data:${mime(p)};base64,${readFileSync(p).toString('base64')}`;
const save = async (url, file) => writeFileSync(file, Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(300_000) })).arrayBuffer()));
const note = (s) => {
  appendFileSync(LOG, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`);
  console.log(s);
};
const yen = (usd) => Math.round(usd * YEN);
const over = () => yen(spent) >= CAP;

for (const job of jobs.images ?? []) {
  const file = `${OUT}/${job.id}.png`;
  if (existsSync(file) || !want(job.id)) continue;
  if (over()) {
    note(`${job.id}: skipped (cap ¥${CAP})`);
    continue;
  }
  const t0 = Date.now();
  try {
    const taskUUID = randomUUID();
    const [width, height] = job.size ?? [2048, 2048];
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
    await save(d.imageURL, file);
    spent += d.cost ?? 0;
    note(`image ${job.id}: ok ${width}x${height}, $${(d.cost ?? 0).toFixed(3)} (¥${yen(d.cost ?? 0)}), ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) {
    note(`image ${job.id}: failed (${String(e.message ?? e).slice(0, 400)})`);
  }
}

const run3d = async (job) => {
  const taskUUID = randomUUID();
  const inputs = job.images ? { images: job.images.map(dataUri) } : { image: dataUri(job.image) };
  const first = await api(
    [{ taskType: '3dInference', taskUUID, model: job.model, inputs, ...(job.prompt ? { positivePrompt: job.prompt } : {}), settings: job.settings ?? {}, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }],
    120_000,
  );
  let d = (first.data ?? []).find((r) => r.taskUUID === taskUUID && r.outputs?.files?.length);
  for (let k = 0; !d && k < 160; k++) {
    await new Promise((r) => setTimeout(r, 5000));
    const j = await api([{ taskType: 'getResponse', taskUUID }], 120_000);
    const r = (j.data ?? []).find((x) => x.taskUUID === taskUUID);
    if (r?.status === 'error') throw new Error(JSON.stringify(r).slice(0, 500));
    if (r?.outputs?.files?.length) d = r;
  }
  if (!d) throw new Error('the model did not come back in time');
  return d;
};

for (const job of jobs.models ?? []) {
  const file = `${OUT}/${job.id}.glb`;
  if (existsSync(file) || !want(job.id) || madeBefore(job.id)) continue;
  if (over()) {
    note(`3D ${job.id}: skipped (cap ¥${CAP})`);
    continue;
  }
  const t0 = Date.now();
  try {
    const d = await run3d(job);
    const files = d.outputs.files;
    const main = files.find((f) => !f.role) ?? files[0];
    await save(main.url, file);
    for (const f of files) if (f !== main && f.role) await save(f.url, `${OUT}/${job.id}.${f.role}.glb`);
    spent += d.cost ?? 0;
    note(`3D ${job.id} [${job.model}]: ok, files ${files.map((f) => f.role ?? 'main').join('+')}, $${(d.cost ?? 0).toFixed(3)} (¥${yen(d.cost ?? 0)}), ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) {
    note(`3D ${job.id} [${job.model}]: failed (${String(e.message ?? e).slice(0, 400)})`);
  }
}
note(`run total: $${spent.toFixed(3)} (about ¥${yen(spent)})`);
