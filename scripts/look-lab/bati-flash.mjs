#!/usr/bin/env node
/**
 * Bati gacha, Pro vs Flash (client 2026-12-01, after picking the 神作画アニメ映画風 "kami" touch): the same 8 kami pictures
 * (カレー×4, プリン×4 — the very prompts of design/look-lab/bati-queue.json, each on its own key colour) painted by
 * Seedream 5.0 FLASH, each food fired like the app's pick4: four requests at once, every picture cut by the
 * background-removal model (runware:109@1) as soon as it is back (model-first, M-R370). Timed (paint, cut, the pull's wall
 * clock) and costed. Writes <out>/<id>.jpg, the cut mask (the model's alpha, half size, grey PNG) <out>/masks/<id>.png and
 * <out>/timings.json. A picture already there is not painted again; "redo": [id] repaints that one alone (timed apart).
 * A Runware refusal for balance stops the run at once (no retry).
 *
 *   node scripts/look-lab/bati-flash.mjs queue   → design/look-lab/bati-flash-queue.json (from bati-queue.json)
 *   (painted by .github/workflows/look-lab.yml → run.mjs, which hands the queue here because it has "batiFlash": true)
 * Sheet: python3 scripts/look-lab/bati-flash-sheet.py. Not the app: a prototype.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

const QP = 'design/look-lab/bati-flash-queue.json';

if (process.argv[2] === 'queue') {
  const bq = JSON.parse(readFileSync('design/look-lab/bati-queue.json', 'utf8'));
  const pulls = ['curry', 'pudding'].map((food) => ({
    id: food,
    items: bq.items.filter((x) => x.id.startsWith(`kami-${food}-`)).map((x) => ({ id: x.id, prompt: x.prompt })),
  }));
  if (pulls.some((p) => p.items.length !== 4)) throw new Error('expected 4 kami pictures per food');
  const old = existsSync(QP) ? JSON.parse(readFileSync(QP, 'utf8')) : {};
  writeFileSync(
    QP,
    JSON.stringify(
      {
        note: 'Bati gacha kami touch, Seedream 5.0 Flash vs the Pro pictures of design/look-lab/bati (scripts/look-lab/bati-flash.mjs)',
        batiFlash: true,
        out: 'design/look-lab/bati-flash',
        redo: old.redo ?? [],
        model: 'bytedance:seedream@5.0-flash',
        sizes: [[1536, 1536], [1440, 1440], [1280, 1280]],
        pulls,
      },
      null,
      2,
    ) + '\n',
  );
  console.log(`${pulls.length} pulls × 4`);
  process.exit(0);
}

const QUEUE = process.argv[2] ?? QP;
const q = JSON.parse(readFileSync(QUEUE, 'utf8'));
const OUT = q.out;
const YEN = 150;
const KEY = process.env.RUNWARE_API_KEY;
mkdirSync(join(OUT, 'masks'), { recursive: true });
const tPath = join(OUT, 'timings.json');
const T = existsSync(tPath) ? JSON.parse(readFileSync(tPath, 'utf8')) : { pulls: {}, redos: [] };
const redo = new Set(q.redo ?? []);
const sec = (t0) => Math.round((performance.now() - t0) / 100) / 10;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const BROKE = /Insufficient available balance|insufficient.?(funds|credit|balance)/i;
let broke = null;

async function call(tasks, timeoutMs = 180_000) {
  const res = await fetch('https://api.runware.ai/v1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify(tasks),
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { res, j: await res.json().catch(() => ({})) };
}

/** one Runware task to its image (polled while running; a real concurrency refusal tried again after 4 / 8 s; balance: never) */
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
      if (BROKE.test(String(e))) {
        broke ??= String(e).slice(0, 300);
        throw e;
      }
      if (k >= 2 || !/concurrentRequestLimitExceeded/.test(String(e))) throw e;
      await wait(4000 * (k + 1));
    }
  }
}
const dataUri = (buf, mime = 'image/jpeg') => `data:${mime};base64,${buf.toString('base64')}`;

