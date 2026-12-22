// Planet disc trial: clean planet discs, GPT Image 2.5 (Sunburst) via Runware, each redrawn from the app's own disc as the style reference.
//   node scripts/moonassets/planet-disc-gen.mjs <jobs.json> <out dir>   env: RUNWARE_API_KEY (secret, never printed), M3D_TOOLS (sharp), MAX_YEN (total cap incl. earlier spend, default 65), DRY_RUN=1 (no API call)
// jobs.json = [{ id, ref (path in the repo), bg: "key:#00FF00" | "transparent", prompt }]
// Never repeats a paid call: an existing raw picture is skipped; an error is NOT retried; the first error stops the run.
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY_RUN === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!DRY && !KEY) throw new Error('RUNWARE_API_KEY is not set');
const [JOBS, OUT] = process.argv.slice(2);
const jobs = JSON.parse(readFileSync(JOBS, 'utf8'));
mkdirSync(`${OUT}/raw`, { recursive: true });
const CAP = Number(process.env.MAX_YEN || 65), YEN = 155, SIZE = 1024;
let spent = 0, est = 10;
const prior = existsSync(`${OUT}/spent.json`) ? JSON.parse(readFileSync(`${OUT}/spent.json`, 'utf8')) : null;
if (prior) spent = prior.yen;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;
const api = async (body, ms = 240_000) => {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length && !(j.data ?? []).some((d) => d.imageURL)) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 400)}`);
  return j;
};
const waitFor = async (taskUUID) => {
  for (let k = 0; k < 60; k++) {
    await new Promise((r) => setTimeout(r, 4000));
    const j = await api([{ taskType: 'getResponse', taskUUID }], 60_000);
    const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID);
    if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 300));
    if (d?.imageURL) return d;
  }
  throw new Error('timeout');
};
const todo = jobs.filter((j) => !existsSync(`${OUT}/raw/${j.id}.webp`));
if (DRY) {
  log(`DRY RUN: model openai:gpt-image@2.5-sunburst quality high, size ${SIZE}x${SIZE}, cap ¥${CAP}, already spent ¥${spent}`);
  log(`ESTIMATE: repo records ¥9.6 per 1024x1024 high picture with a reference (epic-planet-rich: 9.59, 9.60); docs list about $0.054-0.062 => ¥${(0.054 * YEN).toFixed(1)}-${(0.0619 * YEN).toFixed(1)}. ${todo.length} pictures to make => about ¥${(todo.length * 9.6).toFixed(1)} expected, worst-case planning figure ¥${est}/pic => ¥${todo.length * est}; total with earlier spend ¥${(spent + todo.length * est).toFixed(1)} vs cap ¥${CAP}; fits=${spent + todo.length * est <= CAP}`);
  for (const j of jobs) log(`plan ${j.id}: bg=${j.bg}, prompt ${j.prompt.length} chars, ref ${j.ref} exists=${existsSync(j.ref)}, already made=${existsSync(`${OUT}/raw/${j.id}.webp`)}`);
  process.exit(0);
}
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const costs = prior?.costs ?? [];
let stop = false;
for (const pic of jobs) {
  if (stop) break;
  if (spent + est > CAP) { log(`${pic.id}: skipped, cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)})`); continue; }
  if (existsSync(`${OUT}/raw/${pic.id}.webp`)) { log(`${pic.id}: already exists, not repeating`); continue; }
  try {
    const taskUUID = randomUUID();
    const settings = { quality: 'high' };
    if (pic.bg === 'transparent') settings.background = 'transparent';
    const j = await api([{ taskType: 'imageInference', taskUUID, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: pic.prompt, width: SIZE, height: SIZE, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: [b64(pic.ref)] }, settings }]);
    let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
    if (!d) d = await waitFor(taskUUID);
    const yen = (d.cost ?? est / YEN) * YEN; spent += yen; est = Math.max(est, yen);
    const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
    const meta = await sharp(buf).metadata();
    const out = await sharp(buf).webp({ lossless: true }).toBuffer();   // lossless: the matte needs the exact key colour
    writeFileSync(`${OUT}/raw/${pic.id}.webp`, out);
    costs.push({ pic: pic.id, bg: pic.bg, yen: +yen.toFixed(2), usd: d.cost ?? null, size: `${meta.width}x${meta.height}`, hasAlpha: !!meta.hasAlpha, bytes: out.length });
    log(`${pic.id}: ok ¥${yen.toFixed(2)} (cost field ${d.cost}) ${meta.width}x${meta.height} alpha=${meta.hasAlpha} ${out.length} bytes (total ¥${spent.toFixed(1)})`);
  } catch (e) { log(`${pic.id}: error ${String(e).split(KEY).join('***').slice(0, 500)} (no retry: paid); stopping the run`); stop = true; }
  writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +spent.toFixed(2), costs }, null, 1));
}
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +spent.toFixed(2), costs }, null, 1));
log(`run done: ¥${spent.toFixed(1)}`);
