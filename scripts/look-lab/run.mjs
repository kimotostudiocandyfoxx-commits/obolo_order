#!/usr/bin/env node
/**
 * Look / Bati lab (client 2026-10-25): the same prompts painted by several engines, side by side, to pick
 * the engine and the prompt before the app changes. design/look-lab-queue.json → design/look-lab/<id>.jpg.
 * Item: { id, engine: 'seedream' | 'runware' | 'gemini' | 'gemini-pro', model?: Runware AIR id (engine 'runware', e.g.
 * 'runware:400@4' FLUX.2 klein 4B), prompt, refs?: [paths], w?, h? }. Painted once ("redo": [ids] repaints). An item
 * whose ref is painted in the same run waits for it (passes). Another queue: `node run.mjs design/look-lab/x-queue.json`
 * (its "out" is the folder; the look gacha 2026-11-30 uses design/look-lab/gacha-queue.json → design/look-lab/gacha/).
 * Run by .github/workflows/look-lab.yml.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const QUEUE = process.argv[2] ?? 'design/look-lab-queue.json';
const queue = JSON.parse(readFileSync(QUEUE, 'utf8'));
// the model race (2026-11-30, design/look-lab/model-race-queue.json): timed pulls, by its own script
if (queue.race) {
  await import('./model-race.mjs');
  process.exit(0);
}
// the Flash tuning (2026-12-01, design/look-lab/flash-queue.json): Flash pulls + the klein skin pass, timed, by its own script
if (queue.flash) {
  await import('./flash-tuning.mjs');
  process.exit(0);
}
// the bati kami touch on Seedream 5.0 Flash (2026-12-01, design/look-lab/bati-flash-queue.json): timed pulls + model cut
if (queue.batiFlash) {
  await import('./bati-flash.mjs');
  process.exit(0);
}
const OUT = queue.out ?? 'design/look-lab';
mkdirSync(OUT, { recursive: true });
const redo = new Set(queue.redo ?? []);
const todo = queue.items.filter((x) => redo.has(x.id) || !existsSync(join(OUT, `${x.id}.jpg`)));
const mime = (p) => (/\.png$/i.test(p) ? 'image/png' : /\.webp$/i.test(p) ? 'image/webp' : 'image/jpeg');
const GEMINI = { gemini: 'gemini-2.5-flash-image', 'gemini-pro': 'gemini-3-pro-image-preview' };

async function seedream(x) {
  const res = await fetch('https://api.runware.ai/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.RUNWARE_API_KEY}` },
    body: JSON.stringify([
      {
        taskType: 'imageInference',
        taskUUID: randomUUID(),
        model: x.model ?? 'bytedance:seedream@5.0-pro',
        positivePrompt: x.prompt.slice(0, 3000),
        width: x.w ?? (x.model ? 1024 : 1536),
        height: x.h ?? (x.model ? 1024 : 1536),
        numberResults: 1,
        outputType: 'URL',
        outputFormat: 'JPG',
        includeCost: true,
        ...(x.refs?.length ? { referenceImages: x.refs.map((p) => `data:${mime(p)};base64,${readFileSync(p).toString('base64')}`) } : {}),
      },
    ]),
    signal: AbortSignal.timeout(300_000),
  });
  const j = await res.json().catch(() => ({}));
  // (a 500 can still carry the finished picture: 2026-11-30, two references)
  if (j.errors?.length || (!res.ok && !j.data?.[0]?.imageURL)) throw new Error(`${res.status} ${JSON.stringify(j.errors ?? j).slice(0, 300)}`);
  let d = j.data?.[0];
  // a picture still being made comes back without its URL: ask for it by its task
  for (let k = 0; d && !d.imageURL && k < 60; k++) {
    await new Promise((r) => setTimeout(r, 3000));
    const p = await fetch('https://api.runware.ai/v1', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.RUNWARE_API_KEY}` },
      body: JSON.stringify([{ taskType: 'getResponse', taskUUID: d.taskUUID }]),
    }).then((r) => r.json()).catch(() => ({}));
    if (p.errors?.length) throw new Error(JSON.stringify(p.errors).slice(0, 300));
    d = (p.data ?? []).find((y) => y.taskUUID === d.taskUUID) ?? d;
  }
  if (!d?.imageURL) throw new Error(`no image: ${JSON.stringify(j).slice(0, 300)}`);
  return { data: Buffer.from(await (await fetch(d.imageURL)).arrayBuffer()), yen: (d.cost ?? 0) * 150 };
}

async function gemini(x) {
  const model = GEMINI[x.engine];
  const parts = [...(x.refs ?? []).map((p) => ({ inlineData: { mimeType: mime(p), data: readFileSync(p).toString('base64') } })), { text: x.prompt }];
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseModalities: ['IMAGE'] } }),
    signal: AbortSignal.timeout(300_000),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(j.error ?? j).slice(0, 300)}`);
  const d = (j.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData?.data);
  if (!d) throw new Error(`no image: ${JSON.stringify(j).slice(0, 300)}`);
  return { data: Buffer.from(d.inlineData.data, 'base64'), yen: x.engine === 'gemini' ? 6 : 20 };
}

const log = [];
let yen = 0;
const waits = (x) => (x.refs ?? []).some((r) => !existsSync(r) && todo.some((y) => y !== x && join(OUT, `${y.id}.jpg`) === r));
let left = todo;
while (left.length) {
  const batch = left.filter((x) => !waits(x));
  if (!batch.length) break;
  left = left.filter((x) => !batch.includes(x));
  let next = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < batch.length) {
        const x = batch[next++];
        try {
          const r = await (x.engine === 'seedream' || x.engine === 'runware' ? seedream(x) : gemini(x));
          mkdirSync(dirname(join(OUT, `${x.id}.jpg`)), { recursive: true });
          writeFileSync(join(OUT, `${x.id}.jpg`), r.data);
          yen += r.yen;
          log.push(`- ✅ ${x.id} (${r.yen.toFixed(2)}円)`);
        } catch (e) {
          log.push(`- ❌ ${x.id}: ${String(e).slice(0, 300)}`);
        }
      }
    }),
  );
}
for (const x of left) log.push(`- ⏸ ${x.id}: 元の絵ができなかったので次回`);
if (redo.size) writeFileSync(QUEUE, JSON.stringify({ ...queue, redo: [] }, null, 2) + '\n');
const report = [`# Look lab — ${new Date().toISOString()}`, '', `${todo.length}枚 / 約${Math.round(yen)}円`, '', ...log.sort(), ''].join('\n');
writeFileSync(join(OUT, 'last-run.md'), report);
console.log(report);