// --- the cut's alpha → half-size grey PNG (8-bit, not interlaced), as flash-tuning.mjs keeps it ---
function pngAlpha(buf) {
  let p = 8, w, h, ct;
  const idat = [];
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
function greyHalf({ w, h, A }) {
  const W = w >> 1, H = h >> 1, rows = Buffer.alloc((W + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = 2 * y * w + 2 * x;
    rows[y * (W + 1) + 1 + x] = (A[i] + A[i + 1] + A[i + w] + A[i + w + 1] + 2) >> 2;
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

async function cut(jpg, id) {
  const t0 = performance.now();
  const r = await run({ taskType: 'removeBackground', model: 'runware:109@1', inputImage: dataUri(jpg), outputType: 'URL', outputFormat: 'PNG', includeCost: true }, 60_000);
  const s = sec(t0);
  writeFileSync(join(OUT, 'masks', `${id}.png`), greyHalf(pngAlpha(r.data)));
  return { s, yen: r.cost * YEN };
}

let size = T.size ?? null;
async function paint(x) {
  const t0 = performance.now();
  for (const sz of size ? [size] : q.sizes) {
    try {
      const r = await run({ taskType: 'imageInference', model: q.model, positivePrompt: x.prompt.slice(0, 3000), width: sz[0], height: sz[1], numberResults: 1, outputType: 'URL', outputFormat: 'JPG', includeCost: true });
      size = sz;
      return { ...r, s: sec(t0) };
    } catch (e) {
      if (broke || !/dimension|width|height|size|resolution/i.test(String(e)) || size) throw e;
    }
  }
  throw new Error('no size taken');
}

/** paint + cut a set of pictures all at once; returns the record */
async function fire(items) {
  const t0 = performance.now();
  const res = await Promise.allSettled(
    items.map(async (x) => {
      const p = await paint(x);
      writeFileSync(join(OUT, `${x.id}.jpg`), p.data);
      let c = null, err = null;
      try {
        c = await cut(p.data, x.id);
      } catch (e) {
        err = `cut: ${String(e).slice(0, 200)}`;
      }
      return { id: x.id, paintS: p.s, cutS: c?.s ?? null, doneS: sec(t0), yen: p.cost * YEN, cutYen: c?.yen ?? 0, tries: p.tries, error: err };
    }),
  );
  const pics = res.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  return {
    at: new Date().toISOString(), size, pictures: pics,
    errors: [...res.filter((r) => r.status === 'rejected').map((r) => String(r.reason).slice(0, 400)), ...pics.filter((g) => g.error).map((g) => `${g.id} ${g.error}`)],
    wall: Math.max(0, ...pics.map((g) => g.doneS)), wallPaint: Math.max(0, ...pics.map((g) => g.paintS)),
    yen: pics.reduce((s, g) => s + g.yen, 0), cutYen: pics.reduce((s, g) => s + g.cutYen, 0),
  };
}

const log = [];
let yenAll = 0;
for (const pull of q.pulls) {
  if (broke) break;
  const todo = pull.items.filter((x) => redo.has(x.id) || !existsSync(join(OUT, `${x.id}.jpg`)));
  if (!todo.length) continue;
  const rec = await fire(todo);
  if (todo.length === pull.items.length && !T.pulls[pull.id]?.pictures.length) T.pulls[pull.id] = rec;
  else T.redos.push({ pull: pull.id, ...rec });
  T.size = size;
  yenAll += rec.yen + rec.cutYen;
  log.push(`- ${pull.id}${todo.length < 4 ? ` (redo ${todo.map((x) => x.id).join(', ')})` : ''}: ${rec.pictures.length}/${todo.length} in ${rec.wall} s (paint ${rec.pictures.map((g) => g.paintS).join(' / ')} s; cut ${rec.pictures.map((g) => g.cutS).join(' / ')} s) ¥${rec.yen.toFixed(1)} + cut ¥${rec.cutYen.toFixed(2)}${rec.errors.length ? ` — errors: ${rec.errors.join(' | ').slice(0, 400)}` : ''}`);
  writeFileSync(tPath, JSON.stringify(T, null, 1) + '\n');
}
if (broke) log.push(`- STOPPED: Runware refused for balance — ${broke}`);
if (redo.size) writeFileSync(QUEUE, JSON.stringify({ ...q, redo: [] }, null, 2) + '\n');
const report = [`# Bati kami on Flash — ${new Date().toISOString()}`, '', `約${Math.round(yenAll)}円 (size ${size?.join('x') ?? '-'})`, '', ...log, ''].join('\n');
writeFileSync(join(OUT, 'last-run.md'), report);
console.log(report);
