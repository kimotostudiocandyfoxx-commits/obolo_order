#!/usr/bin/env node
// Trial ride BGMs (client 2026-12-08: 「旅に出るとき…モダンな四つ打ち、ダンスミュージック、速いやつ。若者に受けそうなやつ」).
// One ACE-Step take and one MiniMax Music 2.6 instrumental take per ride, from scripts/show-modes/ride-bgm-queue.json.
//   node scripts/show-modes/ride-bgm.mjs <queue.json> <outDir> [id ...]
// Writes <outDir>/<id>/track.mp3 and <outDir>/ledger.json in the shape beat-ace-tools.py `measure` reads.
// Key: RUNWARE_API_KEY (or a placeholder when the network proxy injects it). MAX_YEN caps the whole ledger (default 400).
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY || 'proxy-injected';
const YEN = Number(process.env.USD_YEN ?? 155);
const MAX_YEN = Number(process.env.MAX_YEN ?? 400);
const [queuePath, out = 'out/ride-bgm', ...only] = process.argv.slice(2);
const queue = JSON.parse(readFileSync(queuePath, 'utf8')).filter((q) => !only.length || only.includes(q.id));

const NEG =
  'vocals, singing, voice, rap, lyrics, choir, speech, spoken word, humming, low quality, lo-fi, muffled, muddy, ' +
  'distorted, clipping, amateur, noisy, out of tune, off-beat, sloppy timing, long silence, fade in, slow tempo, half-time';

const ENGINES = {
  ace: {
    air: 'runware:ace-step@v1.5-xl-sft', expectUsd: 0.012,
    task: (q) => ({
      positivePrompt: q.ace, negativePrompt: NEG, duration: 90, steps: 60, CFGScale: 7,
      settings: { bpm: q.bpm, keyScale: q.key, timeSignature: 4, lyrics: '[instrumental]', vocalLanguage: 'unknown' },
    }),
  },
  minimax: {
    air: 'minimax:music@2.6', expectUsd: 0.15,
    // lyrics may not be sent together with instrumental (400)
    task: (q) => ({ positivePrompt: q.minimax, settings: { instrumental: true } }),
  },
};

async function call(tasks) {
  const res = await fetch('https://api.runware.ai/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify(tasks),
    signal: AbortSignal.timeout(120_000),
  });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 400)}`);
  return j.data ?? [];
}

async function make(engine, q) {
  const taskUUID = randomUUID();
  await call([{
    taskType: 'audioInference', taskUUID, model: engine.air,
    outputType: 'URL', outputFormat: 'MP3', audioSettings: { bitrate: 256, sampleRate: 44100, channels: 2 },
    includeCost: true, deliveryMethod: 'async', numberResults: 1, ...engine.task(q),
  }]);
  for (let k = 0; k < 90; k++) {
    await new Promise((r) => setTimeout(r, 5000));
    const d = (await call([{ taskType: 'getResponse', taskUUID }])).find((r) => r.taskUUID === taskUUID);
    if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 400));
    const url = d?.audioURL ?? d?.audioUrl ?? d?.URL;
    if (url) return { url, cost: d.cost ?? null, seed: d.seed ?? null };
  }
  throw new Error('timeout');
}

mkdirSync(out, { recursive: true });
const ledgerPath = join(out, 'ledger.json');
const ledger = existsSync(ledgerPath) ? JSON.parse(readFileSync(ledgerPath, 'utf8')) : [];
const spent = () => ledger.reduce((s, r) => s + (r.cost ?? 0) * YEN, 0);
const jobs = queue.flatMap((q) => Object.keys(ENGINES).map((e) => ({ q, e, id: `${q.id}-${e}` })));
// both engines of all rides in parallel, a few at a time (each take waits 1–2 minutes on Runware)
const todo = jobs.filter((j) => !ledger.some((r) => r.id === j.id && r.file));
let next = 0;
async function worker() {
  while (next < todo.length) {
    const { q, e, id } = todo[next++];
    const engine = ENGINES[e];
    if (spent() + engine.expectUsd * YEN > MAX_YEN) { console.log(`SKIP ${id}: cap ¥${MAX_YEN}`); continue; }
    const dir = join(out, id);
    mkdirSync(dir, { recursive: true });
    try {
      const t0 = Date.now();
      const r = await make(engine, q);
      const file = join(dir, 'track.mp3');
      writeFileSync(file, Buffer.from(await (await fetch(r.url, { signal: AbortSignal.timeout(120_000) })).arrayBuffer()));
      ledger.push({ id, ride: q.id, mode: q.ride, engine: e, bpmAsked: q.bpm, key: q.key, seed: r.seed, cost: r.cost, yen: r.cost != null ? +(r.cost * YEN).toFixed(2) : null, ms: Date.now() - t0, file });
      console.log(`OK ${id} $${r.cost} (${Math.round((Date.now() - t0) / 1000)} s) total ¥${spent().toFixed(1)}`);
    } catch (err) {
      ledger.push({ id, ride: q.id, mode: q.ride, engine: e, error: String(err).slice(0, 300) });
      console.log(`FAIL ${id}: ${String(err).slice(0, 300)}`);
    }
    writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);
console.log(`done, ¥${spent().toFixed(1)}`);
