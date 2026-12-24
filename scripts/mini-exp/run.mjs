// Mini experiments runner (client 2026-12-16, exp1 = angles of the planet mini on several models, exp2 = clean 4-view for 3D).
// Runs on GitHub Actions only (the Runware key lives in Secret Manager). Usage: node run.mjs <dir>   (dir has jobs.json, writes dir/out)
//  jobs.json: { capYen, probe?: ["search words"], flat?: "#00ff00", jobs: [{id, model, prompt, refs:[path|"@id"], size:[w,h], cut?:bool, mirror?:"id"}], models3d?: [{id, model, images:[paths], settings}] }
//  - refs: a file (RGBA is flattened on `flat`), or "@other-id" = a picture made earlier in this run/dir (its flat version)
//  - mirror: no model call: horizontal flip of another job's picture (free), saved as its own id
//  - a job whose out/<id>.webp exists is skipped (a re-run never pays twice); RUN_ONLY=a,b limits; stops at capYen
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, unlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const require = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`);
const sharp = require('sharp');
const DIR = process.argv[2];
const cfg = JSON.parse(readFileSync(`${DIR}/jobs.json`, 'utf8'));
const OUT = `${DIR}/out`;
mkdirSync(OUT, { recursive: true });
const LOG = `${OUT}/log.md`;
if (!existsSync(LOG)) writeFileSync(LOG, '# runs\n\n');
const ONLY = (process.env.RUN_ONLY || '').split(',').filter(Boolean);
const CAP = Number(process.env.MAX_YEN || cfg.capYen || 100);
const YEN = 155;
let spent = 0;
// optional total cap across ALL runs of this folder (gate assets: cfg.totalCapYen), summed from out/costs.jsonl (every paid call is logged there, pictures and 3D)
const ledgerYen = () => { try { return readFileSync(`${OUT}/costs.jsonl`, 'utf8').split('\n').filter(Boolean).reduce((a, l) => a + (JSON.parse(l).usd ?? 0) * YEN, 0); } catch { return 0; } };
const TOTAL_CAP = Number(cfg.totalCapYen || 0);
const overTotal = (estYen) => TOTAL_CAP > 0 && ledgerYen() + estYen > TOTAL_CAP + 0.001;

const note = (s) => {
  appendFileSync(LOG, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`);
  console.log(s);
};

