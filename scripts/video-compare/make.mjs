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
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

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
// round 3 (client 2026-12-13, the course in portrait): every item is sent at once and polled together (a run of 8 clips fits
// the workflow's hour); an item that edits or upscales another waits for it. A clip from an earlier run in the repo is
// stored in Runware's media storage first and used by its UUID.
const done = {};
const upload = async (file) => {
  const m = (await call([{ taskType: 'mediaStorage', taskUUID: randomUUID(), operation: 'upload', media: `data:video/mp4;base64,${readFileSync(file).toString('base64')}` }]))[0];
  log.push(`- uploaded ${file} → ${m?.mediaUUID ?? m?.mediaURL}`);
  return m?.mediaUUID ?? m?.mediaURL;
};
const sourceOf = async (id, file) => {
  if (done[id]) return (await done[id])?.videoURL ?? null;
  const f = file ?? `${OUT}/${id}.mp4`;
  if (!existsSync(f)) return null;
  urls[id] ??= upload(f);
  return urls[id];
};
// every task id is written down the moment it is sent (2026-12-13: a crash lost six paid clips whose ids were nowhere):
// a later run can fetch a finished clip by its id (`fetchTask` items)
const sent = existsSync(`${OUT}/tasks.json`) ? JSON.parse(readFileSync(`${OUT}/tasks.json`, 'utf8')) : {};
const note = (id, taskUUID) => {
  sent[id] = { taskUUID, at: new Date().toISOString() };
  writeFileSync(`${OUT}/tasks.json`, JSON.stringify(sent, null, 1));
  console.log(`sent ${id}: ${taskUUID}`); // also in the job log, in case the save step never runs
};
const poll = async (taskUUID) => {
  for (let k = 0; ; k++) {
    await new Promise((r) => setTimeout(r, 6000));
    const d = (await call([{ taskType: 'getResponse', taskUUID }])).find((r) => r.taskUUID === taskUUID);
    if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 500));
    if (d?.videoURL) return d;
    if (k > 500) throw new Error('timeout');
  }
};
// `upscaleFrom: id` (Pruna P-Video-Upscale): the clip of item `id` (this run, or its file in out/) raised to `resolution`
const upscale = async (x, model) => {
  const video = await sourceOf(x.upscaleFrom, x.videoFile);
  if (!video) throw new Error(`no clip ${x.upscaleFrom}`);
  const taskUUID = randomUUID();
  note(x.id, taskUUID);
  await call([{ taskType: 'upscale', taskUUID, model, resolution: x.resolution ?? '1080p', inputs: { video }, outputFormat: 'MP4', outputQuality: x.outputQuality ?? 92, deliveryMethod: 'async', includeCost: true, ...(x.extra ?? {}) }]);
  return poll(taskUUID);
};
const run = async (x, model, sized) => {
  if (x.fetchTask) return poll(x.fetchTask);
  if (x.upscaleFrom) return upscale(x, model);
  const taskUUID = randomUUID();
  // round 2: the newer models take their pictures and clips under `inputs` (Runware's schema); a video-edit item names the
  // clip made earlier in this run (`videoFrom`) and may add style references
  const frames = x.first ? [{ inputImage: dataUri(x.first), frame: 'first' }, ...(x.last ? [{ inputImage: dataUri(x.last), frame: 'last' }] : [])] : [];
  const video = x.videoFrom ? await sourceOf(x.videoFrom, x.videoFile) : null;
  // course (client 2026-12-13): `refImages` — the waypoint frames as Seedance reference images (the prompt names them
  // @Image1…), for a clip that passes through several painted views; a reference clip may not take frame images
  const inputs = x.videoFrom
    ? { video, ...(x.refs ? { referenceImages: x.refs.map(dataUri) } : {}) }
    : x.refImages
      ? { referenceImages: x.refImages.map(dataUri) }
      : { frameImages: frames.map((f) => ({ image: f.inputImage, frame: f.frame })) };
  if (x.videoFrom && !video) throw new Error(`no clip ${x.videoFrom}`);
  note(x.id, taskUUID);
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
  return poll(taskUUID);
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
const one = async (x) => {
  const model = pick(x);
  if (!model) {
    log.push(`- ${x.id}: SKIPPED — no Runware model matches "${x.modelLike ?? x.model}"`);
    return null;
  }
  // the budget is held before the call (all go at once): the estimate first, the real cost once it is known
  if (usd + (x.estUsd ?? 0) > maxUsd) {
    log.push(`- ${x.id}: SKIPPED — budget reached ($${usd.toFixed(2)})`);
    return null;
  }
  usd += x.estUsd ?? 0;
  const t0 = Date.now();
  let d = null;
  for (const sized of x.upscaleFrom ? [true] : [true, false]) {
    try {
      d = await run(x, model, sized);
      break;
    } catch (e) {
      log.push(`- ${x.id} (${model}, ${sized ? 'sized' : 'unsized'}): FAILED ${String(e).slice(0, 500)}`);
    }
  }
  usd -= x.estUsd ?? 0;
  if (!d) return null;
  usd += d.cost ?? 0;
  let bytes = Buffer.from(await (await fetch(d.videoURL)).arrayBuffer());
  const file = `${OUT}/${x.id}.mp4`;
  writeFileSync(file, bytes);
  // the repo keeps videos under 20 MB: a bigger one is re-encoded here (x264, near lossless at this size)
  for (const crf of [14, 17, 20, 23]) {
    if (bytes.length < 19.5e6) break;
    try {
      execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    } catch {
      log.push(`  (${x.id}: ${bytes.length} bytes and no ffmpeg here — re-encode it before it goes in the app)`);
      break;
    }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-an', `${file}.tmp.mp4`]);
    bytes = readFileSync(`${file}.tmp.mp4`);
    if (bytes.length < 19.5e6) {
      writeFileSync(file, bytes);
      log.push(`  (${x.id}: re-encoded at crf ${crf} to stay under 20 MB)`);
    }
    rmSync(`${file}.tmp.mp4`);
  }
  log.push(`- ${x.id}: ${model}, ${x.upscaleFrom ? `upscale of ${x.upscaleFrom} to ${x.resolution ?? '1080p'}` : `${x.duration ?? 'auto'} s`}, ${Math.round((Date.now() - t0) / 1000)} s wall, $${d.cost ?? '?'} (about ¥${Math.round((d.cost ?? 0) * 150)}), ${bytes.length} bytes`);
  return d;
};
const safe = async (x) => {
  try {
    return await one(x);
  } catch (e) {
    log.push(`- ${x.id}: FAILED after the call ${String(e).slice(0, 400)}`);
    return null;
  }
};
const todo = queue.items.filter((x) => !existsSync(`${OUT}/${x.id}.mp4`) || (queue.redo ?? []).includes(x.id));
for (const x of todo) {
  // registered for all before any starts (the callback runs after this loop), so an item can wait on one listed later
  done[x.id] = Promise.resolve().then(async () => {
    const dep = x.upscaleFrom ?? x.videoFrom;
    if (dep && done[dep]) await done[dep];
    return safe(x);
  });
}
await Promise.all(Object.values(done));
log.push('', `total: $${usd.toFixed(3)} (about ¥${Math.round(usd * 150)})`);
writeFileSync(`${OUT}/last-run.md`, log.join('\n') + '\n');
console.log(log.join('\n'));
