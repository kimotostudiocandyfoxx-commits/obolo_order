#!/usr/bin/env node
// Beat pilot (client 2026-12-07): the same three mode briefs made by each music model on Runware, to pick a model by ear
// before making 10–20 beats per mode. Instrumental only (the kororins' voices go on top).
//   node scripts/show-modes/beat-pilot.mjs <outDir> [briefId ...]
// Key: RUNWARE_API_KEY, or a placeholder when the network proxy injects the real one. MAX_YEN stops the run (default 100).
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY || 'proxy-injected';
const YEN = Number(process.env.USD_YEN ?? 155);
const MAX_YEN = Number(process.env.MAX_YEN ?? 100);
const out = process.argv[2] ?? 'beats';
const only = process.argv.slice(3);

/** mode briefs — every one modern, fast, dance; each its own vibe (docs/show-modes/beat-pilot.md) */
export const BRIEFS = [
  {
    id: 'ageage', mode: 'アゲアゲ', bpm: 145, key: 'F minor',
    prompt:
      'Instrumental uplifting hard trance with an EDM festival drop, 145 BPM, four-on-the-floor punchy kick, rolling offbeat bass, ' +
      'huge bright supersaw leads, euphoric hands-up energy, pumping sidechain, short 4-bar intro then straight into the groove, ' +
      'modern clean mix, no vocals, no singing, no voice',
  },
  {
    id: 'rapper', mode: 'ラッパー', bpm: 140, key: 'G minor',
    prompt:
      'Instrumental modern trap drill beat, 140 BPM half-time feel, hard 808 bass slides, crisp rolling hi-hats, snappy snare, ' +
      'dark atmospheric trance pads and a haunting plucked lead, cypher beat for rappers, short intro, steady loopable groove, ' +
      'no vocals, no singing, no voice, no rap',
  },
  {
    id: 'race', mode: 'レース', bpm: 148, key: 'A minor',
    prompt:
      'Instrumental driving psytrance, 148 BPM, tight kick and galloping rolling bassline, acid 303 squelches, ' +
      'fast arpeggiated synths, high speed racing energy, builds and fills every 8 bars, short intro, ' +
      'modern festival psytrance mix, no vocals, no singing, no voice',
  },
];

const MODELS = [
  {
    id: 'acestep-xl-sft', air: 'runware:ace-step@v1.5-xl-sft', label: 'ACE-Step v1.5 XL SFT', expectUsd: 0.012,
    task: (b) => ({
      duration: 75, steps: 50, CFGScale: 7,
      negativePrompt: 'vocals, singing, voice, rap, lyrics, choir, speech',
      settings: { bpm: b.bpm, keyScale: b.key, timeSignature: 4, lyrics: '[instrumental]', vocalLanguage: 'unknown' },
    }),
  },
  {
    id: 'lyria-3-pro', air: 'google:lyria@3-pro', label: 'Lyria 3 Pro', expectUsd: 0.08,
    task: (b) => ({ positivePrompt: `${b.prompt}. Length about 75 seconds. Instrumental only.` }),
  },
  // the dearest last, so a capped run drops one of these before a cheaper one
  {
    id: 'minimax-2-6', air: 'minimax:music@2.6', label: 'MiniMax Music 2.6', expectUsd: 0.15,
    task: () => ({ settings: { instrumental: true, lyrics: '[Intro]\n[Inst]\n[Inst]\n[Inst]\n[Outro]' } }),
  },
];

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

async function make(model, brief) {
  const taskUUID = randomUUID();
  const task = {
    taskType: 'audioInference', taskUUID, model: model.air, positivePrompt: brief.prompt,
    outputType: 'URL', outputFormat: 'MP3', audioSettings: { bitrate: 320, sampleRate: 44100, channels: 2 },
    includeCost: true, deliveryMethod: 'async', numberResults: 1,
    ...model.task(brief),
  };
  await call([task]);
  for (let k = 0; k < 80; k++) {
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
for (const b of BRIEFS.filter((x) => !only.length || only.includes(x.id))) {
  for (const m of MODELS) {
    const name = `${m.id}__${b.id}`;
    if (ledger.some((r) => r.name === name && r.file)) continue;
    if (spent() + m.expectUsd * YEN > MAX_YEN) { console.log(`SKIP ${name}: ¥${spent().toFixed(1)} + ~¥${(m.expectUsd * YEN).toFixed(1)} would pass MAX_YEN ${MAX_YEN}`); continue; }
    const dir = join(out, name);
    mkdirSync(dir, { recursive: true });
    try {
      const t0 = Date.now();
      const r = await make(m, b);
      const file = join(dir, 'track.mp3');
      writeFileSync(file, Buffer.from(await (await fetch(r.url, { signal: AbortSignal.timeout(120_000) })).arrayBuffer()));
      ledger.push({ name, model: m.label, air: m.air, brief: b.id, mode: b.mode, bpmAsked: b.bpm, cost: r.cost, yen: r.cost != null ? +(r.cost * YEN).toFixed(2) : null, ms: Date.now() - t0, file });
      console.log(`OK ${name} $${r.cost} (${Math.round((Date.now() - t0) / 1000)} s) total ¥${spent().toFixed(1)}`);
    } catch (e) {
      ledger.push({ name, model: m.label, brief: b.id, error: String(e).slice(0, 300) });
      console.log(`FAIL ${name}: ${String(e).slice(0, 300)}`);
    }
    writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
  }
}
console.log(`done, ¥${spent().toFixed(1)}`);
