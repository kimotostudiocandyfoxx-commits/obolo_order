#!/usr/bin/env node
/**
 * 半月編 中級ムービー魔法 (client 2026-12-11, M-D001): a one-off check of Runware's cheap image-to-video (Seedance 1
 * class). Lists the Seedance models Runware has, then moves ONE still for 5 s on the cheapest Lite one (or the model
 * given in SEEDANCE_MODEL), at most two runs. Prints the model, the time and Runware's own cost; the clips go to
 * out/seedance/ (uploaded as the run's artifact). Dispatch only (.github/workflows/half-seedance-probe.yml).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const API = 'https://api.runware.ai/v1';
const call = async (tasks) => {
  const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(tasks) });
  const j = await r.json().catch(() => ({}));
  if (j.errors?.length) throw new Error(JSON.stringify(j.errors).slice(0, 600));
  return j.data ?? [];
};

// 1. what Seedance models Runware has (name, AIR id)
let found = [];
try {
  found = (await call([{ taskType: 'modelSearch', taskUUID: randomUUID(), search: 'seedance', limit: 30 }]))[0]?.results ?? [];
} catch (e) {
  console.log('modelSearch failed:', String(e).slice(0, 300));
}
for (const m of found) console.log(`model: ${m.air} — ${m.name} ${m.version ?? ''} ${m.category ?? ''}`);

const CANDIDATES = (process.env.SEEDANCE_MODEL || 'bytedance:2@1,bytedance:1@1').split(',').map((s) => s.trim()).filter(Boolean);
const STILL = process.env.STILL || 'apps/web/public/onboarding/s/bg-jupiter-a-1.jpg';
const image = `data:image/jpeg;base64,${readFileSync(STILL).toString('base64')}`;
mkdirSync('out/seedance', { recursive: true });
let runs = 0;
for (const model of CANDIDATES) {
  if (runs >= 2) break;
  runs++;
  const taskUUID = randomUUID();
  const t0 = Date.now();
  try {
    await call([
      {
        taskType: 'videoInference',
        taskUUID,
        model,
        positivePrompt: 'gentle anime film motion: soft light drifts, leaves sway, the camera slowly pushes in; keep the picture as it is',
        duration: 5,
        width: 864,
        height: 480,
        frameImages: [{ inputImage: image, frame: 'first' }],
        outputFormat: 'MP4',
        includeCost: true,
        deliveryMethod: 'async',
      },
    ]);
    for (;;) {
      await new Promise((r) => setTimeout(r, 5000));
      const d = (await call([{ taskType: 'getResponse', taskUUID }])).find((x) => x.taskUUID === taskUUID);
      if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 400));
      if (d?.videoURL) {
        const bytes = Buffer.from(await (await fetch(d.videoURL)).arrayBuffer());
        const f = `out/seedance/${model.replace(/[^a-z0-9]+/gi, '-')}.mp4`;
        writeFileSync(f, bytes);
        console.log(`RESULT model=${model} seconds=${Math.round((Date.now() - t0) / 1000)} costUsd=${d.cost ?? 'n/a'} bytes=${bytes.length} file=${f}`);
        break;
      }
      if (Date.now() - t0 > 240_000) throw new Error('timeout');
    }
  } catch (e) {
    console.log(`FAILED model=${model}: ${String(e).slice(0, 400)}`);
  }
}
