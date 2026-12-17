#!/usr/bin/env node
/**
 * MV moving paintings (2026-11-12): each queue item { id, image, prompt, duration?, model? } turns the painting
 * `image` (a repo path) into a short clip that starts on that exact frame (Runware videoInference, image-to-video),
 * saved as <queue.out>/<id>.mp4 (H.264, no sound). An id is made once; "redo": [ids] makes it again.
 *   node scripts/mv-art/video.mjs design/mv-video-queue.json
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const KEY = process.env.SEEDREAM_API_KEY;
if (!KEY) throw new Error('SEEDREAM_API_KEY is not set');
const QUEUE = process.argv[2] ?? 'design/mv-video-queue.json';
const queue = JSON.parse(readFileSync(QUEUE, 'utf8'));
const OUT = queue.out ?? 'design/mv-art/video';
mkdirSync(OUT, { recursive: true });
const redo = new Set(queue.redo ?? []);
const DRAFTS = join(OUT, 'drafts.json');
const drafts = existsSync(DRAFTS) ? JSON.parse(readFileSync(DRAFTS, 'utf8')) : {};
const costs = {};
const todo = (queue.items ?? []).filter((x) => redo.has(x.id) || !existsSync(join(OUT, `${x.id}.mp4`)));

const api = async (body) => {
  const res = await fetch('https://api.runware.ai/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 500)}`);
  return j;
};

// a jpeg of the painting (the clip takes its shape from the frame): 960px square by default,
// or the item's own frame size (frameSize: [w, h], e.g. [720, 1280] for a vertical 9:16 clip)
const frame = (p, size = [960, 960]) => {
  const tmp = `/tmp/frame-${randomUUID()}.jpg`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', p, '-vf', `scale=${size[0]}:${size[1]}:flags=lanczos`, '-q:v', '2', tmp]);
  const b = readFileSync(tmp);
  unlinkSync(tmp);
  return `data:image/jpeg;base64,${b.toString('base64')}`;
};

// lip sync (2026-12-12): { kind: 'lipsync', video, audio, model: 'sync:3@0', settings } re-draws only the mouths of a finished
// clip to its line (the clip's camera and motion stay). Both files are uploaded to Runware media storage first.
const MIME = { mp4: 'video/mp4', mp3: 'audio/mpeg', wav: 'audio/wav' };
const upload = async (p) => {
  const media = `data:${MIME[p.split('.').pop()]};base64,${readFileSync(p).toString('base64')}`;
  const j = await api([{ taskType: 'mediaStorage', taskUUID: randomUUID(), operation: 'upload', media }]);
  const d = (j.data ?? [])[0] ?? {};
  if (!d.mediaUUID) throw new Error(`upload failed: ${JSON.stringify(j).slice(0, 300)}`);
  return d.mediaUUID;
};

async function make(x) {
  const taskUUID = randomUUID();
  if (x.kind === 'lipsync') {
    const [video, audio] = [await upload(x.video), await upload(x.audio)];
    await api([{ taskType: 'videoInference', taskUUID, model: x.model ?? 'sync:3@0', deliveryMethod: 'async', outputFormat: 'MP4',
      includeCost: true, inputs: { video, audio }, settings: x.settings ?? { mode: 'lips', syncMode: 'cut_off' } }]);
    return poll(x, taskUUID);
  }
  // draft -> final (Seedance 2.5, 2026-12-16): { draft: true } makes a cheap 480p preview and stores its draft id in <out>/drafts.json;
  // { draftOf: '<draft item id>' } renders that same preview at 1080p (prompt, frames, duration and seed come from the draft).
  if (x.draftOf) {
    const id = drafts[x.draftOf];
    if (!id) throw new Error(`no draft id stored for ${x.draftOf}`);
    await api([{ taskType: 'videoInference', taskUUID, model: x.model ?? 'bytedance:seedance@2.5', resolution: x.resolution ?? '1080p',
      deliveryMethod: 'async', outputFormat: 'MP4', includeCost: true, inputs: { draftId: id } }]);
    return poll(x, taskUUID);
  }
  // own-audio test (2026-12-17): { refAudio: '<mp3/wav>' } passes the line as inputs.referenceAudios together with the picture as
  // inputs.referenceImages, so that Seedance itself moves the mouth to the voice (reference-to-video, cannot use frameImages).
  if (x.refAudio) {
    const audioId = await upload(x.refAudio);
    await api([{ taskType: 'videoInference', taskUUID, model: x.model ?? 'bytedance:seedance@2.5', positivePrompt: x.prompt, duration: x.duration ?? 5,
      resolution: x.draft ? '480p' : (x.resolution ?? '720p'), deliveryMethod: 'async', outputFormat: 'MP4', includeCost: true,
      inputs: { referenceImages: [frame(x.image, x.frameSize)], referenceAudios: [audioId] }, settings: { audio: true, ...(x.draft ? { draft: true } : {}) } }]);
    return poll(x, taskUUID);
  }
  const frames = [{ image: frame(x.image, x.frameSize), frame: x.lastOnly ? 'last' : (x.mid ? 'middle' : 'first') }];
  if (x.last) frames.push({ image: frame(x.last, x.frameSize), frame: 'last' });
  await api([
    {
      taskType: 'videoInference',
      taskUUID,
      model: x.model ?? queue.model ?? 'bytedance:seedance@2.0-fast',
      positivePrompt: `${x.prompt} ${x.always === false ? '' : (queue.always ?? '')}`.trim(),   // always: false — a clip in another style skips the queue's style line
      duration: x.duration ?? 5,
      // a model that takes a size instead of a tier: the item gives width/height
      ...(x.width ? { width: x.width, height: x.height } : { resolution: x.draft ? '480p' : (x.resolution ?? queue.resolution ?? '720p') }),   // e.g. '480p' for the cheap tier
      deliveryMethod: 'async',
      outputFormat: 'MP4',
      includeCost: true,
      inputs: { frameImages: frames },
      ...(x.cameraFixed ? { providerSettings: { bytedance: { cameraFixed: true } } } : {}),
      // no generated sound: the MV has its own song, and generated audio got clips refused as "copyright" (2026-11-12)
      ...(/seedance@2/.test(x.model ?? queue.model ?? '') || !(x.model ?? queue.model) ? { settings: { audio: false, ...(x.draft ? { draft: true } : {}) } } : {}),
    },
  ]);
  return poll(x, taskUUID);
}

async function poll(x, taskUUID) {
  // a clip takes minutes: ask for it by its task (up to ~20 minutes)
  for (let k = 0; k < 160; k++) {
    await new Promise((r) => setTimeout(r, 7500));
    let j;
    try {
      j = await api([{ taskType: 'getResponse', taskUUID }]);
    } catch (e) {
      if (/timeout|50[234]|abort/i.test(String(e))) continue;
      throw e;
    }
    const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID);
    if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 500));
    if (d?.videoURL) {
      const draftId = d.outputs?.draftId ?? d.draftId;
      if (x.draft) {
        if (draftId) { drafts[x.id] = draftId; writeFileSync(DRAFTS, JSON.stringify(drafts, null, 1) + '\n'); }
        else console.log(`no draft id in the response for ${x.id}: keys ${Object.keys(d).join(',')} outputs ${JSON.stringify(d.outputs ?? null).slice(0, 200)}`);
      }
      costs[x.id] = d.cost ?? 0;
      const raw = join(OUT, `${x.id}.raw.mp4`);
      const buf = Buffer.from(await (await fetch(d.videoURL, { signal: AbortSignal.timeout(180_000) })).arrayBuffer());
      writeFileSync(raw, buf);
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-an', '-c:v', 'libx264', '-crf', '19', '-preset', 'slow',
        '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(OUT, `${x.id}.mp4`)]);
      unlinkSync(raw);
      return d.cost ?? 0;
    }
  }
  throw new Error('the clip did not come back in time');
}

const log = [];
const failed = new Set();
let usd = 0;
let next = 0;
await Promise.all(
  Array.from({ length: queue.parallel ?? 3 }, async () => {   // parallel: 1 when the account balance only covers one job at a time
    while (next < todo.length) {
      const x = todo[next++];
      try {
        usd += await make(x);
        log.push(`- ✅ ${x.id} ($${(costs[x.id] ?? 0).toFixed(2)})`);
      } catch (e) {
        failed.add(x.id);
        log.push(`- ❌ ${x.id}: ${String(e).slice(0, 500)}`);
      }
    }
  }),
);
if ((queue.redo ?? []).length) writeFileSync(QUEUE, JSON.stringify({ ...queue, redo: queue.redo.filter((id) => failed.has(id)) }, null, 1) + '\n');
const report = [`# MV video — ${new Date().toISOString()}`, '', `${todo.length} clips / about $${usd.toFixed(2)}`, '', ...log.sort(), ''].join('\n');
writeFileSync(join(OUT, 'last-run.md'), report);
console.log(report);
