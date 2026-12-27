// E1 (human PARTS maker experiment, 2D only): plan design/spec/moon-core/PROFILE-HUMAN-PARTS.md. Runware only, key from env RUNWARE_API_KEY (GitHub secret), never printed.
// Called by make.mjs for TASK=hparts (workflow profileart-lab.yml, dispatch only). env: ANIMALS = comma list of job ids (REQUIRED for a paid run), MAX_YEN (cap of this run), DRY=1 (estimates only).
//   Jobs: scripts/profileart/hparts-jobs.json { approved, totalCapYen, jobs: [{ id, input: <head-crop image path>, prompt, quality, size:[w,h], estYen }] }
//   Each job = ONE reference-image edit of a 1024x1024 head crop. Output: hparts-<id>.webp (raw model picture); the mask / paste-back / difference extraction happens afterwards in scripts/profile/hparts-extract.mjs (free).
//   Ledger: spent-hparts.json { yen, entries[] } = total over all runs, checked against totalCapYen BEFORE every paid call; a job already made is never paid twice.
import { existsSync, readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!KEY && !DRY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const OUT = process.argv[2];
const COMMITTED = 'design/concepts/moon/profile-art';
mkdirSync(OUT, { recursive: true });
const cfg = JSON.parse(readFileSync('scripts/profileart/hparts-jobs.json', 'utf8'));
const CAP = Number(process.env.MAX_YEN || 20), TOTAL = Number(cfg.totalCapYen || 100), YEN = 155;
const ONLY = (process.env.ANIMALS || '').split(',').map((s) => s.trim()).filter(Boolean);
const ledgerF = `${COMMITTED}/spent-hparts.json`;
const ledger = existsSync(ledgerF) ? JSON.parse(readFileSync(ledgerF, 'utf8')) : { yen: 0, entries: [] };
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} hparts: ${DRY ? '[DRY] ' : ''}${s}\n`); console.log(s); };
const SAFE = (e) => (KEY ? String(e).split(KEY).join('***') : String(e)).slice(0, 500);
const made = (j) => existsSync(`${COMMITTED}/hparts-${j.id}.webp`);
const todo = cfg.jobs.filter((j) => !made(j) && (!ONLY.length || ONLY.includes(j.id)));
if (!DRY && cfg.approved !== true) throw new Error('hparts-jobs.json approved is not true');
if (!DRY && !ONLY.length) throw new Error('a paid hparts run needs ANIMALS=<comma list of job ids>');
const missing = todo.filter((j) => !existsSync(j.input));
if (!DRY && missing.length) throw new Error(`input image missing for ${missing.map((j) => j.id)}`);
const save = () => { if (!DRY) writeFileSync(`${OUT}/spent-hparts.json`, JSON.stringify(ledger, null, 1)); };
const api = async (body, ms = 240_000) => {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length && !(j.data ?? []).some((d) => d.imageURL)) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 400)}`);
  return j;
};
const waitFor = async (taskUUID, tries = 60, gap = 4000) => {
  for (let k = 0; k < tries; k++) {
    await new Promise((r) => setTimeout(r, gap));
    const j = await api([{ taskType: 'getResponse', taskUUID }], 60_000);
    const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID);
    if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 300));
    if (d?.imageURL) return d;
  }
  throw new Error(`timeout (taskUUID=${taskUUID}; do not call again)`);
};
const jpegOf = async (f) => `data:image/jpeg;base64,${(await sharp(f).flatten({ background: '#ffffff' }).jpeg({ quality: 95 }).toBuffer()).toString('base64')}`;

// real price learned so far (median of the ledger's hparts entries) replaces the estimate for the cap check
const priceOf = (j) => { const l = ledger.entries.filter((e) => e.kind === 'image' && e.q === (j.quality ?? 'high')).map((e) => e.yen); return l.length ? Math.max(j.estYen, Math.max(...l)) : j.estYen; };   // worst real price seen at the same quality
let est = 0; for (const j of todo) est += priceOf(j);
log(`${todo.length} job(s): ${todo.map((j) => j.id).join(', ') || '-'}; estimate ¥${est.toFixed(1)}; run cap ¥${CAP}; ledger ¥${ledger.yen}; total cap ¥${TOTAL}`);
if (DRY) {
  for (const j of todo) log(`plan ${j.id} q=${j.quality ?? 'high'} ${(j.size ?? [1024, 1024]).join('x')} est ¥${j.estYen} input ${j.input}:${existsSync(j.input)} prompt ${j.prompt.length} chars`);
  log(`fits run cap: ${est <= CAP}; fits total cap: ${ledger.yen + est <= TOTAL}`);
  process.exit(0);
}
let spent = 0, stop = false;
for (const j of todo) {
  if (stop) break;
  const p = priceOf(j);
  if (spent + p > CAP + 0.001) { log(`${j.id}: skipped, run cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, price ¥${p})`); continue; }
  if (ledger.yen + p > TOTAL + 0.001) { log(`${j.id}: REFUSED, total cap ¥${TOTAL} would be exceeded (ledger ¥${ledger.yen}, price ¥${p})`); stop = true; continue; }
  try {
    const taskUUID = randomUUID(), [w, h] = j.size ?? [1024, 1024];
    const refs = [await jpegOf(j.input)]; for (const r of j.styleRefs ?? []) refs.push(await jpegOf(r));
    const first = await api([{ taskType: 'imageInference', taskUUID, model: j.model ?? 'openai:gpt-image@2.5-sunburst', positivePrompt: j.prompt.slice(0, 3000), width: w, height: h, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: refs }, settings: { quality: j.quality ?? 'high' } }]);
    let d = (first.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
    if (!d) d = await waitFor(taskUUID);
    const usd = d.cost ?? j.estYen / YEN, yen = usd * YEN;
    spent += yen; ledger.yen = +(ledger.yen + yen).toFixed(2); ledger.entries.push({ id: j.id, kind: 'image', yen: +yen.toFixed(2), usd, q: j.quality ?? 'high', size: `${w}x${h}` }); save();
    const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
    const out = await sharp(buf).flatten({ background: '#ffffff' }).webp({ quality: 96 }).toBuffer();
    writeFileSync(`${OUT}/hparts-${j.id}.webp`, out);
    log(`${j.id}: image ok ¥${yen.toFixed(2)} (cost field ${d.cost}) ${w}x${h}, ${out.length} bytes (ledger ¥${ledger.yen})`);
  } catch (e) { log(`${j.id}: error ${SAFE(e)} (no retry: it may have been paid; check the ledger)`); stop = true; }
}
save();
log(`run done: ¥${spent.toFixed(1)}; ledger ¥${ledger.yen} of ¥${TOTAL}`);
