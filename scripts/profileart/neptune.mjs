// NEPTUNE concept images and Tripo models (deep-sea world of GAMES: My Bubble, 8 oshi bubbles, a sea-going Bati; design in design/spec/moon-core/NEPTUNE-DESIGN-V2.md). Runware only, key from env RUNWARE_API_KEY (GitHub secret), never printed.
// Called by make.mjs for TASK=neptune (workflow profileart-lab.yml, dispatch only):  env ANIMALS = comma list of job ids (empty = every job not made yet), MAX_YEN (cap of this run), DRY=1 (estimates only).
//   Jobs: scripts/profileart/neptune-jobs.json  { totalCapYen, jobs: [{ id, kind: 'image' | 'tripo', model, prompt?, refs?: [path | '@jobid'], size?: [w, h], estYen, faceLimit?, images?: [path] }] }
//   Outputs (flat names, because the workflow saves only profile-art/*.webp, log.md, spent-*.json):
//     image -> neptune-<id>.webp (white background kept, full size)        tripo -> spent-neptune-model-<id>.json  { yen, usd, taskUUID, glb_base64 }  (the raw Tripo GLB travels as base64 in this json; unpack it with scripts/profileart/a3d-unpack.mjs)
//     ledger -> spent-neptune.json { yen, entries[] }: the total over all runs, enforced against totalCapYen BEFORE every paid call (a job already made is never paid twice).
import { existsSync, readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { openGuard } from './par-lib.mjs'; // parallel-safe cap accounting (PAR=1 -> own ledger file + reservation), see design/spec/moon-core/PAID-ART-PARALLEL.md

const DRY = process.env.DRY === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!KEY && !DRY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const OUT = process.argv[2];
const COMMITTED = 'design/concepts/moon/profile-art'; // where earlier runs left their files (a dry run writes elsewhere, but must still see them)
mkdirSync(OUT, { recursive: true });
const cfg = JSON.parse(readFileSync('scripts/profileart/neptune-jobs.json', 'utf8'));
const CAP = Number(process.env.MAX_YEN || 40), TOTAL = Number(cfg.totalCapYen || 200), YEN = 155;
const ONLY = (process.env.ANIMALS || '').split(',').map((s) => s.trim()).filter(Boolean);
const FINAL = 'design/concepts/neptune'; // concept webp the owner kept may be moved here by hand; never pay for them twice
const ledgerF = `${COMMITTED}/spent-neptune.json`;
const G = openGuard({ task: 'neptune', COMMITTED, OUT, DRY, ledgerF, TOTAL, ids: ONLY });
const ledger = G.ledger;
const log = (s) => { appendFileSync(G.logFile, `- ${new Date().toISOString().slice(0, 16)} neptune: ${DRY ? '[DRY] ' : ''}${s}\n`); console.log(s); };
const SAFE = (e) => (KEY ? String(e).split(KEY).join('***') : String(e)).slice(0, 500);
const made = (j) => (j.kind === 'tripo' ? existsSync(`${COMMITTED}/spent-neptune-model-${j.id}.json`) : existsSync(`${COMMITTED}/neptune-${j.id}.webp`) || existsSync(`${FINAL}/${j.id}.webp`) || existsSync(`${FINAL}/neptune-${j.id}.webp`));
// jobs with "hold": true (gated sheets / Tripo: the design is not picked yet) run only when named explicitly in ANIMALS
const todo = cfg.jobs.filter((j) => !made(j) && (ONLY.length ? ONLY.includes(j.id) : !j.hold));
// PAID-RUN GUARDS: neptune-jobs.json "approved" must be true (owner OK, set in a commit) and a paid run needs an explicit id list (ANIMALS=neptuneA,neptuneB,...)
if (!DRY && cfg.approved !== true) throw new Error('neptune-jobs.json approved is not true: the owner has not approved spending yet');
if (!DRY && !ONLY.length) throw new Error('a paid neptune run needs ANIMALS=<comma list of job ids>');
const save = () => G.save();
const api = (body, ms = 240_000) => G.api(body, KEY, ms); // retries HTTP 429 with backoff
const waitFor = async (taskUUID, want, tries = 60, gap = 4000) => {
  for (let k = 0; k < tries; k++) {
    await new Promise((r) => setTimeout(r, gap));
    const j = await api([{ taskType: 'getResponse', taskUUID }], 60_000);
    const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID);
    if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 300));
    if (want(d)) return d;
  }
  throw new Error(`timeout (taskUUID=${taskUUID}; do not call again)`);
};
const jpegOf = async (f) => `data:image/jpeg;base64,${(await sharp(f).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer()).toString('base64')}`;
const refPath = (r) => { if (!r.startsWith('@')) return r; const id = r.slice(1); return [`${COMMITTED}/neptune-${id}.webp`, `${FINAL}/${id}.webp`, `${FINAL}/neptune-${id}.webp`].find((f) => existsSync(f)) ?? `${COMMITTED}/neptune-${id}.webp`; };