const api = async (body, ms = 240_000) => {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  const got = (j.data ?? []).some((d) => d.imageURL || d.outputs);
  if (j.errors?.length && !got) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 500)}`);
  return j;
};
const fetchBuf = async (u) => Buffer.from(await (await fetch(u, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
const flatten = async (buf, size) => {
  const hex = (cfg.flat || '#00ff00').replace('#', '');
  const bg = { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
  const [w, h] = size;
  const fit = await sharp(buf).resize(Math.round(w * 0.86), Math.round(h * 0.86), { fit: 'inside' }).png().toBuffer();
  return sharp({ create: { width: w, height: h, channels: 3, background: bg } }).composite([{ input: fit, gravity: 'centre' }]).jpeg({ quality: 93 }).toBuffer();
};
const dataUri = (b, m = 'image/jpeg') => `data:${m};base64,${b.toString('base64')}`;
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

// ---- probe: what models does Runware list for these words (free) ----
for (const q of cfg.probe ?? []) {
  try {
    const j = await api([{ taskType: 'modelSearch', taskUUID: randomUUID(), search: q, limit: 20 }], 60_000);
    const list = j.data?.[0]?.results ?? j.data ?? [];
    const rows = list.map((m) => `${m.air ?? m.model ?? ''} | ${m.name ?? ''} | ${m.category ?? ''} | ${m.architecture ?? ''}`);
    writeFileSync(`${OUT}/probe-${q.replace(/\W+/g, '_')}.txt`, rows.join('\n') + '\n\n' + JSON.stringify(j).slice(0, 3000));
    note(`probe "${q}": ${rows.length} rows`);
  } catch (e) {
    note(`probe "${q}": failed ${String(e.message).slice(0, 200)}`);
  }
}

// DRY (jobs.json "dry": true, or env DRY=1): estimates only, no API call, nothing written but the log
if (cfg.dry || process.env.DRY === '1') {
  const todo = (cfg.jobs ?? []).filter((j) => !existsSync(`${OUT}/${j.id}.webp`) && (!ONLY.length || ONLY.includes(j.id)));
  const todo3 = (cfg.models3d ?? []).filter((j) => !existsSync(`${OUT}/${j.id}.glb`) && (!ONLY.length || ONLY.includes(j.id)));
  let est = 0;
  for (const j of todo) { const e = j.estYen ?? (j.mirror ? 0 : 11); est += e; note(`[DRY] picture ${j.id} [${j.model}] ${(j.size ?? [1024, 1024]).join('x')} refs=${(j.refs ?? []).length} cut=${j.cut !== false} est ¥${e}`); }
  for (const j of todo3) { const e = j.estYen ?? 46.5; est += e; note(`[DRY] 3D ${j.id} [${j.model}] images=${j.images.length} (exist=${j.images.every((p) => existsSync(p))}) settings=${JSON.stringify(j.settings ?? {})} est ¥${e}`); }
  note(`[DRY] estimate for this run ¥${est.toFixed(1)}; run cap MAX_YEN ¥${CAP}; ledger so far ¥${ledgerYen().toFixed(1)}; total cap ¥${TOTAL_CAP || 'none'}; fits=${est <= CAP && !overTotal(est)}`);
  process.exit(0);
}

const flatOf = async (id, size) => {
  const p = `${OUT}/${id}.webp`;
  if (!existsSync(p)) throw new Error(`ref @${id} missing`);
  return flatten(readFileSync(p), size);
};

for (const job of cfg.jobs ?? []) {
  const webp = `${OUT}/${job.id}.webp`;
  if (existsSync(webp) || (ONLY.length && !ONLY.includes(job.id))) continue;
  try {
    if (job.mirror) {
      writeFileSync(webp, await sharp(`${OUT}/${job.mirror}.webp`).flop().webp({ quality: 88 }).toBuffer());
      note(`${job.id}: mirror of ${job.mirror}, $0`);
      continue;
    }
    if (Math.round(spent * YEN) >= CAP) {
      note(`${job.id}: skipped (cap ¥${CAP})`);
      continue;
    }
    const size = job.size ?? [1024, 1024];
    if (overTotal(job.estYen ?? 11)) { note(`${job.id}: skipped (total cap ¥${TOTAL_CAP}, ledger ¥${ledgerYen().toFixed(1)})`); continue; }
    const refs = [];
    // rawRefs: send the file as it is (a scene/style picture must not get a flat border)
    for (const r of job.refs ?? []) refs.push(job.rawRefs && !r.startsWith('@') ? dataUri(await sharp(readFileSync(r)).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer()) : dataUri(r.startsWith('@') ? await flatOf(r.slice(1), size) : await flatten(readFileSync(r), size)));
    const t0 = Date.now();
    const base = { taskType: 'imageInference', taskUUID: randomUUID(), model: job.model, positivePrompt: job.prompt.slice(0, 3000), width: size[0], height: size[1], numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, ...(job.extra ?? {}) };
    const useRefs = refs.slice(0, job.maxRefs ?? 4);
    let j;
    try {
      if (job.inputsRefs) throw new Error('inputsRefs');
      j = await api([{ ...base, ...(useRefs.length ? { referenceImages: useRefs } : {}) }]);
    } catch (e1) {
      // some models take the references inside `inputs` (job.inputsRefs goes straight here: gpt-image)
      base.taskUUID = randomUUID();
      try {
        j = await api([{ ...base, ...(useRefs.length ? { inputs: { referenceImages: useRefs } } : {}) }]);
      } catch (e2) {
        throw new Error(`A: ${String(e1.message).slice(0, 200)} | B: ${String(e2.message).slice(0, 200)}`);
      }
    }
    let d = (j.data ?? []).find((r) => r.taskUUID === base.taskUUID && r.imageURL) ?? (j.data ?? []).find((r) => r.imageURL);
    if (!d) d = await waitFor(base.taskUUID);
    let cost = d.cost ?? 0;
    let buf = await fetchBuf(d.imageURL);
    if (job.cut !== false) {
      const t3 = randomUUID();
      const cj = await api([{ taskType: 'removeBackground', taskUUID: t3, model: 'runware:109@1', inputImage: dataUri(await sharp(buf).jpeg({ quality: 92 }).toBuffer()), outputType: 'URL', outputFormat: 'PNG', includeCost: true }], 120_000);
      const cd = (cj.data ?? []).find((r) => r.imageURL) ?? (await waitFor(t3));
      cost += cd.cost ?? 0;
      buf = await fetchBuf(cd.imageURL);
    }
    spent += cost;
    const meta = await sharp(buf).metadata();
    writeFileSync(webp, await sharp(buf).resize({ width: Math.min(meta.width, job.outW ?? 640) }).webp({ quality: job.q ?? 88, alphaQuality: 95 }).toBuffer());
    if (job.keepFull) writeFileSync(`${OUT}/${job.id}.full.png`, buf);
    appendFileSync(`${OUT}/costs.jsonl`, JSON.stringify({ id: job.id, model: job.model, usd: cost, picUsd: d.cost ?? 0 }) + '\n');
    note(`${job.id} [${job.model}]: ok, $${cost.toFixed(4)} (¥${(cost * YEN).toFixed(2)}; picture $${(d.cost ?? 0).toFixed(4)}), ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) {
    note(`${job.id} [${job.model}]: failed (${String(e.message ?? e).slice(0, 500)})`);
  }
}

