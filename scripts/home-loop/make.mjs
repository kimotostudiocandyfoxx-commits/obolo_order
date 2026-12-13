#!/usr/bin/env node
/**
 * Home background loops (client 2026-12-12: the homes' painted stage moving gently — an ambient loop video behind the
 * planet's hero object). Seedance on Runware (the newest one Runware lists, else bytedance:seedance@2.5), the stage as
 * BOTH the first and the last frame so the clip loops on itself, camera locked. Dispatch only
 * (.github/workflows/home-loop.yml); queue design/home-loop-queue.json: { model?, items: [{ id, first, prompt, duration? }] }.
 * The raw clip and a report go to design/style-ac/motion/loop/ (encoded small for the app by hand afterwards).
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const API = 'https://api.runware.ai/v1';
const OUT = 'design/style-ac/motion/loop';
const queue = JSON.parse(readFileSync('design/home-loop-queue.json', 'utf8'));
const mime = (p) => (/\.png$/i.test(p) ? 'image/png' : /\.webp$/i.test(p) ? 'image/webp' : 'image/jpeg');
const dataUri = (p) => `data:${mime(p)};base64,${readFileSync(p).toString('base64')}`;
const call = async (tasks) => {
  const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(tasks) });
  const j = await r.json().catch(() => ({}));
  if (j.errors?.length) throw new Error(JSON.stringify(j.errors).slice(0, 600));
  return j.data ?? [];
};
const log = [`# home loops — ${new Date().toISOString()}`, ''];
// client 2026-12-13 (the homes' loops remade on the best model): an item may name its own `model`; with `strict` it runs
// only when that exact AIR is listed by the queue's searches (no stand-in, no paid call on a guess); `maxYen` caps the run
const found = [];
for (const s of queue.search ?? ['seedance']) {
  try {
    const res = (await call([{ taskType: 'modelSearch', taskUUID: randomUUID(), search: s, limit: 40 }]))[0]?.results ?? [];
    for (const m of res) {
      found.push(m);
      if (/video/i.test(`${m.category ?? m.type ?? ''}`)) log.push(`- search "${s}": ${m.air} — ${m.name} ${m.version ?? ''}`);
    }
  } catch (e) {
    log.push(`- modelSearch "${s}" failed: ${String(e).slice(0, 200)}`);
  }
}
const MODEL = queue.model ?? 'bytedance:seedance@2.5';
const pick = (x) => {
  const m = x.model ?? MODEL;
  return queue.strict && !found.some((f) => f.air === m) ? null : m;
};
const maxUsd = (queue.maxYen ?? 2000) / 150;
log.push('', `default model: ${MODEL}`, '');
mkdirSync(OUT, { recursive: true });
let usd = 0;
for (const x of queue.items) {
  if (existsSync(`${OUT}/${x.id}.mp4`) && !(queue.redo ?? []).includes(x.id)) continue;
  if (!existsSync(x.first)) {
    log.push(`- ${x.id}: waiting for ${x.first}`);
    continue;
  }
  const model = pick(x);
  if (!model) {
    log.push(`- ${x.id}: SKIPPED — ${x.model} is not listed by Runware (strict)`);
    continue;
  }
  if (usd + (x.estUsd ?? 0) > maxUsd) {
    log.push(`- ${x.id}: SKIPPED — budget reached ($${usd.toFixed(2)})`);
    continue;
  }
  const taskUUID = randomUUID();
  const t0 = Date.now();
  const first = dataUri(x.first);
  const last = dataUri(x.last ?? x.first);
  try {
    await call([
      {
        taskType: 'videoInference',
        taskUUID,
        model,
        positivePrompt: x.prompt,
        duration: x.duration ?? 5,
        outputFormat: 'MP4',
        deliveryMethod: 'async',
        includeCost: true,
        ...(x.resolution ? { resolution: x.resolution } : {}),
        // the newer models take their pictures under `inputs` (Runware's schema); the old Seedance items keep frameImages
        ...(x.inputs
          ? { inputs: { frameImages: [{ image: first, frame: 'first' }, { image: last, frame: 'last' }] } }
          : { frameImages: [{ inputImage: first, frame: 'first' }, { inputImage: last, frame: 'last' }] }),
        ...(x.extra ?? {}),
      },
    ]);
    for (let k = 0; ; k++) {
      await new Promise((r) => setTimeout(r, 5000));
      const d = (await call([{ taskType: 'getResponse', taskUUID }])).find((r) => r.taskUUID === taskUUID);
      if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 400));
      if (d?.videoURL) {
        const bytes = Buffer.from(await (await fetch(d.videoURL)).arrayBuffer());
        writeFileSync(`${OUT}/${x.id}.mp4`, bytes);
        usd += d.cost ?? 0;
        log.push(`- ${x.id}: ${model}, ${x.duration ?? 5} s, ${Math.round((Date.now() - t0) / 1000)} s wall, $${d.cost ?? '?'} (about ¥${Math.round((d.cost ?? 0) * 150)}), ${bytes.length} bytes`);
        break;
      }
      if (k > 160) throw new Error('timeout');
    }
  } catch (e) {
    log.push(`- ${x.id}: FAILED ${String(e).slice(0, 400)}`);
  }
}
log.push('', `total: $${usd.toFixed(3)} (about ¥${Math.round(usd * 150)})`);
writeFileSync(`${OUT}/last-run.md`, log.join('\n') + '\n');
console.log(log.join('\n'));
