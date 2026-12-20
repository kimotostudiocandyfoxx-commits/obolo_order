// Motion-sticker packer: key poses (A banzai, B surprised jump) -> 24 frames (hold + code-side squash/bounce) -> 6x4 sprite sheet (webp, alpha)
// + still + manifest + contact strip; and two FREE code presets (C bounce + zoom burst, D spin-pop) made from the existing neutral / happy stickers.
// Spec: apps/web/lib/motionsticker/spec.ts. No network, no cost.   node scripts/stickers/motion-pack.mjs <stickers dir> <out dir> [public dir]
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [SRC, OUT, PUB] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true }); if (PUB) mkdirSync(PUB, { recursive: true });
const CW = 256, CH = 384, COLS = 6, N = 24, FEET = 378;
const spec = await import(pathToFileURL(`${process.cwd()}/apps/web/lib/motionsticker/spec.ts`).href);
const first = (...ps) => ps.find((p) => existsSync(p));

/** trimmed figure as raw alpha png + its bbox centre of mass x (so poses line up) */
const load = async (file) => {
  const t = await sharp(file).ensureAlpha().trim({ threshold: 8 }).toBuffer({ resolveWithObject: true });
  const { data, info } = await sharp(t.data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let sx = 0, n = 0; for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) { const a = data[(y * info.width + x) * 4 + 3]; if (a > 128) { sx += x; n++; } }
  return { buf: await sharp(t.data).png().toBuffer(), w: info.width, h: info.height, cx: sx / Math.max(1, n) };
};
/** one frame: figure scaled by (s*sx, s*sy) about the feet-centre, lifted by `lift`, shifted by dx/dy; extra overlays (rays) go behind */
const frame = async (fig, { s = 1, sx = 1, sy = 1, dx = 0, dy = 0, lift = 0, flip = false, back = null } = {}) => {
  const w = Math.max(2, Math.round(fig.w * s * sx)), h = Math.max(2, Math.round(fig.h * s * sy));
  let img = sharp(fig.buf).resize(w, h, { fit: 'fill' }); if (flip) img = img.flop();
  const cx = (flip ? fig.w - fig.cx : fig.cx) * s * sx;
  const left = Math.round(CW / 2 - cx + dx), top = Math.round(FEET - lift + dy - h);
  const layers = []; if (back) layers.push({ input: back, left: 0, top: 0 });
  // clip to the cell: extract the overlapping part only
  const x0 = Math.max(0, -left), y0 = Math.max(0, -top), x1 = Math.min(w, CW - left), y1 = Math.min(h, CH - top);
  if (x1 > x0 && y1 > y0) layers.push({ input: await img.extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).png().toBuffer(), left: left + x0, top: top + y0 });
  return sharp({ create: { width: CW, height: CH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(layers).png().toBuffer();
};
const ease = (t) => t * t * (3 - 2 * t);
const bump = (i, n, amp) => Math.sin(Math.PI * (i + 0.5) / n) * amp;

/** pack frames -> sheet / still / manifest / strip */
const pack = async (id, title, frames, extra = {}) => {
  const comp = await Promise.all(frames.map(async (f, i) => ({ input: f, left: (i % COLS) * CW, top: Math.floor(i / COLS) * CH })));
  const rows = Math.ceil(frames.length / COLS);
  const sheetPng = await sharp({ create: { width: COLS * CW, height: rows * CH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comp).png().toBuffer();
  let q = 78, sheet;
  for (; q >= 40; q -= 6) { sheet = await sharp(sheetPng).webp({ quality: q, alphaQuality: 85, effort: 6 }).toBuffer(); if (sheet.length <= 400 * 1024) break; }
  const still = await sharp(frames[0]).webp({ quality: 88, alphaQuality: 95 }).toBuffer();
  const base = `/lab/motion-stickers/defaults/${id}`;
  const slot = { kind: 'motion', url: `${base}.sheet.webp`, still: `${base}.still.webp`, frames: frames.length, cols: COLS, cellW: CW, cellH: CH, durationMs: 2000, loop: true };
  const problems = spec.checkMotionSheet({ slot, bytes: sheet.length, sheetW: COLS * CW, sheetH: rows * CH });
  const strip = await sharp({ create: { width: 12 * 128, height: 2 * 192, channels: 3, background: { r: 196, g: 198, b: 212 } } })
    .composite(await Promise.all(frames.map(async (f, i) => ({ input: await sharp(f).resize(128, 192).png().toBuffer(), left: (i % 12) * 128, top: Math.floor(i / 12) * 192 })))).jpeg({ quality: 85 }).toBuffer();
  const manifest = { ...slot, id, title, ...extra };
  for (const d of [OUT, PUB].filter(Boolean)) {
    writeFileSync(`${d}/${id}.sheet.webp`, sheet); writeFileSync(`${d}/${id}.still.webp`, still); writeFileSync(`${d}/${id}.json`, JSON.stringify(manifest, null, 1));
  }
  writeFileSync(`${OUT}/${id}.strip.jpg`, strip);
  const r = { id, frames: frames.length, sheetKB: +(sheet.length / 1024).toFixed(1), quality: q, stillKB: +(still.length / 1024).toFixed(1), decodedMB: +(COLS * CW * rows * CH * 4 / 1048576).toFixed(1), problems };
  console.log(JSON.stringify(r)); return r;
};

// ---------- A / B: stop-motion from klein key poses ----------
const K = (n) => first(`${SRC}/motion2/key/e01-m_${n}-c.webp`, `${SRC}/motion1/key/e01-m_${n}-c.webp`);
const S = { a1: 0.8, a2: 0.92, a3: 0.9, a4: 0.95, a5: 0.95, a6: 1, b1: 1, b2: 0.84, b3: 0.98, b4: 0.92, b5: 0.9, b6: 1 };
const LIFT = { a2: 26, a3: 40, b3: 12, b4: 38 };
const results = [];
const stop = async (id, title, order, plan) => {
  const figs = {}; for (const n of order) figs[n] = await load(K(n));
  const fr = []; let t = 0;
  for (const [n, cnt, fn] of plan) for (let i = 0; i < cnt; i++, t++) {
    const p = fn(i, cnt, t);
    const jit = (t % 2 ? 1 : -1) * (p.boil ?? 1); // stop-motion "boil": 1px wobble on every hold frame
    fr.push(await frame(figs[n], { s: 0.4375 * S[n] * (p.zoom ?? 1), sx: p.sx ?? 1, sy: p.sy ?? 1, dx: jit, dy: (p.dy ?? 0) + (jit > 0 ? 0 : 1), lift: LIFT[n] ?? 0 }));
  }
  results.push(await pack(id, title, fr, { source: 'klein 6 key poses + code hold/squash', cost_yen: 1.9 }));
};
await stop('banzai', 'ばんざい', ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'], [
  ['a1', 4, (i) => ({ sy: 1 - 0.02 * i, sx: 1 + 0.015 * i })],
  ['a2', 3, (i) => ({ sy: 1.05, sx: 0.96, dy: -4 - 5 * i })],
  ['a3', 4, (i, n) => ({ dy: -4 - bump(i, n, 8), sy: 1.02 })],
  ['a4', 4, (i) => ({ sy: [0.9, 0.93, 0.97, 1][i], sx: [1.08, 1.05, 1.02, 1][i] })],
  ['a5', 5, (i, n) => ({ dy: -bump(i, n, 5), sy: 1 + 0.02 * Math.sin(i) })],
  ['a6', 4, (i) => ({ sy: [0.98, 1.01, 1, 1][i] })],
]);
await stop('surprise-jump', 'びっくり飛び上がり', ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'], [
  ['b1', 4, () => ({ boil: 0.5 })],
  ['b2', 3, (i) => ({ sy: 0.95 - 0.03 * i, sx: 1.04 + 0.03 * i })],
  ['b3', 3, (i) => ({ sy: 1.1, sx: 0.93, dy: -6 - 6 * i })],
  ['b4', 4, (i, n) => ({ dy: -bump(i, n, 10), sx: 1.03, sy: 1.0 })],
  ['b5', 5, (i) => ({ sy: [0.88, 0.9, 0.95, 0.98, 1][i], sx: [1.1, 1.08, 1.04, 1.02, 1][i] })],
  ['b6', 5, (i) => ({ dx: [0, 0, 0, 0, 0][i], boil: 1.5 })],
]);

// ---------- C / D: free code presets from the existing stickers ----------
const happy = await load(first(`${SRC}/run2/key/e01-happy-c.webp`, `${SRC}/run1/key/e01-happy-c.webp`));
const neutral = await load(first(`${SRC}/run2/key/e01-neutral-c.webp`, `${SRC}/run1/key/e01-neutral-c.webp`));
const rays = (r0, r1, alpha) => {
  let s = ''; for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2 + 0.2, a2 = a + 0.1; s += `<polygon points="${128 + r0 * Math.cos(a)},${200 + r0 * Math.sin(a)} ${128 + r1 * Math.cos(a)},${200 + r1 * Math.sin(a)} ${128 + r1 * Math.cos(a2)},${200 + r1 * Math.sin(a2)}" fill="#fff4c2" fill-opacity="${alpha}"/>`; }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CW}" height="${CH}">${s}</svg>`);
};
{ // C: bounce + zoom burst (happy)
  const fr = [];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const pop = i < 6 ? 0.7 + 0.5 * ease(i / 5) : i < 10 ? 1.2 - 0.2 * ease((i - 6) / 3) : 1;
    const bounce = i >= 10 ? Math.abs(Math.sin((i - 10) * 0.55)) * 16 * Math.exp(-(i - 10) / 8) : 0;
    const sq = i >= 10 ? 1 - 0.06 * Math.exp(-(i - 10) / 6) * Math.cos((i - 10) * 1.1) : 1;
    const back = i >= 2 && i < 14 ? rays(60 + 6 * i, 100 + 12 * i, Math.max(0, 0.85 - (i - 2) * 0.07)) : null;
    fr.push(await frame(happy, { s: 0.4375 * pop, sy: sq, sx: 2 - sq, dy: -bounce, back }));
  }
  results.push(await pack('bounce-burst', 'ばくはつバウンス (code)', fr, { source: 'code preset on e01 happy', cost_yen: 0 }));
}
{ // D: spin-pop (neutral -> happy)
  const fr = [];
  for (let i = 0; i < N; i++) {
    const spin = i < 6 ? 0 : i < 18 ? ((i - 6) / 12) * Math.PI * 2 : Math.PI * 2;
    const c = Math.cos(spin), pop = 1 + (i >= 6 && i < 18 ? 0.18 * Math.sin(Math.PI * (i - 6) / 12) : 0) + (i >= 18 ? 0.05 * Math.exp(-(i - 18) / 2) * Math.cos((i - 18) * 1.6) : 0);
    const useHappy = i >= 12;
    fr.push(await frame(useHappy ? happy : neutral, { s: 0.4375 * pop, sx: Math.max(0.06, Math.abs(c)), flip: c < 0, dy: i >= 6 && i < 18 ? -10 * Math.sin(Math.PI * (i - 6) / 12) : 0 }));
  }
  results.push(await pack('spin-pop', 'くるっとポップ (code)', fr, { source: 'code preset on e01 neutral→happy', cost_yen: 0 }));
}
writeFileSync(`${OUT}/pack-report.json`, JSON.stringify(results, null, 1));
