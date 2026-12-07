#!/usr/bin/env node
// Placeholder show-mode beats with ACE-Step v1.5 XL SFT (client 2026-12-07: the models all sounded cheap; until the
// client brings the production beats, make the best placeholders ACE-Step can, by careful prompting). Instrumental only.
//   node scripts/show-modes/beat-ace.mjs <queue.json> <outDir> [round]
// queue.json: [{ id, mode, round, bpm, key, prompt, negative?, duration?, steps?, cfg?, seed? }]
// Key: RUNWARE_API_KEY (or a placeholder when the network proxy injects it). MAX_YEN caps the whole ledger (default 60).
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY || 'proxy-injected';
const YEN = Number(process.env.USD_YEN ?? 155);
const MAX_YEN = Number(process.env.MAX_YEN ?? 60);
const EXPECT_USD = 0.011;
const [queuePath, out = 'design/beats/ace', round] = process.argv.slice(2);
const queue = JSON.parse(readFileSync(queuePath, 'utf8')).filter((q) => !round || String(q.round) === String(round));

export const NEG =
  'vocals, singing, voice, rap, lyrics, choir, speech, spoken word, humming, low quality, lo-fi, muffled, muddy, ' +
  'distorted, clipping, amateur, noisy, out of tune, off-beat, sloppy timing, long silence, fade in';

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

async function make(q) {
  const taskUUID = randomUUID();
  await call([{
    taskType: 'audioInference', taskUUID, model: 'runware:ace-step@v1.5-xl-sft',
    positivePrompt: q.prompt, negativePrompt: q.negative ?? NEG,
    duration: q.duration ?? 90, steps: q.steps ?? 60, CFGScale: q.cfg ?? 7, ...(q.seed != null ? { seed: q.seed } : {}),
    settings: { bpm: q.bpm, keyScale: q.key, timeSignature: 4, lyrics: '[instrumental]', vocalLanguage: 'unknown' },
    outputType: 'URL', outputFormat: 'MP3', audioSettings: { bitrate: 320, sampleRate: 44100, channels: 2 },
    includeCost: true, deliveryMethod: 'async', numberResults: 1,
  }]);
  for (let k = 0; k < 80; k++) {
    await new Promise((r) => setTimeout(r, 4000));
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
for (const q of queue) {
  if (ledger.some((r) => r.id === q.id && r.file)) continue;
  if (spent() + EXPECT_USD * YEN > MAX_YEN) { console.log(`STOP before ${q.id}: ¥${spent().toFixed(1)} spent, cap ¥${MAX_YEN}`); break; }
  const dir = join(out, q.id);
  mkdirSync(dir, { recursive: true });
  try {
    const t0 = Date.now();
    const r = await make(q);
    const file = join(dir, 'track.mp3');
    writeFileSync(file, Buffer.from(await (await fetch(r.url, { signal: AbortSignal.timeout(120_000) })).arrayBuffer()));
    ledger.push({ id: q.id, mode: q.mode, round: q.round, bpmAsked: q.bpm, key: q.key, seed: r.seed, cost: r.cost, yen: r.cost != null ? +(r.cost * YEN).toFixed(2) : null, ms: Date.now() - t0, file });
    console.log(`OK ${q.id} $${r.cost} total ¥${spent().toFixed(1)}`);
  } catch (e) {
    ledger.push({ id: q.id, mode: q.mode, error: String(e).slice(0, 300) });
    console.log(`FAIL ${q.id}: ${String(e).slice(0, 300)}`);
  }
  writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
}
console.log(`done, ¥${spent().toFixed(1)}`);
