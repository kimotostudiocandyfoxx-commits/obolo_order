// My Moon plaza ground art: (a) a small atlas of hand-painted crater stamps (transparent), (b) a painted ground map with craters baked in.
//   node scripts/moon3d/craters.mjs <out dir>   env: RUNWARE_API_KEY (GitHub secret, never printed), M3D_TOOLS (sharp), MAX_YEN (hard cap, default 40)
// Model: openai:gpt-image@2.5-sunburst, quality high, through Runware only. The model cannot draw transparency, so the stamps are painted on flat magenta and keyed out here.
import { mkdirSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const CAP = Number(process.env.MAX_YEN || 40);
const YEN = 155;
let spent = 0, est = 9; // the first run cost ¥8.3 per image
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };
const RULES = 'Hand-painted storybook look: soft watercolour and gouache, flat colour shapes with dry-brush edges, gentle paper grain. NO glow, NO bloom, NO lens flare, NO blur, NO neon, no text, no people, no characters, no emoji. ';
const ATLAS = 'A sheet of NINE separate hand-painted moon crater stamps seen straight from above (top-down), arranged in a loose 3 by 3 grid with wide empty gaps between them so none touch: each is a round bowl (darker silver-lavender inside, flat shaded) with a lighter cream raised rim and a few dry-brush rim strokes; three big, three medium, three small, all slightly different and slightly irregular, colours silver-grey, cream and dusty lavender. Each stamp stands alone, with no cast shadow outside its own rim. The whole background is ONE plain flat pure magenta colour (#FF00FF) edge to edge, no gradient, no ground. ';
const GROUND = 'A square, top-down, seamless tileable hand-painted moon ground texture: soft regolith in pale silver-lavender and warm cream with large dry-brush strokes and gentle paper grain, a few separate round craters of different sizes (darker bowl, lighter raised rim) scattered with plenty of empty space between them, none cut by the image edges, flat colours, calm and cosy. Seen from straight above, flat lighting, no horizon, no shadows from outside objects. ';
const api = async (body, ms = 240_000) => {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length && !(j.data ?? []).some((d) => d.imageURL)) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 400)}`);
  return j;
};
const waitFor = async (taskUUID) => {
  for (let k = 0; k < 60; k++) {
    await new Promise((r) => setTimeout(r, 4000));
    const j = await api([{ taskType: 'getResponse', taskUUID }], 60_000);
    const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID);
    if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 300));
    if (d?.imageURL) return d;
  }
  throw new Error('timeout');
};
const gen = async (prompt) => {
  if (spent + est > CAP) throw new Error(`cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)})`);
  const taskUUID = randomUUID();
  const j = await api([{ taskType: 'imageInference', taskUUID, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt + RULES, width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, settings: { quality: 'high' } }]);
  let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
  if (!d) d = await waitFor(taskUUID);
  const yen = (d.cost ?? est / YEN) * YEN; spent += yen; est = Math.max(est, yen);
  log(`image ok ¥${yen.toFixed(2)} (total ¥${spent.toFixed(1)})`);
  return Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
};
// key out the magenta (soft edge + despill), then find the separate stamps (connected blobs) for the atlas rects
const keyMagenta = async (buf) => {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const m = Math.min(r, b) - g;
    const a = 1 - smooth(50, 130, m);
    if (m > 0) { const sp = m * 0.7; data[i * 4] = Math.max(0, r - sp); data[i * 4 + 2] = Math.max(0, b - sp); }
    data[i * 4 + 3] = Math.round(a * 255);
  }
  return { data, w, h };
};
const blobs = (data, w, h) => {
  const S = 4, W = Math.floor(w / S), H = Math.floor(h / S), seen = new Uint8Array(W * H), out = [];
  const solid = (x, y) => { let c = 0; for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) if (data[((y * S + dy) * w + x * S + dx) * 4 + 3] > 128) c++; return c > S * S * 0.4; };
  const m = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) m[y * W + x] = solid(x, y) ? 1 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!m[y * W + x] || seen[y * W + x]) continue;
    const st = [[x, y]]; seen[y * W + x] = 1; let x0 = x, x1 = x, y0 = y, y1 = y, n = 0;
    while (st.length) { const [cx, cy] = st.pop(); n++; x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && m[ny * W + nx] && !seen[ny * W + nx]) { seen[ny * W + nx] = 1; st.push([nx, ny]); } } }
    if (n > 60) out.push({ x: (x0 * S) / w, y: (y0 * S) / h, w: ((x1 - x0 + 1) * S) / w, h: ((y1 - y0 + 1) * S) / h, px: n * S * S });
  }
  return out.sort((a, b) => b.px - a.px);
};
const webp = async (input, raw, maxKb) => {
  let q = 90, out;
  const mk = () => (raw ? sharp(input, { raw }) : sharp(input));
  do { out = await mk().webp({ quality: q, alphaQuality: 90 }).toBuffer(); q -= 8; } while (out.length > maxKb * 1024 && q > 30);
  return out;
};
let atlasOk = false;
for (let attempt = 0; attempt < 2 && !atlasOk; attempt++) {
  try {
    const buf = await gen(ATLAS);
    const { data, w, h } = await keyMagenta(buf);
    const bl = blobs(data, w, h);
    log(`atlas attempt ${attempt + 1}: ${bl.length} stamps found`);
    if (bl.length >= 5) {
      writeFileSync(`${OUT}/atlas.webp`, await webp(data, { width: w, height: h, channels: 4 }, 512));
      writeFileSync(`${OUT}/atlas.json`, JSON.stringify({ size: [w, h], stamps: bl.slice(0, 12).map((b) => ({ x: +b.x.toFixed(4), y: +b.y.toFixed(4), w: +b.w.toFixed(4), h: +b.h.toFixed(4) })) }, null, 1));
      writeFileSync(`${OUT}/atlas-raw.webp`, await webp(buf, null, 400));
      atlasOk = true;
    }
  } catch (e) { log(`atlas error ${String(e).split(KEY).join('***').slice(0, 500)}`); break; }
}
try {
  const buf = await gen(GROUND);
  writeFileSync(`${OUT}/groundmap.webp`, await webp(buf, null, 512));
} catch (e) { log(`ground map error ${String(e).split(KEY).join('***').slice(0, 500)}`); }
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +spent.toFixed(2), atlas: atlasOk, groundmap: existsSync(`${OUT}/groundmap.webp`) }, null, 1));
log(`run done: ¥${spent.toFixed(1)}`);