let est = 0;
for (const j of todo) est += j.estYen;
log(`${todo.length} job(s) to make: ${todo.map((j) => j.id).join(', ') || '-'}; estimate ¥${est.toFixed(1)}; run cap ¥${CAP}; ledger ¥${G.committed()} (incl. in-flight); total cap ¥${TOTAL}`);
if (DRY) {
  for (const j of todo) log(`plan ${j.id} [${j.kind} ${j.model}] est ¥${j.estYen} ${j.kind === 'tripo' ? `images=${(j.images ?? []).map((p) => `${p}:${existsSync(p)}`).join(' ')}` : `refs=${(j.refs ?? []).map((p) => `${p}:${existsSync(refPath(p))}`).join(' ')} prompt ${j.prompt.length} chars`}`);
  log(`estimate ¥${est.toFixed(1)}; fits run cap: ${est <= CAP}; fits total cap: ${G.committed() + est <= TOTAL}`);
  process.exit(0);
}
let spent = 0, stop = false;
for (const j of todo) {
  if (stop) break;
  if (spent + j.estYen > CAP + 0.001) { log(`${j.id}: skipped, run cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${j.estYen})`); continue; }
  if (G.committed() + j.estYen > TOTAL + 0.001) { log(`${j.id}: REFUSED, total cap ¥${TOTAL} would be exceeded (committed ¥${G.committed().toFixed(1)} incl. in-flight, est ¥${j.estYen})`); stop = true; continue; }
  if (!(await G.reserve(j, made))) { log(`${j.id}: NOT STARTED, ${G.why} (nothing paid)`); continue; } // PAR=1: pull, re-check made + cap, push a reservation file first
  try {
    if (j.kind === 'tripo') {
      const images = []; for (const p of j.images) images.push(await jpegOf(p));
      const settings = { pbr: false, textureAlignment: 'original_image', faceLimit: j.faceLimit ?? 12000, ...(j.settings ?? {}) };
      let d, taskUUID; // a busy Tripo account answers HTTP 429 (at submit or as the task result, nothing charged): wait and submit again, up to 10 times
      for (let att = 0; att < 10; att++) {
        taskUUID = randomUUID();
        try {
          const first = await api([{ taskType: '3dInference', taskUUID, model: j.model ?? 'tripo:v3.1@0', inputs: { images }, settings, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }], 120_000);
          d = (first.data ?? []).find((x) => x.taskUUID === taskUUID && x.outputs?.files?.length);
          if (!d) d = await waitFor(taskUUID, (r) => r?.outputs?.files?.length, 160, 5000);
          break;
        } catch (e) { if (!/429/.test(String(e)) || att === 9) throw e; log(`${j.id}: tripo 429 (account busy, nothing charged), waiting 60 s (${att + 1}/10)`); await new Promise((r) => setTimeout(r, 60_000)); }
      }
      const usd = d.cost ?? 0, yen = usd * YEN;
      spent += yen; ledger.yen = +(ledger.yen + yen).toFixed(2); ledger.entries.push({ id: j.id, kind: 'tripo', yen: +yen.toFixed(2), usd }); save();
      const file = d.outputs.files.find((f) => !f.role) ?? d.outputs.files[0];
      const buf = Buffer.from(await (await fetch(file.url, { signal: AbortSignal.timeout(180_000) })).arrayBuffer());
      writeFileSync(`${OUT}/spent-neptune-model-${j.id}.json`, JSON.stringify({ id: j.id, yen: +yen.toFixed(2), usd, taskUUID, settings, bytes: buf.length, glb_base64: buf.toString('base64') }));
      log(`${j.id}: tripo ok ${buf.length} bytes, cost $${usd} = ¥${yen.toFixed(1)} (ledger ¥${ledger.yen})`);
    } else {
      const refs = []; for (const r of j.refs ?? []) refs.push(await jpegOf(refPath(r)));
      const taskUUID = randomUUID(), [w, h] = j.size ?? [1024, 1024];
      const first = await api([{ taskType: 'imageInference', taskUUID, model: j.model ?? 'openai:gpt-image@2.5-sunburst', positivePrompt: j.prompt.slice(0, 3000), width: w, height: h, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, ...(refs.length ? { inputs: { referenceImages: refs } } : {}), settings: { quality: j.quality ?? 'high' } }]);
      let d = (first.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
      if (!d) d = await waitFor(taskUUID, (r) => r?.imageURL);
      const usd = d.cost ?? j.estYen / YEN, yen = usd * YEN;
      spent += yen; ledger.yen = +(ledger.yen + yen).toFixed(2); ledger.entries.push({ id: j.id, kind: 'image', yen: +yen.toFixed(2), usd }); save();
      const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
      let out;
      if (j.cut) {
        // transparent cut-out (RemBG, ~¥0.3): for the vine strips and the door; the alpha is kept
        const cj = await api([{ taskType: 'removeBackground', taskUUID: randomUUID(), model: 'runware:109@1', inputImage: await jpegOf(buf), outputType: 'URL', outputFormat: 'PNG', includeCost: true }], 120_000);
        const cd = (cj.data ?? []).find((r) => r.imageURL);
        if (!cd) throw new Error('cut: no image back');
        const cyen = (cd.cost ?? 0.002) * YEN; spent += cyen; ledger.yen = +(ledger.yen + cyen).toFixed(2); ledger.entries.push({ id: j.id + '-cut', kind: 'cut', yen: +cyen.toFixed(2) }); save();
        out = await sharp(Buffer.from(await (await fetch(cd.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer())).webp({ quality: j.q ?? 92, alphaQuality: 95 }).toBuffer();
      } else out = await sharp(buf).flatten({ background: '#ffffff' }).webp({ quality: j.q ?? 92 }).toBuffer();
      writeFileSync(`${OUT}/neptune-${j.id}.webp`, out);
      log(`${j.id}: image ok ¥${yen.toFixed(2)} (cost field ${d.cost}) ${w}x${h}, ${out.length} bytes (ledger ¥${ledger.yen})`);
    }
  } catch (e) { log(`${j.id}: error ${SAFE(e)} (no blind retry: it may have been paid; the reservation stays until released by hand, check the ledger)`); stop = true; }
}
save();
log(`run done: ¥${spent.toFixed(1)}; ledger ¥${ledger.yen} of ¥${TOTAL}`);
