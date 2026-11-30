#!/usr/bin/env node
/**
 * Look gacha model race (client 2026-11-30): a "good middle" painter between Seedream 5.0 Pro (≈ ¥29 a pull of four) and
 * the live FLUX.2 klein 4B. Every model paints the SAME pulls; a pull is fired the way the app's pick4 does it
 * (apps/api/src/look/steps.service.ts: four Runware requests at once, Promise.allSettled; a request refused with
 * concurrentRequestLimitExceeded tried again after 4 s / 8 s like packages/ai images.ts RunwareImageProvider), and each
 * picture is cut by the background-removal model (runware:109@1, the API's CUTOUT_MODEL) as soon as it is back, also at
 * once. Timed: each picture's paint and cut seconds, and the wall clock of the whole pull (painting + cut). (The vision
 * check and the store of the app's cut ladder are not in it.)
 *
 * Queue (design/look-lab/model-race-queue.json, written by gacha-queue.mjs 5; handed over by run.mjs because it has
 * "race": true): { race, out, models: [{ slug, model, sizes: [[w, h], …], pulls?: [index …] }], pulls: [[{ id, prompt, refs }] × 4] }.
 * A model paints only its `pulls` (all when absent); a pull already painted is not painted again (its timing is kept).
 * A model whose pictures are all there is skipped ("redo": [slug] paints it again). Writes <out>/<slug>/<id>.jpg and
 * <out>/race.json (the timings, the costs and the errors per model).
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const QUEUE = process.argv[2] ?? 'design/look-lab/model-race-queue.json';
const q = JSON.parse(readFileSync(QUEUE, 'utf8'));
const OUT = q.out ?? 'design/look-lab/models';
const YEN = 150;
const KEY = process.env.RUNWARE_API_KEY;
mkdirSync(OUT, { recursive: true });
const racePath = join(OUT, 'race.json');
const race = existsSync(racePath) ? JSON.parse(readFileSync(racePath, 'utf8')) : {};
const redo = new Set(q.redo ?? []);
const mime = (p) => (/\.png$/i.test(p) ? 'image/png' : 'image/jpeg');
const sec = (t0) => Math.round((performance.now() - t0) / 100) / 10;

async function call(tasks, timeoutMs = 180_000) {
  const res = await fetch('https://api.runware.ai/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify(tasks),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const j = await res.json().catch(() => ({}));
  return { res, j };
}

/** one picture, as the app asks for it; returns { data, cost, s, tries } */
async function paint(m, x, size) {
  const tries = [];
  for (let k = 0; ; k++) {
    const t0 = performance.now();
    const uuid = randomUUID();
    const task = {
      taskType: 'imageInference',
      taskUUID: uuid,
      model: m.model,
      positivePrompt: x.prompt.slice(0, 3000),
      width: size[0],
      height: size[1],
      numberResults: 1,
      outputType: 'URL',
      outputFormat: 'JPG',
      includeCost: true,
      referenceImages: x.refs.slice(0, m.maxRefs ?? 4).map((p) => `data:${mime(p)};base64,${readFileSync(p).toString('base64')}`),
    };
    try {
      const { res, j } = await call([task]);
      let d = j.data?.[0];
      if (j.errors?.length || (!res.ok && !d?.imageURL)) throw new Error(`${res.status} ${JSON.stringify(j.errors ?? j).slice(0, 400)}`);
      for (let n = 0; d && !d.imageURL && n < 60; n++) {
        await new Promise((r) => setTimeout(r, 2000));
        const p = (await call([{ taskType: 'getResponse', taskUUID: uuid }], 30_000)).j;
        if (p.errors?.length) throw new Error(JSON.stringify(p.errors).slice(0, 400));
        d = (p.data ?? []).find((y) => y.taskUUID === uuid) ?? d;
      }
      if (!d?.imageURL) throw new Error(`no image: ${JSON.stringify(j).slice(0, 300)}`);
      const data = Buffer.from(await (await fetch(d.imageURL)).arrayBuffer());
      tries.push({ s: sec(t0), ok: true });
      return { data, cost: d.cost ?? 0, s: sec(t0), tries };
    } catch (e) {
      const err = String(e).slice(0, 400);
      tries.push({ s: sec(t0), error: err });
      if (k >= 2 || !/concurrentRequestLimitExceeded/.test(err)) throw Object.assign(new Error(err), { tries });
      await new Promise((r) => setTimeout(r, 4000 * (k + 1)));
    }
  }
}

