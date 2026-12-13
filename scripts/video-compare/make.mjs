#!/usr/bin/env node
/**
 * Video model comparison (client 2026-12-13: which model keeps the painted brushwork when the Mars trip key frame moves —
 * OpenAI's Sora (the GPT family the frame was painted with) vs Seedance). Image-to-video from the SAME first frame only
 * (no last frame: a forward flight, not a loop). Dispatch only (.github/workflows/video-compare.yml).
 * Queue design/video-compare-queue.json: { maxYen, search: [..], items: [{ id, model | modelLike, first, prompt, duration,
 * width?, height? }] }. `modelLike` picks the first Runware model whose AIR or name contains it (from modelSearch); when
 * nothing matches, the item is skipped and logged (no stand-in model). Clips and a report go to design/style-ac/vidcmp/out/.
 * Round 2 (client 2026-12-13, keep the brush touch): `strict: true` runs an item only when its exact `model` AIR is listed by
 * the queue's own model searches (no fuzzy stand-in, no paid call on a guess); an item may pin its `last` frame too; and
 * `depth: [paths]` makes a depth map per picture (Runware's ControlNet depth preprocessor) for the browser's living painting.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const API = 'https://api.runware.ai/v1';
const OUT = 'design/style-ac/vidcmp/out';
const queue = JSON.parse(readFileSync('design/video-compare-queue.json', 'utf8'));
const mime = (p) => (/\.png$/i.test(p) ? 'image/png' : /\.webp$/i.test(p) ? 'image/webp' : 'image/jpeg');
const dataUri = (p) => `data:${mime(p)};base64,${readFileSync(p).toString('base64')}`;
const call = async (tasks) => {
  const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(tasks) });
  const j = await r.json().catch(() => ({}));
  if (j.errors?.length) throw new Error(JSON.stringify(j.errors).slice(0, 700));
  return j.data ?? [];
};
const log = [`# video compare — ${new Date().toISOString()}`, ''];
const found = [];
for (const s of queue.search ?? []) {
  try {
    const res = (await call([{ taskType: 'modelSearch', taskUUID: randomUUID(), search: s, limit: 40 }]))[0]?.results ?? [];
    for (const m of res) {
      found.push(m);
      log.push(`- search "${s}": ${m.air} — ${m.name} ${m.version ?? ''} [${m.category ?? m.type ?? ''}]`);
    }
    if (!res.length) log.push(`- search "${s}": nothing`);
  } catch (e) {
    log.push(`- search "${s}" failed: ${String(e).slice(0, 300)}`);
  }
}
log.push('');
mkdirSync(OUT, { recursive: true });
const maxUsd = (queue.maxYen ?? 650) / 150;
let usd = 0;
const pick = (x) => {
  if (x.model && queue.strict) return found.some((m) => m.air === x.model) ? x.model : null;
  if (x.model) return x.model;
  for (const like of [x.modelLike].flat()) {
    const want = String(like).toLowerCase();
    const hit = found.find((m) => `${m.air} ${m.name} ${m.version ?? ''}`.toLowerCase().includes(want) && !/image|edit|upscale|avatar|audio/i.test(`${m.name}`));
    if (hit) return hit.air;
  }
  return null;
};
const urls = {};
const run = async (x, model, sized) => {
  const taskUUID = randomUUID();
  // round 2: the newer models take their pictures and clips under `inputs` (Runware's schema); a video-edit item names the
  // clip made earlier in this run (`videoFrom`) and may add style references
  const frames = x.first ? [{ inputImage: dataUri(x.first), frame: 'first' }, ...(x.last ? [{ inputImage: dataUri(x.last), frame: 'last' }] : [])] : [];
  // a clip from an earlier run (in the repo): stored in Runware's media storage first, then edited by its UUID
  if (x.videoFile && !urls[x.videoFrom]) {
    const m = (await call([{ taskType: 'mediaStorage', taskUUID: randomUUID(), operation: 'upload', media: `data:video/mp4;base64,${readFileSync(x.videoFile).toString('base64')}` }]))[0];
    urls[x.videoFrom] = m?.mediaUUID ?? m?.mediaURL;
    log.push(`- uploaded ${x.videoFile} → ${urls[x.videoFrom]}`);
  }
  // course (client 2026-12-13): `refImages` — the waypoint frames as Seedance reference images (the prompt names them
  // @Image1…), for a clip that passes through several painted views; a reference clip may not take frame images
  const inputs = x.videoFrom
    ? { video: urls[x.videoFrom], ...(x.refs ? { referenceImages: x.refs.map(dataUri) } : {}) }
    : x.refImages
      ? { referenceImages: x.refImages.map(dataUri) }
      : { frameImages: frames.map((f) => ({ image: f.inputImage, frame: f.frame })) };
  if (x.videoFrom && !urls[x.videoFrom]) throw new Error(`no clip ${x.videoFrom} in this run`);
  await call([
    {
      taskType: 'videoInference',
      taskUUID,
      model,
      positivePrompt: x.prompt,
      ...(x.videoFrom ? {} : { duration: x.duration ?? 5 }),
      ...(x.resolution ? { resolution: x.resolution } : sized && x.width ? { width: x.width, height: x.height } : {}),
      outputFormat: 'MP4',
      deliveryMethod: 'async',
      includeCost: true,
      ...(x.inputsStyle === false ? { frameImages: frames } : { inputs }),
      ...(x.extra ?? {}),
    },
  ]);
  for (let k = 0; ; k++) {
    await new Promise((r) => setTimeout(r, 5000));
    const d = (await call([{ taskType: 'getResponse', taskUUID }])).find((r) => r.taskUUID === taskUUID);
    if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 500));
    if (d?.videoURL) return d;
    if (k > 240) throw new Error('timeout');
  }
};
for (const p of queue.depth ?? []) {
  const outP = `${OUT}/depth-${p.split('/').pop().replace(/\.[a-z]+$/i, '')}.png`;
  if (existsSync(outP)) continue;
  try {
    const d = (await call([{ taskType: 'imageControlNetPreProcess', taskUUID: randomUUID(), inputImage: dataUri(p), preProcessorType: 'depth', outputType: 'URL', outputFormat: 'PNG', includeCost: true }]))[0];
    const url = d?.guideImageURL ?? d?.imageURL;
    if (!url) throw new Error(JSON.stringify(d).slice(0, 300));
    writeFileSync(outP, Buffer.from(await (await fetch(url)).arrayBuffer()));
    usd += d.cost ?? 0;
    log.push(`- depth ${p}: $${d.cost ?? '?'} → ${outP}`);
  } catch (e) {
    log.push(`- depth ${p}: FAILED ${String(e).slice(0, 400)}`);
  }
}
const missing = queue.items.filter((x) => !pick(x));
if (queue.requireAll && missing.length) {
  log.push(`- STOPPED before any paid run: no Runware model for ${missing.map((x) => x.id).join(', ')} (requireAll)`);
  queue.items = [];
}
for (const x of queue.items) {
  if (existsSync(`${OUT}/${x.id}.mp4`) && !(queue.redo ?? []).includes(x.id)) continue;
  const model = pick(x);
  if (!model) {
    log.push(`- ${x.id}: SKIPPED — no Runware model matches "${x.modelLike}"`);
    continue;
  }
  if (usd + (x.estUsd ?? 0) > maxUsd) {
    log.push(`- ${x.id}: SKIPPED — budget reached ($${usd.toFixed(2)})`);
    continue;
  }
  const t0 = Date.now();
  let d = null;
  for (const sized of [true, false]) {
    try {
      d = await run(x, model, sized);
      break;
    } catch (e) {
      log.push(`- ${x.id} (${model}, ${sized ? 'sized' : 'unsized'}): FAILED ${String(e).slice(0, 500)}`);
    }
  }
  if (!d) continue;
  urls[x.id] = d.videoURL;
  const bytes = Buffer.from(await (await fetch(d.videoURL)).arrayBuffer());
  writeFileSync(`${OUT}/${x.id}.mp4`, bytes);
  usd += d.cost ?? 0;
  log.push(`- ${x.id}: ${model}, ${x.duration ?? 5} s, ${Math.round((Date.now() - t0) / 1000)} s wall, $${d.cost ?? '?'} (about ¥${Math.round((d.cost ?? 0) * 150)}), ${bytes.length} bytes`);
}
log.push('', `total: $${usd.toFixed(3)} (about ¥${Math.round(usd * 150)})`);
writeFileSync(`${OUT}/last-run.md`, log.join('\n') + '\n');
console.log(log.join('\n'));
