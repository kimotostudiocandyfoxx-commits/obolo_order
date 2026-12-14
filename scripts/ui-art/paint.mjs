#!/usr/bin/env node
/**
 * UI art (client request 2026-10-12: "イケてる UI"; default model Seedream 5.0 Pro, an item's `model` overrides it): the pictures a screen is built
 * from — the Venus DJ's jog wheel, knob caps, metal, backdrop… Run by .github/workflows/ui-art.yml when
 * design/ui-art-queue.json changes.
 *
 * Each queue item: { id, prompt, w, h, size: [w, h], refs?: [paths], always?: false } — painted at w×h, saved at `size`
 * (nothing above 720p, docs/media.md) as apps/web/public/<dir>/<id>.jpg. An id is painted once; "redo": [ids]
 * repaints. `refs` (or the queue's own `refs`) are style / character reference images.
 *
 *   node scripts/ui-art/paint.mjs [queue file]   (default design/ui-art-queue.json; the story uses
 *   design/story-art-queue.json)
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const KEY = process.env.SEEDREAM_API_KEY;
if (!KEY) throw new Error('SEEDREAM_API_KEY is not set');
const QUEUE = process.argv[2] ?? 'design/ui-art-queue.json';
const queue = JSON.parse(readFileSync(QUEUE, 'utf8'));
const mime = (p) => (/\.png$/i.test(p) ? 'image/png' : /\.webp$/i.test(p) ? 'image/webp' : 'image/jpeg');
const dataUri = (p) => `data:${mime(p)};base64,${readFileSync(p).toString('base64')}`;
const OUT = join('apps/web/public', queue.dir ?? 'ui-art');
mkdirSync(OUT, { recursive: true });
const redo = new Set(queue.redo ?? []);
// at most MAX_PICTURES a run (default 20): a big batch while Runware's balance is low gets refused for the reserved
// credit (concurrentRequestLimitExceeded, 2026-10-28); the rest stays for the next run
const todo = queue.items.filter((x) => redo.has(x.id) || !existsSync(join(OUT, `${x.id}.jpg`))).slice(0, Number(process.env.MAX_PICTURES ?? 40));

// `zoomFrom: { id, scale, vpy }` (client 2026-12-13, the course's horizon chain): the item's first reference is a crop of
// the picture `id` painted earlier (in this run or before) around its vanishing point (scale of the frame, vanishing point
// at vpy of the height), scaled back to the item's w×h — "the view a few seconds later on the same flight"
const zoomSrc = (x) => join(OUT, `${x.id}-src.jpg`);
const zoomReady = (x) => {
  if (!x.zoomFrom) return true;
  if (existsSync(zoomSrc(x))) return true;
  const from = join(OUT, `${x.zoomFrom.id}.jpg`);
  if (!existsSync(from)) return false;
  const s = x.zoomFrom.scale ?? 0.65;
  const v = x.zoomFrom.vpy ?? 0.32;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', from, '-vf', `crop=iw*${s}:ih*${s}:(iw-iw*${s})/2:ih*${v}-ih*${s}*${v},scale=${x.w}:${x.h}:flags=lanczos`, '-q:v', '2', zoomSrc(x)]);
  return true;
};
const refsOf = (x) => [...(x.zoomFrom && zoomReady(x) ? [zoomSrc(x)] : []), ...(x.refs ?? queue.refs ?? [])].filter(existsSync);

// a picture still being made: ask for it by its task until it is there (the answer came with no picture and
// "processing" — 2026-10-29: about half a run failed as "Failed to parse URL from undefined")
async function waitFor(taskUUID) {
  for (let k = 0; k < 36; k++) {
    await new Promise((r) => setTimeout(r, 5000));
    const res = await fetch('https://api.runware.ai/v1', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
      body: JSON.stringify([{ taskType: 'getResponse', taskUUID }]),
      signal: AbortSignal.timeout(60_000),
    });
    const j = await res.json().catch(() => ({}));
    if (j.errors?.length) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 300)}`);
    const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID);
    if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 300));
    if (d?.imageURL) return d;
  }
  throw new Error('the picture did not come back in time (Timeout)');
}

async function paint(x) {
  // upscaleFrom: a picture already made, only enlarged by Runware's upscaler (no painting): saved as <id>.jpg
  // (client 2026-12-14, the member look's sheets: the same painting, sharper, every layer enlarged alike so they still line up)
  if (x.upscaleFrom) {
    const taskUUID = randomUUID();
    const res = await fetch('https://api.runware.ai/v1', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
      body: JSON.stringify([{ taskType: 'imageUpscale', taskUUID, inputImage: dataUri(x.upscaleFrom), upscaleFactor: x.factor ?? 2, outputType: 'URL', outputFormat: 'PNG', includeCost: true, ...(x.upscaleModel ? { model: x.upscaleModel } : {}) }]),
      signal: AbortSignal.timeout(180_000),
    });
    const j = await res.json().catch(() => ({}));
    if (j.errors?.length || !res.ok) throw new Error(`upscale ${res.status} ${JSON.stringify(j.errors ?? j).slice(0, 300)}`);
    const d = j.data?.[0]?.imageURL ? j.data[0] : await waitFor(taskUUID);
    mkdirSync(dirname(join(OUT, x.id)), { recursive: true });
    const raw = join(OUT, `${x.id}.raw.png`);
    writeFileSync(raw, Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(60_000) })).arrayBuffer()));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-q:v', '2', join(OUT, `${x.id}.jpg`)]);
    rmSync(raw);
    return d.cost ?? 0;
  }
  // cutFrom: a picture that already exists, only cut out (no painting): copied as <id>.jpg, cut to <id>.png
  // (client 2026-12-07: the Uranus residents' goods photos, so they turn on the pedestal like members' goods)
  if (x.cutFrom) {
    mkdirSync(dirname(join(OUT, x.id)), { recursive: true });
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', x.cutFrom, '-q:v', '2', join(OUT, `${x.id}.jpg`)]);
    return removeBackground(join(OUT, `${x.id}.jpg`), join(OUT, `${x.id}.png`));
  }
  const taskUUID = randomUUID();
  const res = await fetch('https://api.runware.ai/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify([
      {
        taskType: 'imageInference',
        taskUUID,
        // an item may name another Runware model (the ship lab, client 2026-12-04: best vs cheap models)
        model: x.model ?? 'bytedance:seedream@5.0-pro',
        // always: false — a picture that edits its first ref (the place kept exactly) skips the queue's style line
        positivePrompt: `${x.prompt} ${x.always === false ? '' : (queue.always ?? '')}`.slice(0, 3000),
        width: x.w,
        height: x.h,
        numberResults: 1,
        outputType: 'URL',
        // png: true — the picture comes as PNG and is kept as a JPEG without colour subsampling (4:4:4), so a
        // chroma-key green edge stays sharp (scripts/kimorin/build.py)
        // background: 'transparent' (GPT-Image, the gacha bake-off 2026-12-08): PNG, kept beside the JPEG as <id>.alpha.png
        outputFormat: queue.png || x.background === 'transparent' ? 'PNG' : 'JPG',
        includeCost: true,
        // OpenAI's GPT-Image models on Runware (client 2026-12-05 lab, design/gpt-test-art-queue.json) take their
        // pictures under `inputs` — `mask` (white = edit, the same size as the first ref) — and a quality tier
        // adStyle: true (the AC level-up test, 2026-12-12) — sent exactly like the ad film's scripts/mv-art/paint.mjs:
        // references at the top level and no quality tier (Runware's own default)
        ...(x.adStyle
          ? refsOf(x).length
            ? { referenceImages: refsOf(x).map(dataUri) }
            : {}
          : String(x.model ?? '').startsWith('openai:')
          ? {
              // a text-only picture sends no referenceImages (an empty list is refused, 2026-12-06)
              inputs: { ...(refsOf(x).length ? { referenceImages: refsOf(x).map(dataUri) } : {}), ...(x.mask ? { maskImage: dataUri(x.mask) } : {}) },
              settings: { ...((x.quality ?? queue.quality) === 'default' ? {} : { quality: x.quality ?? queue.quality ?? 'medium' }), ...(x.background ? { background: x.background } : {}) },
            }
          : refsOf(x).length
            ? { referenceImages: refsOf(x).map(dataUri) }
            : {}),
      },
    ]),
    signal: AbortSignal.timeout(180_000),
  });
  const j = await res.json().catch(() => ({}));
  // the service sometimes answers 500 with the finished picture in it (2026-10-26): take the picture
  const got = !j.errors?.length && j.data?.[0]?.imageURL;
  if ((!res.ok && !got) || j.errors?.length) throw new Error(`${res.status} ${JSON.stringify(j.errors ?? j).slice(0, 300)}`);
  const d = j.data?.[0]?.imageURL ? j.data[0] : await waitFor(taskUUID);
  // an id may hold a folder (art/review: V01/K01-a)
  mkdirSync(dirname(join(OUT, x.id)), { recursive: true });
  const raw = join(OUT, `${x.id}.raw.jpg`);
  const keepAlpha = x.background === 'transparent';
  writeFileSync(raw, Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(60_000) })).arrayBuffer()));
  const [w, h] = x.size;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-vf', `scale=${w}:${h}:flags=lanczos`, ...(queue.png ? ['-pix_fmt', 'yuvj444p'] : []), '-q:v', '2', join(OUT, `${x.id}.jpg`)]);
  if (keepAlpha) copyFileSync(raw, join(OUT, `${x.id}.alpha.png`));
  rmSync(raw);
  // cut: true (the queue or the item) — the background removed by Runware's background-removal model (the cut-out
  // checks' runware:109@1), kept next to it as <id>.png with its alpha (client 2026-12-05, the Mercury home's mini
  // boats: painted on a plain neutral background so no key colour bleeds into the boat)
  const cut = (x.cut ?? queue.cut) ? await removeBackground(join(OUT, `${x.id}.jpg`), join(OUT, `${x.id}.png`)) : 0;
  return (d.cost ?? 0) + cut;
}

async function removeBackground(src, dst) {
  const taskUUID = randomUUID();
  const res = await fetch('https://api.runware.ai/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify([{ taskType: 'removeBackground', taskUUID, model: queue.cutModel ?? 'runware:109@1', inputImage: dataUri(src), outputType: 'URL', outputFormat: 'PNG', includeCost: true }]),
    signal: AbortSignal.timeout(120_000),
  });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length || !res.ok) throw new Error(`cut ${res.status} ${JSON.stringify(j.errors ?? j).slice(0, 300)}`);
  const d = j.data?.[0]?.imageURL ? j.data[0] : await waitFor(taskUUID);
  writeFileSync(dst, Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(60_000) })).arrayBuffer()));
  return d.cost ?? 0;
}

const log = [];
let yen = 0;
// client 2026-12-06 (the rooms ran ¥1,325 against ¥750): a hard stop on what a run may spend.
//  - MAX_YEN (env; else the queue's maxYen): no new picture starts once this run's real cost (plus the pictures already
//    in flight at the average so far) would reach it
//  - the queue's budgetYen with its ledger: the same stop across runs — what the ledger already holds for this queue's
//    pictures counts too
//  - EXPECT_YEN (env; else the queue's expectYen): after the first 3 pictures, an average more than 30% over it stops
//    the run and says so (the price was not what was quoted)
//  - the running cost is printed every PROGRESS_EVERY pictures (default 10)
const MAX_YEN = Number(process.env.MAX_YEN || queue.maxYen || 0) || Infinity;
const EXPECT_YEN = Number(process.env.EXPECT_YEN || queue.expectYen || 0) || 0;
const PROGRESS_EVERY = Number(process.env.PROGRESS_EVERY || 10);
const ids = new Set(queue.items.map((x) => x.id));
const before =
  queue.budgetYen && queue.ledger && existsSync(queue.ledger)
    ? readFileSync(queue.ledger, 'utf8')
        .split('\n')
        .map((l) => l.match(/^\|[^|]*\|\s*([^|]+?)\s*\|\s*約?([\d.]+)円/))
        .filter((m) => m && ids.has(m[1]))
        .reduce((a, m) => a + Number(m[2]), 0)
    : 0;
const BUDGET = queue.budgetYen ? Number(queue.budgetYen) - before : Infinity;
const cap = Math.min(MAX_YEN, BUDGET);
let done = 0;
let flying = 0;
let stopped = '';
const avg = () => (done ? yen / done : EXPECT_YEN);
const stopFor = () => {
  if (stopped) return stopped;
  if (yen + flying * avg() >= cap) stopped = `費用の上限で止めました（この回 約${Math.round(yen)}円 / 上限 約${Math.round(cap)}円${before ? `、これまで 約${Math.round(before)}円` : ''}）`;
  else if (EXPECT_YEN && done >= 3 && avg() > EXPECT_YEN * 1.3) stopped = `1枚の費用が見込みより高いので止めました（平均 約${avg().toFixed(1)}円 / 見込み 約${EXPECT_YEN}円）`;
  if (stopped) console.log(`STOP: ${stopped}`);
  return stopped;
};
if (cap <= 0) stopped = `予算をもう使い切っています（これまで 約${Math.round(before)}円 / 予算 約${queue.budgetYen}円）`;
// the job is stopped at 30 minutes and then saves nothing it had not finished: stop starting new pictures at
// 22 minutes; what is left (and what failed) stays in redo for the next run (2026-10-27: a stuck task ate a run)
const START = Date.now();
const late = () => Date.now() - START > Number(process.env.LATE_MINUTES ?? 22) * 60_000;
const failed = new Set();
// what each picture cost, kept in the queue's ledger (the review queue: art/review/saturn/rounds/art-costs.md)
const spent = [];
// a few at a time: a burst of tasks is what made Runware time out (504)
const retry = (x, n) => paint(x).catch((e) => (n > 0 && !late() && /504|Timeout|timeout|abort|concurrentRequestLimitExceeded/i.test(String(e)) ? new Promise((r) => setTimeout(r, 8000)).then(() => retry(x, n - 1)) : Promise.reject(e)));
// in passes: a picture that edits one painted in this run (its ref still missing) waits for the next pass
// (an edit of a transparent picture names its <id>.alpha.png: it waits the same way)
const waits = (x) => (x.zoomFrom && !zoomReady(x) && todo.some((y) => y.id === x.zoomFrom.id)) || (x.refs ?? []).some((r) => !existsSync(r) && todo.some((y) => y !== x && [join(OUT, `${y.id}.jpg`), join(OUT, `${y.id}.alpha.png`)].includes(r)));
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
        if (late()) {
          failed.add(x.id);
          log.push(`- ⏸ ${x.id}: 時間切れ、次回`);
          continue;
        }
        if (stopFor()) {
          failed.add(x.id);
          log.push(`- ⏹ ${x.id}: 止めたので次回`);
          continue;
        }
        flying++;
        try {
          const t0 = Date.now();
          const y = (await retry(x, 1)) * 150;
          const secs = ((Date.now() - t0) / 1000).toFixed(1);
          yen += y;
          done++;
          if (done % PROGRESS_EVERY === 0) console.log(`… ${done}枚 / 約${Math.round(yen)}円（平均 約${avg().toFixed(1)}円）`);
          spent.push(`| ${new Date().toISOString().slice(0, 16)} | ${x.id} | 約${y.toFixed(1)}円 |`);
          // the seconds (paint + download + cut) and the yen per picture: the model bake-off reads latency from here
          log.push(`- ✅ ${x.id} (${secs}s, 約${y.toFixed(1)}円)`);
        } catch (e) {
          failed.add(x.id);
          log.push(`- ❌ ${x.id}: ${String(e).slice(0, 300)}`);
        } finally {
          flying--;
        }
      }
    }),
  );
}
// what waits on a picture that failed stays for the next run
for (const x of left) {
  failed.add(x.id);
  log.push(`- ⏸ ${x.id}: 元の絵ができなかったので次回`);
}
// redo is done once: keep only what was not painted (failed, waiting, out of time)
if ((queue.redo ?? []).length) writeFileSync(QUEUE, JSON.stringify({ ...queue, redo: (queue.redo ?? []).filter((id) => failed.has(id)) }, null, 2) + '\n');
const report = [`# UI art — ${new Date().toISOString()}`, '', `${[...new Set(todo.map((x) => (x.cutFrom ? 'runware:109@1 (cut only)' : x.upscaleFrom ? 'imageUpscale' : (x.model ?? 'bytedance:seedream@5.0-pro'))))].join(', ')} / ${todo.length}枚 / 約${Math.round(yen)}円`, ...(stopped ? ['', `**${stopped}**`] : []), '', ...log.sort(), ''].join('\n');
writeFileSync(join(OUT, 'last-run.md'), report);
if (queue.ledger && spent.length) {
  const head = existsSync(queue.ledger) ? readFileSync(queue.ledger, 'utf8') : '# 止め絵の費用（1枚ごと）\n\n| 日時 (UTC) | 絵 | 費用 |\n|---|---|---|\n';
  writeFileSync(queue.ledger, `${head.trimEnd()}\n${spent.join('\n')}\n`);
}
if (stopped) console.log(`::warning::${stopped}`);
console.log(report);