/** the background-removal model's cut (the API's runwareCutoutTask); returns { png, cost, s } */
async function cut(data) {
  const t0 = performance.now();
  const uuid = randomUUID();
  const { res, j } = await call([{ taskType: 'removeBackground', taskUUID: uuid, model: 'runware:109@1', inputImage: `data:image/jpeg;base64,${data.toString('base64')}`, outputType: 'URL', outputFormat: 'PNG', includeCost: true }], 60_000);
  const d = j.data?.[0];
  if (!res.ok || j.errors?.length || !d?.imageURL) throw new Error(`cut ${res.status} ${JSON.stringify(j.errors ?? j).slice(0, 300)}`);
  const png = Buffer.from(await (await fetch(d.imageURL)).arrayBuffer());
  return { png, cost: d.cost ?? 0, s: sec(t0) };
}

const log = [];
let yenAll = 0;
for (const m of q.models) {
  const dir = join(OUT, m.slug);
  mkdirSync(dir, { recursive: true });
  const mine = (m.pulls ?? q.pulls.map((_, i) => i)).filter((i) => q.pulls[i]);
  const todo = mine.filter((i) => redo.has(m.slug) || !q.pulls[i].every((x) => existsSync(join(dir, `${x.id}.jpg`))));
  if (!todo.length) continue;
  // the size: the first of `sizes` the model takes (a refused size is answered at once and tried with the next)
  const before = race[m.slug] && !redo.has(m.slug) ? race[m.slug] : null;
  const r = before ?? { model: m.model, pulls: [], errors: [], size: null, yen: 0, cutYen: 0 };
  let sizes = r.size ? [r.size] : [...m.sizes];
  for (const pi of todo) {
    const pull = q.pulls[pi];
    const t0 = performance.now();
    const pics = await Promise.allSettled(
      pull.map(async (x) => {
        let p;
        for (;;) {
          const size = r.size ?? sizes[0];
          try {
            p = await paint(m, x, size);
            r.size = size;
            break;
          } catch (e) {
            // a size the model refuses: the next one (only while no size has worked)
            if (!r.size && sizes.length > 1 && /dimension|width|height|size|resolution|aspect|multiple/i.test(String(e))) {
              if (sizes[0] === size) sizes = sizes.slice(1);
              r.errors.push(`${x.id}: size ${size.join('x')} refused: ${String(e).slice(0, 200)}`);
              continue;
            }
            throw e;
          }
        }
        writeFileSync(join(dir, `${x.id}.jpg`), p.data);
        let c = null;
        try {
          c = await cut(p.data); // timed only: the sheets' masks come from cut-masks.yml (a full RGBA PNG each is too heavy for git)
        } catch (e) {
          r.errors.push(`${x.id}: ${String(e).slice(0, 300)}`);
        }
        return { id: x.id, paintS: p.s, cutS: c?.s ?? null, doneS: sec(t0), yen: p.cost * YEN, cutYen: (c?.cost ?? 0) * YEN, tries: p.tries };
      }),
    );
    const wall = sec(t0);
    const got = pics.filter((x) => x.status === 'fulfilled').map((x) => x.value);
    for (const x of pics) if (x.status === 'rejected') r.errors.push(`pull ${pi + 1}: ${String(x.reason).slice(0, 400)}`);
    r.pulls.push({ pull: pi, wall, pictures: got });
    for (const g of got) {
      r.yen += g.yen;
      r.cutYen += g.cutYen;
    }
    log.push(`- ${m.slug} pull ${pi + 1}: ${got.length}/4 in ${wall} s (paint ${got.map((g) => g.paintS).join(' / ')} s; cut ${got.map((g) => g.cutS).join(' / ')} s)`);
  }
  r.concurrencyRefused = r.pulls.some((p) => p.pictures.some((g) => g.tries.some((t) => /concurrentRequestLimitExceeded/.test(t.error ?? '')))) || r.errors.some((e) => /concurrentRequestLimitExceeded/.test(e));
  race[m.slug] = r;
  yenAll += r.yen + r.cutYen;
  log.push(`- ${m.slug}: ¥${r.yen.toFixed(1)} (+ cut ¥${r.cutYen.toFixed(2)}) ${r.errors.length ? `— ${r.errors.length} errors: ${r.errors[0].slice(0, 200)}` : ''}`);
  writeFileSync(racePath, JSON.stringify(race, null, 1) + '\n');
}
if (redo.size) writeFileSync(QUEUE, JSON.stringify({ ...q, redo: [] }, null, 2) + '\n');
const report = [`# Model race — ${new Date().toISOString()}`, '', `約${Math.round(yenAll)}円`, '', ...log, ''].join('\n');
writeFileSync(join(OUT, 'last-run.md'), report);
console.log(report);
