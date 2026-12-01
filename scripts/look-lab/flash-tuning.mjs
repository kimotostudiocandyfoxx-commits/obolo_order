#!/usr/bin/env node
/**
 * Flash tuning (client 2026-12-01): paints design/look-lab/flash-queue.json (scripts/look-lab/flash-queue.mjs), handed
 * over by run.mjs ("flash": true). Each pull is fired like the app's pick4: four Seedream 5.0 Flash requests at once;
 * as soon as a picture is back it is cut by the background-removal model (runware:109@1) AND, at the same time, edited
 * by FLUX.2 klein 4B (the skin pass) whose result is cut too. Everything timed (paint, cut, klein, klein cut, the wall
 * clock of the pull with and without the klein pass) and costed. Writes <out>/<id>.jpg, <out>/<id>-klein.jpg, the cut
 * masks (the model's alpha, half size, grey PNG) <out>/masks/<id>[-klein].png and <out>/timings.json.
 * A pull whose pictures are all there is skipped ("redo": [pull id] paints it again).
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

const QUEUE = process.argv[2] ?? 'design/look-lab/flash-queue.json';
const q = JSON.parse(readFileSync(QUEUE, 'utf8'));
const OUT = q.out;
const YEN = 150;
const KEY = process.env.RUNWARE_API_KEY;
mkdirSync(join(OUT, 'masks'), { recursive: true });
const tPath = join(OUT, 'timings.json');
const T = existsSync(tPath) ? JSON.parse(readFileSync(tPath, 'utf8')) : { pulls: {} };
const redo = new Set(q.redo ?? []);
const sec = (t0) => Math.round((performance.now() - t0) / 100) / 10;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(tasks, timeoutMs = 180_000) {
  const res = await fetch('https://api.runware.ai/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify(tasks),
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { res, j: await res.json().catch(() => ({})) };
}

/** one Runware task to its image URL (polled while still running; a concurrency refusal tried again after 4 / 8 s) */
async function run(task, timeoutMs) {
  for (let k = 0; ; k++) {
    const t = { ...task, taskUUID: randomUUID() };
    try {
      const { res, j } = await call([t], timeoutMs);
      let d = j.data?.[0];
      if (j.errors?.length || (!res.ok && !d?.imageURL)) throw new Error(`${res.status} ${JSON.stringify(j.errors ?? j).slice(0, 400)}`);
      for (let n = 0; d && !d.imageURL && n < 60; n++) {
        await wait(2000);
        const p = (await call([{ taskType: 'getResponse', taskUUID: t.taskUUID }], 30_000)).j;
        if (p.errors?.length) throw new Error(JSON.stringify(p.errors).slice(0, 400));
        d = (p.data ?? []).find((y) => y.taskUUID === t.taskUUID) ?? d;
      }
      if (!d?.imageURL) throw new Error(`no image: ${JSON.stringify(j).slice(0, 300)}`);
      return { data: Buffer.from(await (await fetch(d.imageURL)).arrayBuffer()), cost: d.cost ?? 0, tries: k + 1 };
    } catch (e) {
      if (k >= 2 || !/concurrentRequestLimitExceeded|inferenceError/.test(String(e))) throw e;
      await wait(4000 * (k + 1));
    }
  }
}

const dataUri = (buf, mime = 'image/jpeg') => `data:${mime};base64,${buf.toString('base64')}`;