// ---- 3D (Tripo / Hunyuan multi-view) ----
const mime = (p) => (p.endsWith('.png') ? 'image/png' : p.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
for (const job of cfg.models3d ?? []) {
  const file = `${OUT}/${job.id}.glb`;
  if (existsSync(file) || (ONLY.length && !ONLY.includes(job.id))) continue;
  if (Math.round(spent * YEN) >= CAP || overTotal(job.estYen ?? 46.5)) {
    note(`3D ${job.id}: skipped (cap: run ¥${CAP}, total ¥${TOTAL_CAP || 'none'}, ledger ¥${ledgerYen().toFixed(1)})`);
    continue;
  }
  const t0 = Date.now();
  try {
    const taskUUID = randomUUID();
    const imgs = job.images.map((p) => `data:${mime(p)};base64,${readFileSync(p).toString('base64')}`);
    const first = await api([{ taskType: '3dInference', taskUUID, model: job.model, inputs: { images: imgs }, settings: job.settings ?? {}, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }], 120_000);
    let d = (first.data ?? []).find((r) => r.taskUUID === taskUUID && r.outputs?.files?.length);
    for (let k = 0; !d && k < 160; k++) {
      await new Promise((r) => setTimeout(r, 5000));
      const j = await api([{ taskType: 'getResponse', taskUUID }], 120_000);
      const r = (j.data ?? []).find((x) => x.taskUUID === taskUUID);
      if (r?.status === 'error') throw new Error(JSON.stringify(r).slice(0, 500));
      if (r?.outputs?.files?.length) d = r;
    }
    if (!d) throw new Error('not back in time');
    const main = d.outputs.files.find((f) => !f.role) ?? d.outputs.files[0];
    writeFileSync(file, await fetchBuf(main.url));
    spent += d.cost ?? 0;
    appendFileSync(`${OUT}/costs.jsonl`, JSON.stringify({ id: job.id, model: job.model, usd: d.cost ?? 0, kind: '3d' }) + '\n');
    note(`3D ${job.id} [${job.model}]: ok, $${(d.cost ?? 0).toFixed(3)} (¥${Math.round((d.cost ?? 0) * YEN)}), ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) {
    note(`3D ${job.id}: failed (${String(e.message ?? e).slice(0, 400)})`);
  }
}
note(`run total: $${spent.toFixed(4)} (about ¥${(spent * YEN).toFixed(1)})`);
void unlinkSync;
