// Moon rocket (concept 1 chubby pastel): ONE sheet image with a 3-view TURNAROUND (front, left side, back) that is cropped into front/side/back for a multiview 3D step.
//   node scripts/moonassets/rocket-door-turnaround.mjs <out dir>   env: RUNWARE_API_KEY (secret, never printed), M3D_TOOLS (sharp), MAX_YEN (default 30), DRY_RUN=1 (no call), ONLY=side (one view, for the single allowed retry)
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY_RUN === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!DRY && !KEY) throw new Error('RUNWARE_API_KEY is not set');
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const CAP = Number(process.env.MAX_YEN || 25);
const YEN = 155;
let spent = 0, est = 12;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${DRY ? '[DRY] ' : ''}${s}\n`); console.log(s); };
const REF = 'design/concepts/moon/rocket/turnaround/sheet.webp';
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;

const BASE = 'Prop turnaround sheet picture for 3D modelling. The reference picture shows the exact design to keep: a chubby pastel toy ROCKET with a cream egg-shaped body, a lavender nose cone with a stitched seam, four lavender rounded fins, a round blue glass porthole with a lavender riveted rim on the front, a pink square stitched patch and a lavender star stitched patch on the front, a short lavender collar, brown hand-drawn outline, painted gouache texture, dashed stitch lines, standing on a low round lavender quilted launch pad with three small peach-cream cloud puffs. KEEP EVERYTHING THE SAME and ADD ONE NEW THING: a clearly designed ROUND-TOPPED HATCH DOOR in the hull on the BACK of the body (exactly opposite the porthole): an arched door panel about one third of the body height, set into the hull with a thick raised lavender FRAME with rivets, two visible lavender HINGES on its LEFT edge (as seen from behind), a small round lavender HANDLE (a round knob with a short lever) on its right side, the door panel itself quilted cream with dashed stitching and a small stitched patch on it, and a small lavender STEP (a short rounded threshold slab) at the foot of the door sticking out a little over the pad. The door is CLOSED. NO flame, NO smoke, NO glow, NO stars, NO text. Draw EXACTLY this same object in all three views: same shape, proportions, colours and texture. ';
const RULES = 'ONE image with THREE views of the SAME single object standing side by side in one row, evenly spaced, each view centred in its own third of the picture with clear empty white margins between them, identical scale and identical ground line in all three, orthographic-looking (no strong perspective), camera raised only about 10 degrees above the horizon, plain flat white background, no shadow, no ground plane, no labels, no text, no arrows, no glow, no sparkles. ';
const PICS = [
  { id: 'sheet', p: 'LEFT third: exactly the FRONT view (porthole facing the camera, pink patch left of it, star patch lower right; the door is NOT visible). MIDDLE third: exactly the LEFT SIDE view (rotated 90 degrees: the porthole in profile facing the LEFT of the picture; the hatch door seen edge-on at the RIGHT edge of the body as a raised arched frame with its step sticking out at the foot). RIGHT third: exactly the BACK view (180 degrees from the front: the porthole is NOT visible; the big arched hatch door with its frame, two hinges on the left, round handle on the right, quilted panel and the step is the main feature, centred, facing the camera). '
  },
];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const todo = PICS.filter((p) => !only || only.includes(p.id));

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
if (DRY) {
  log(`DRY RUN: openai:gpt-image@2.5-sunburst quality high, ref ${REF} (${existsSync(REF)}), cap ¥${CAP}, est ¥${est}/pic, views ${todo.map((p) => p.id).join(',')}`);
  for (const p of todo) log(`plan ${p.id}: ${(BASE + p.p + RULES).length} chars`);
  process.exit(0);
}
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const costs = [];
for (const pic of todo) {
  if (spent + est > CAP) { log(`${pic.id}: skipped, cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)})`); continue; }
  if (existsSync(`${OUT}/${pic.id}.webp`)) { log(`${pic.id}: already exists, not repeating`); continue; }
  try {
    const taskUUID = randomUUID();
    const j = await api([{ taskType: 'imageInference', taskUUID, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: BASE + pic.p + RULES, width: 1536, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: [b64(REF)] }, settings: { quality: 'high' } }]);
    let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
    if (!d) d = await waitFor(taskUUID);
    const yen = (d.cost ?? est / YEN) * YEN; spent += yen; est = Math.max(est, yen);
    const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
    writeFileSync(`${OUT}/${pic.id}.png`, buf); // lossless original, kept for the 3D step
    let q = 90, out;
    do { out = await sharp(buf).resize(1536, 1024, { fit: 'inside' }).webp({ quality: q }).toBuffer(); q -= 8; } while (out.length > 400_000 && q > 30);
    writeFileSync(`${OUT}/${pic.id}.webp`, out);
    costs.push({ pic: pic.id, yen: +yen.toFixed(2) });
    log(`${pic.id}: ok ¥${yen.toFixed(2)} (total ¥${spent.toFixed(1)})`);
  } catch (e) { log(`${pic.id}: error ${String(e).split(KEY).join('***').slice(0, 500)} (no retry: paid)`); }
}
if (existsSync(`${OUT}/sheet.png`)) {
  // split the three views: the 3 column groups of non-white pixels, else plain thirds; each view -> a square white canvas (same scale for all), 1024 px
  const meta = await sharp(`${OUT}/sheet.png`).metadata();
  const W = meta.width, H = meta.height;
  const { data, info } = await sharp(`${OUT}/sheet.png`).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const col = new Array(W).fill(0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * info.channels; if (data[i] < 235 || data[i + 1] < 235 || data[i + 2] < 235) col[x]++; }
  const runs = []; let st = -1, gap = 0;
  for (let x = 0; x < W; x++) { if (col[x] > 3) { if (st < 0) st = x; gap = 0; } else if (st >= 0 && ++gap > 24) { runs.push([st, x - gap]); st = -1; gap = 0; } }
  if (st >= 0) runs.push([st, W - 1]);
  // cut midway between the runs (or at thirds), so nothing is clipped
  const cuts = runs.length === 3 ? [0, Math.round((runs[0][1] + runs[1][0]) / 2), Math.round((runs[1][1] + runs[2][0]) / 2), W] : [0, Math.round(W / 3), Math.round(2 * W / 3), W];
  log(`split: ${runs.length === 3 ? 'by content columns' : `fallback thirds (found ${runs.length} runs)`} ${JSON.stringify(cuts)}`);
  const names = ['front', 'side', 'back'];
  for (let i = 0; i < 3; i++) {
    const w = cuts[i + 1] - cuts[i];
    const piece = await sharp(`${OUT}/sheet.png`).flatten({ background: '#fff' }).extract({ left: cuts[i], top: 0, width: w, height: H }).png().toBuffer();
    const S = Math.max(w, H), l = Math.floor((S - w) / 2), t2 = Math.floor((S - H) / 2);
    const sq = await sharp(piece).extend({ left: l, right: S - w - l, top: t2, bottom: S - H - t2, background: '#ffffff' }).resize(1024, 1024).png().toBuffer();
    writeFileSync(`${OUT}/${names[i]}.png`, sq);
    writeFileSync(`${OUT}/${names[i]}.webp`, await sharp(sq).webp({ quality: 88 }).toBuffer());
  }
}
const prev = existsSync(`${OUT}/spent.json`) ? JSON.parse(readFileSync(`${OUT}/spent.json`, 'utf8')) : { yen: 0, costs: [] };
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +(prev.yen + spent).toFixed(2), costs: [...prev.costs, ...costs] }, null, 1));
log(`run done: ¥${spent.toFixed(1)}`);