// --- a minimal PNG reader (8-bit RGB / RGBA / grey+alpha, not interlaced) and grey writer, for the cut's alpha ---
function pngAlpha(buf) {
  let p = 8, w, h, ct, idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9];
      if (d[8] !== 8 || d[12] !== 0) throw new Error(`png: depth ${d[8]} interlace ${d[12]}`);
    } else if (type === 'IDAT') idat.push(d);
    p += len + 12;
  }
  const bpp = { 6: 4, 2: 3, 4: 2, 0: 1 }[ct];
  if (!bpp) throw new Error(`png: colour type ${ct}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp, out = Buffer.alloc(stride * h), A = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), o = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[o + x - bpp] : 0, b = y ? out[o - stride + x] : 0, c = y && x >= bpp ? out[o - stride + x - bpp] : 0;
      let v = src[x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[o + x] = v & 255;
    }
    for (let x = 0; x < w; x++) A[y * w + x] = ct === 6 ? out[o + x * 4 + 3] : ct === 4 ? out[o + x * 2 + 1] : 255;
  }
  return { w, h, A };
}
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(type, 'ascii'), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
/** the alpha at half size as a grey PNG */
function greyHalf({ w, h, A }) {
  const W = w >> 1, H = h >> 1, rows = Buffer.alloc((W + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = 2 * y * w + 2 * x;
    rows[y * (W + 1) + 1 + x] = (A[i] + A[i + 1] + A[i + w] + A[i + w + 1] + 2) >> 2;
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

async function cut(jpg, name) {
  const t0 = performance.now();
  const r = await run({ taskType: 'removeBackground', model: 'runware:109@1', inputImage: dataUri(jpg), outputType: 'URL', outputFormat: 'PNG', includeCost: true }, 60_000);
  const s = sec(t0);
  try {
    writeFileSync(join(OUT, 'masks', `${name}.png`), greyHalf(pngAlpha(r.data)));
  } catch (e) {
    console.log(`mask ${name}: ${e}`);
  }
  return { s, yen: r.cost * YEN };
}

let kleinSize = null;
async function klein(jpg) {
  const t0 = performance.now();
  let lastErr;
  for (const size of kleinSize ? [kleinSize] : q.klein.sizes) {
    try {
      const r = await run({ taskType: 'imageInference', model: q.klein.model, positivePrompt: q.klein.prompt, width: size[0], height: size[1], numberResults: 1, outputType: 'URL', outputFormat: 'JPG', includeCost: true, referenceImages: [dataUri(jpg)] });
      kleinSize = size;
      return { data: r.data, s: sec(t0), yen: r.cost * YEN, size };
    } catch (e) {
      lastErr = e;
      if (!/dimension|width|height|size|resolution/i.test(String(e))) throw e;
    }
  }
  throw lastErr;
}

const log = [];
let yenAll = 0;
for (const pull of q.pulls) {
  // a pull whose Flash pictures are all there is not painted again, even when a klein pass is missing (2026-12-01: the
  // balance ran out mid-run; an unrelated push must not repaint four pictures for one missing klein) — "redo" repaints it
  const done = pull.items.every((x) => existsSync(join(OUT, `${x.id}.jpg`)));
  if (done && !redo.has(pull.id)) {
    const noKlein = pull.items.filter((x) => !existsSync(join(OUT, `${x.id}-klein.jpg`))).map((x) => x.id);
    if (noKlein.length) log.push(`- ${pull.id}: skipped (klein missing: ${noKlein.join(', ')} — "redo": ["${pull.id}"] repaints the pull)`);
    continue;
  }
  const t0 = performance.now();
  const res = await Promise.allSettled(
    pull.items.map(async (x) => {
      const tp = performance.now();
      const p = await run({
        taskType: 'imageInference', model: q.paint.model, positivePrompt: x.prompt.slice(0, 3000), width: q.paint.size[0], height: q.paint.size[1],
        numberResults: 1, outputType: 'URL', outputFormat: 'JPG', includeCost: true,
        referenceImages: x.refs.map((f) => dataUri(readFileSync(f))),
      });
      const paintS = sec(tp);
      writeFileSync(join(OUT, `${x.id}.jpg`), p.data);
      const errs = [];
      const [c, k] = await Promise.all([
        cut(p.data, x.id).catch((e) => (errs.push(`cut: ${String(e).slice(0, 200)}`), null)),
        (async () => {
          const kk = await klein(p.data);
          writeFileSync(join(OUT, `${x.id}-klein.jpg`), kk.data);
          const kc = await cut(kk.data, `${x.id}-klein`).catch((e) => (errs.push(`klein cut: ${String(e).slice(0, 200)}`), null));
          return { ...kk, cut: kc, doneS: sec(t0) };
        })().catch((e) => (errs.push(`klein: ${String(e).slice(0, 300)}`), null)),
      ]);
      return {
        id: x.id, paintS, yen: p.cost * YEN, tries: p.tries, cutS: c?.s ?? null, cutYen: c?.yen ?? 0, plainDoneS: Math.round((paintS + (c?.s ?? 0)) * 10) / 10,
        kleinS: k?.s ?? null, kleinYen: k?.yen ?? 0, kleinSize: k?.size ?? null, kleinCutS: k?.cut?.s ?? null, kleinCutYen: k?.cut?.yen ?? 0, kleinDoneS: k?.doneS ?? null, errors: errs,
      };
    }),
  );
  const pics = res.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  const errors = res.filter((r) => r.status === 'rejected').map((r) => String(r.reason).slice(0, 400));
  const rec = {
    variant: pull.variant, sample: pull.sample, pictures: pics, errors,
    // the pull's wall clock: plain = slowest paint + its cut; with klein = slowest paint → klein → cut
    wallPlain: Math.max(0, ...pics.map((g) => g.plainDoneS)),
    wallKlein: Math.max(0, ...pics.map((g) => g.kleinDoneS ?? 0)),
    yen: pics.reduce((s, g) => s + g.yen + g.cutYen, 0), kleinYen: pics.reduce((s, g) => s + g.kleinYen + g.kleinCutYen, 0),
  };
  T.pulls[pull.id] = rec;
  yenAll += rec.yen + rec.kleinYen;
  log.push(`- ${pull.id}: ${pics.length}/4 — plain ${rec.wallPlain} s ¥${rec.yen.toFixed(1)}; +klein ${rec.wallKlein} s +¥${rec.kleinYen.toFixed(2)} ${errors.length || pics.some((g) => g.errors.length) ? `— errors: ${[...errors, ...pics.flatMap((g) => g.errors)].join(' | ').slice(0, 300)}` : ''}`);
  writeFileSync(tPath, JSON.stringify(T, null, 1) + '\n');
}
if (redo.size) writeFileSync(QUEUE, JSON.stringify({ ...q, redo: [] }, null, 2) + '\n');
const report = [`# Flash tuning — ${new Date().toISOString()}`, '', `約${Math.round(yenAll)}円`, '', ...log, ''].join('\n');
writeFileSync(join(OUT, 'last-run.md'), report);
console.log(report);
