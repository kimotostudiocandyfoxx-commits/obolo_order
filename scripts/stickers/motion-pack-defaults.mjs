// DEFAULT conversational pack (calm 24-frame loops, 3 per friend). Based on motion-pack.mjs helpers.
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

/** trimmed figure + head metrics (head width / centre measured at a fixed depth under the top of the head, so poses can be scaled to ONE head size) */
const load = async (file) => {
  const t = await sharp(file).ensureAlpha().trim({ threshold: 8 }).toBuffer({ resolveWithObject: true });
  const { data, info } = await sharp(t.data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, A = (x, y) => data[(y * W + x) * 4 + 3] > 128;
  let sx = 0, n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (A(x, y)) { sx += x; n++; }
  const c0 = Math.round(sx / Math.max(1, n));
  let ht = 0; for (; ht < H; ht++) { let hit = false; for (let x = Math.max(0, c0 - 20); x < Math.min(W, c0 + 20); x++) if (A(x, ht)) hit = true; if (hit) break; }
  const ws = [], cs = [];
  for (let y = ht + 10; y < Math.min(H, ht + 110); y++) { if (!A(c0, y)) continue; let l = c0, r = c0; while (l > 0 && A(l - 1, y)) l--; while (r < W - 1 && A(r + 1, y)) r++; ws.push(r - l); cs.push((l + r) / 2); }
  const med = (a) => a.sort((p, q) => p - q)[Math.floor(a.length / 2)] ?? 0;
  return { buf: await sharp(t.data).png().toBuffer(), w: W, h: H, cx: med(cs) || c0, headW: med(ws) || 250 };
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

const results = [];

const FRIENDS = (process.env.FRIENDS || 'e01,e03').split(',');
const SETS = [
  { id: 'talk', title: 'ふつうに話す', seq: ['t1', 't2', 't3', 't4', 't5', 't1'], breath: 0.010, bob: 1.2 },
  { id: 'happy-talk', title: 'うれしく話す', seq: ['h1', 'h2', 'h1', 'h3', 'h4', 'h1'], breath: 0.012, bob: 1.6 },
  { id: 'surprised-talk', title: 'おどろいて話す', seq: ['s1', 's2', 's1', 's3', 's4', 's1'], breath: 0.012, bob: 1.2, lift: { s3: 7 } },
];
/** skin mask (orange hue, medium saturation, not dark): the same pixels measured on the original and on every key pose; the skin of each pose is shifted to the original's mean skin colour */
const skinStat = async (buf, apply) => {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let n = 0; const sum = [0, 0, 0], idx = [];
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2]; if (data[i + 3] < 200) continue;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) continue;
    const h = (r === mx ? ((g - b) / d + 6) % 6 : g === mx ? (b - r) / d + 2 : (r - g) / d + 4) * 60, sat = d / mx;
    if (h >= 12 && h <= 40 && sat >= 0.22 && sat <= 0.68 && mx > 130 && r > g && g >= b) { n++; sum[0] += r; sum[1] += g; sum[2] += b; idx.push(i); }
  }
  const mean = sum.map((v) => v / Math.max(1, n));
  if (!apply || n < 800) return { mean, n, buf };
  const sh = mean.map((v, q) => Math.max(-30, Math.min(30, apply[q] - v)));
  for (const i of idx) for (let q = 0; q < 3; q++) data[i + q] = Math.max(0, Math.min(255, Math.round(data[i + q] + sh[q])));
  return { mean, n, buf: await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer() };
};
const skinReport = {};
const BASE = 0.5; // standing figure = 363 px of the 384 px cell (was 0.4375 = 318 px); jumps are not part of the default pack, so no headroom is reserved
const report = [];
for (const f of FRIENDS) {
  const orig = await load(`${process.env.CHIBI_DIR || 'apps/web/public/lab/chibi2d'}/${f}.webp`);
  const cache = { orig };
  const target = (await skinStat(orig.buf)).mean; skinReport[f] = { original: target.map((v) => +v.toFixed(1)), keys: {} };
  for (const set of SETS) {
    const fr = [];
    for (const [seg, key] of set.seq.entries()) {
      if (!cache[key]) {
        cache[key] = await load(first(`${SRC}/motion4/key/${f}-m_${key}-c.webp`, `${SRC}/motion3/key/${f}-m_${key}-c.webp`));
        const before = await skinStat(cache[key].buf); const after = await skinStat(cache[key].buf, target);
        cache[key].buf = after.buf; skinReport[f].keys[key] = { before: before.mean.map((v) => +v.toFixed(1)), after: (await skinStat(after.buf)).mean.map((v) => +v.toFixed(1)), px: before.n };
      }
      const fig = cache[key];
      const lift = set.lift?.[key] ?? 0;
      let s = BASE * Math.min(1.18, Math.max(0.85, orig.headW / fig.headW)); // one head size for every pose
      s = Math.min(s, (372 - lift) / fig.h);
      for (let i = 0; i < 4; i++) {
        const t = seg * 4 + i;
        const ph = (2 * Math.PI * t) / 12; // two breaths per 2 s loop
        fr.push(await frame(fig, { s, sy: 1 + set.breath * Math.sin(ph), sx: 1 - set.breath * 0.5 * Math.sin(ph), dy: Math.round(set.bob * Math.sin(ph + 1)), dx: Math.round(0.8 * Math.sin(ph / 2)), lift, headCx: fig.cx }));
      }
    }
    fr[fr.length - 1] = fr[0]; // seamless loop: the last frame IS the first
    results.push(await pack(`${f}-${set.id}`, `${set.title}`, fr, { friend: f, group: 'default', source: 'klein key poses + code hold/breath', keyPoses: [...new Set(set.seq)].length }));
  }
}
writeFileSync(`${OUT}/pack-report-defaults.json`, JSON.stringify(results, null, 1));
writeFileSync(`${OUT}/skin-report.json`, JSON.stringify(skinReport, null, 1));
