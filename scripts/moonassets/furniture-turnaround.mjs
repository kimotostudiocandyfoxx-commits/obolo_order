// Moon furniture phase 2, step 1: ONE sheet per item with a 3-view TURNAROUND (front, left side, back), cut into front/side/back for Tripo multiview.
//   node scripts/moonassets/furniture-turnaround.mjs <phase2 dir>   env: RUNWARE_API_KEY (secret), M3D_TOOLS (sharp), ITEM (cushion|star|lamp|table|flower|mailbox|telescope), MAX_YEN (per run), TOTAL_CAP (default 165, all phase-2 spend incl. Tripo, read from <dir>/ledger.json), QUALITY (medium|high), DRY_RUN=1
// Never repeats a paid call: an existing sheet for the item is skipped (delete it on purpose for the one allowed retry). No retry on error.
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY_RUN === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!DRY && !KEY) throw new Error('RUNWARE_API_KEY is not set');
const OUT = process.argv[2];
const ITEM = process.env.ITEM;
const QUALITY = process.env.QUALITY || 'medium';
const CAP = Number(process.env.MAX_YEN || 15), TOTAL = Number(process.env.TOTAL_CAP || 165);
const YEN = 155;
mkdirSync(`${OUT}/${ITEM}`, { recursive: true });
const ledgerF = `${OUT}/ledger.json`;
const ledger = existsSync(ledgerF) ? JSON.parse(readFileSync(ledgerF, 'utf8')) : { yen: 0, entries: [] };
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${DRY ? '[DRY] ' : ''}${ITEM}: ${s}\n`); console.log(s); };
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;
const REF = `${OUT}/ref-${ITEM}.webp`;

const D = {
  cushion: 'a chubby CLOUD CUSHION: a thick puffy floor cushion made of three big soft round lobes (one lobe at the back, two at the front) in cream-white with a lavender underside band, dashed quilt stitch lines along the lobe seams, brown hand-drawn outline, painted gouache texture; low and wide, sitting flat on the ground. The three views must show the SAME lobe arrangement turned around the vertical axis: front = two lobes in front and one behind; left side = the lobes in profile; back = one lobe in front and two behind.',
  star: 'a chubby PLUSH STAR toy: a thick, puffy, soft five-pointed star (plump like a pillow, clearly three-dimensional with real thickness) in butter-yellow and cream, with dashed stitched seams along its rim and down the middle, one pink square stitched patch on the lower right of the FRONT face, no face, sitting upright on its two lower points with one point straight up. Front = the patch face, side = the star seen edge-on as a thick puffy profile, back = the plain back face with the central seam and NO patch.',
  lamp: 'a MOON LAMP ornament: a smooth matte cream crescent moon (fat, thick and rounded, with real thickness, opening to the RIGHT of the picture in the front view, tips pointing up and right) mounted on a short chubby lavender cylindrical stem standing on a round low lavender base disc with one dashed stitch line. It is a painted object, NOT lit: no glow, no light rays. Front = the crescent face, side = the crescent seen edge-on as a thick rounded bar above the stem and base, back = the mirrored crescent (opening to the LEFT) with the same stem and base.',
  table: 'a ROUND LOW TABLE: a wide round table top covered by a lavender quilted cloth with dashed stitch lines and a scalloped hem hanging down all around, the table top is a FAT quilted slab with a clearly rounded thick edge, standing on a chunky cream cloud-shaped base made of three soft lobes, brown hand-drawn outline, painted gouache texture. It is almost the same all around, so the three views look alike except the base lobes and stitch lines turn with the object.',
  flower: 'a MOON FLOWER POT: a round lavender plant pot with a dashed stitch band and ONE pink square stitched patch on the FRONT only, brown soil on top, ONE thick short green stem, TWO very chubby fat green leaves (thick rounded leaf pads with real thickness and rounded edges, NOT thin sheets) and ONE big FAT cream crescent-moon bloom (a thick rounded crescent with a soft pink round heart in its curve), the crescent faces the FRONT with its opening to the RIGHT of the picture. In the side view the crescent bloom is seen edge-on as a thick rounded bar and the leaves are seen as thick rounded shapes. The back view is the mirrored crescent (opening to the LEFT) and the pot without the patch.',
  mailbox: 'a MOON MAILBOX: a chubby cream arched post box with a lavender quilted roof and dashed stitches, a pink star-shaped badge on a small arched door on the FRONT (the door is only on the front), one FAT chunky lavender flag (a thick rounded paddle on a thick pole, as big as a hand, not thin) on the RIGHT side of the box as seen from the front, a short thick cream post and a round lavender base disc. Side view: the flag paddle is seen with its thickness and the arched profile of the box; back view: the plain arched back without door and badge, the flag pole visible at the left edge.',
  telescope: 'a TELESCOPE: a chubby cream-and-lavender toy telescope barrel with a thick lavender lens ring with a round blue glass lens and a small eyepiece, tilted up about 35 degrees so the lens points to the front and RIGHT of the picture in the front view, a small pink star patch on the barrel, resting on a pivot ball on THREE VERY THICK fat rounded lavender tripod legs (fat sausage-like legs, nothing thin), all with rounded thick edges. Side view: the barrel pointing toward or away from the camera as a fat tube with the lens ring; back view: the barrel tilted to the LEFT with the eyepiece end facing the camera side.',
};
const BASE = `Prop turnaround sheet picture for 3D modelling. The reference picture shows the exact design to keep (ignore its dark purple background): ${D[ITEM]} KEEP EVERYTHING THE SAME as the reference: shape, proportions, colours, texture, outline style. Draw EXACTLY this same object in all three views. `;
const CHUNKY = ['table', 'flower', 'mailbox', 'telescope'].includes(ITEM) ? ' IMPORTANT: every form is CHUNKY with clearly ROUNDED THICK edges; show the real thickness and roundness of every edge, rim, leaf, flag, leg and petal in all three views (the side view must show the object as a thick solid body, never paper-thin, never a flat cut-out); simple few big shapes only. ' : '';
const RULES = CHUNKY + ' ONE image with THREE views of the SAME single object standing side by side in one row, evenly spaced, LEFT third = FRONT view, MIDDLE third = LEFT SIDE view (rotated 90 degrees), RIGHT third = BACK view (rotated 180 degrees), each centred in its own third with clear empty white margins between them, identical scale and identical ground line, orthographic-looking (no strong perspective), camera raised only about 10 degrees above the horizon, plain flat white background, no shadow, no ground plane, no labels, no text, no arrows, no glow, no sparkles, no extra props. ';
if (!D[ITEM]) throw new Error('unknown ITEM');
const est = QUALITY === 'high' ? 11 : 6;
if (DRY) {
  log(`DRY RUN: openai:gpt-image@2.5-sunburst quality ${QUALITY}, 1536x1024, 1 ref (${existsSync(REF)}), per-run cap ¥${CAP}, phase-2 total cap ¥${TOTAL}, ledger so far ¥${ledger.yen}, estimate ¥${est} (measured ¥8.72 high, 1 ref; ¥10.65 high, 3 refs)`);
  log(`plan: ${(BASE + RULES).length} chars`);
  process.exit(0);
}
if (existsSync(`${OUT}/${ITEM}/sheet.png`)) { log('sheet already exists, not repeating'); process.exit(0); }
// worst case still to pay after this sheet: the Tripo call (46.5)
if (ledger.yen + est + 46.5 > TOTAL + 0.001 && !existsSync(`${OUT}/${ITEM}/tripo-done`)) { log(`refused: ledger ¥${ledger.yen} + sheet ¥${est} + Tripo ¥46.5 would pass the total cap ¥${TOTAL}`); process.exit(0); }
if (est > CAP) { log(`refused: estimate ¥${est} > run cap ¥${CAP}`); process.exit(0); }
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const api = async (body, ms = 300_000) => {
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
try {
  const taskUUID = randomUUID();
  const j = await api([{ taskType: 'imageInference', taskUUID, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: BASE + RULES, width: 1536, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: [b64(REF)] }, settings: { quality: QUALITY } }]);
  let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
  if (!d) d = await waitFor(taskUUID);
  const yen = (d.cost ?? est / YEN) * YEN;
  const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
  writeFileSync(`${OUT}/${ITEM}/sheet.png`, buf);
  ledger.yen = +(ledger.yen + yen).toFixed(2); ledger.entries.push({ item: ITEM, step: 'sheet', quality: QUALITY, yen: +yen.toFixed(2), usd: d.cost ?? null });
  writeFileSync(ledgerF, JSON.stringify(ledger, null, 1));
  log(`sheet ok ¥${yen.toFixed(2)} (cost field ${d.cost}, quality ${QUALITY}); phase-2 ledger ¥${ledger.yen}`);
} catch (e) { log(`sheet error ${String(e).split(KEY).join('***').slice(0, 500)} (no retry: paid)`); process.exit(0); }
// split into front / side / back (content columns, else thirds), each a 1024 square on white
const meta = await sharp(`${OUT}/${ITEM}/sheet.png`).metadata();
const W = meta.width, H = meta.height;
const { data, info } = await sharp(`${OUT}/${ITEM}/sheet.png`).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const col = new Array(W).fill(0);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * info.channels; if (data[i] < 235 || data[i + 1] < 235 || data[i + 2] < 235) col[x]++; }
const runs = []; let st = -1, gap = 0;
for (let x = 0; x < W; x++) { if (col[x] > 3) { if (st < 0) st = x; gap = 0; } else if (st >= 0 && ++gap > 24) { runs.push([st, x - gap]); st = -1; gap = 0; } }
if (st >= 0) runs.push([st, W - 1]);
const cuts = runs.length === 3 ? [0, Math.round((runs[0][1] + runs[1][0]) / 2), Math.round((runs[1][1] + runs[2][0]) / 2), W] : [0, Math.round(W / 3), Math.round(2 * W / 3), W];
log(`split: ${runs.length === 3 ? 'by content columns' : `fallback thirds (found ${runs.length} runs)`} ${JSON.stringify(cuts)}`);
const names = ['front', 'side', 'back'];
// one common scale for all three views so the object keeps its size: square side = the widest piece / tallest content
for (let i = 0; i < 3; i++) {
  const w = cuts[i + 1] - cuts[i];
  const piece = await sharp(`${OUT}/${ITEM}/sheet.png`).flatten({ background: '#fff' }).extract({ left: cuts[i], top: 0, width: w, height: H }).png().toBuffer();
  const S = Math.max(w, H), l = Math.floor((S - w) / 2), t2 = Math.floor((S - H) / 2);
  const sq = await sharp(piece).extend({ left: l, right: S - w - l, top: t2, bottom: S - H - t2, background: '#ffffff' }).resize(1024, 1024).png().toBuffer();
  writeFileSync(`${OUT}/${ITEM}/${names[i]}.png`, sq);
  writeFileSync(`${OUT}/${ITEM}/${names[i]}.webp`, await sharp(sq).webp({ quality: 88 }).toBuffer());
}
await sharp(`${OUT}/${ITEM}/sheet.png`).webp({ quality: 85 }).toFile(`${OUT}/${ITEM}/sheet.webp`);
