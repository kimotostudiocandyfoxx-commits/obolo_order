// Moon furniture phase 2, step 1: ONE sheet per item with a 3-view TURNAROUND (front, left side, back), cut into front/side/back for Tripo multiview.
//   node scripts/moonassets/furniture-turnaround.mjs <phase2 dir>   env: RUNWARE_API_KEY (secret), M3D_TOOLS (sharp), ITEM (cushion|star|lamp|table|flower|mailbox|telescope|shelf|planet|swing), MAX_YEN (per run), TOTAL_CAP (default 165, all phase-2 spend incl. Tripo, read from <dir>/ledger.json), QUALITY (medium|high), DRY_RUN=1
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
  lamp: 'a MOON LAMP ornament: a FAT, plump cream crescent moon shaped like a thick rounded croissant or banana: its cross-section is a round oval, so BOTH faces and the whole rim are clearly rounded and puffy (NOT a flat cut-out slab, NOT an extruded flat shape), both tips are blunt, rounded and COMPLETE (nothing cut off), mounted on a short chubby lavender cylindrical stem standing on a round low lavender base disc with one dashed stitch line. It is a painted object, NOT lit: no glow, no light rays. Front = the whole crescent face with the opening to the RIGHT of the picture and the tips pointing up and right; side = the crescent seen edge-on as a plump rounded oval bar above the stem and base with rounded ends; back = the mirrored crescent (opening to the LEFT) with the same stem and base.',
  shelf: 'a CRESCENT BOOKSHELF: a very chubby SOLID cream crescent moon standing upright on a round low lavender base disc, a thick plump body like a thick rounded croissant, the crescent opening to the RIGHT of the picture in the front view; in its inner curve sit TWO chunky shelf ledges with only FIVE fat rounded book blocks (lavender, pink and blue) and one small cream star ornament, all shapes thick, rounded and merged into one solid simple body: no thin boards, no hollow gaps, no tiny items. Side view: the crescent seen edge-on as a thick plump rounded bar on its base (the books are not visible). Back view: the mirrored crescent with a plain cream back, no books.',
  planet: 'a MINI PLANET ON A STAND: a chunky toy planet ball with soft pink and cream stripes, ONE THICK lavender ring (a fat donut-like torus, as thick as a finger) tilted around its middle, held by ONE THICK curved cream arm (like a fat banana arc, nothing thin) that rises from a round low lavender base disc with a dashed stitch line. Front = the arm on the RIGHT of the planet and the ring tilted; side = the ring seen at its thick edge and the arm in profile; back = the arm on the LEFT.',
  swing: 'a CUTE CRESCENT MOON SEAT ON A STAND, a toy playground seat: a chunky SOLID cream arch frame (a fat rounded upside-down U with thick legs) standing on a round low cream base disc; a plump cream crescent-moon seat with a puffy lavender cushion in its curve is joined to the top bar of the arch by two THICK short cream bars (solid, as wide as a thumb), sitting close inside the arch; all parts are thick and rounded with no thin gaps. Front = looking through the arch at the seat (the crescent opens upward like a seat), side = the arch seen edge-on as a thick pillar and the seat edge-on, back = the same as the front seen from behind.',
  table: 'a ROUND LOW TABLE: a wide round table top covered by a lavender quilted cloth with dashed stitch lines and a scalloped hem hanging down all around, the table top is a FAT quilted slab with a clearly rounded thick edge, standing on a chunky cream cloud-shaped base made of three soft lobes, brown hand-drawn outline, painted gouache texture. It is almost the same all around, so the three views look alike except the base lobes and stitch lines turn with the object.',
  flower: 'a MOON FLOWER POT: a round lavender plant pot with a dashed stitch band and ONE pink square stitched patch on the FRONT only, brown soil on top, ONE thick short green stem, TWO very chubby fat green leaves (thick rounded leaf pads with real thickness and rounded edges, NOT thin sheets) and ONE big FAT cream crescent-moon bloom (a thick rounded crescent with a soft pink round heart in its curve), the crescent faces the FRONT with its opening to the RIGHT of the picture. In the side view the crescent bloom is seen edge-on as a thick rounded bar and the leaves are seen as thick rounded shapes. The back view is the mirrored crescent (opening to the LEFT) and the pot without the patch.',
  mailbox: 'a MOON MAILBOX: a chubby cream arched post box with a lavender quilted roof and dashed stitches, a pink star-shaped badge on a small arched door on the FRONT (the door is only on the front), one FAT chunky lavender flag (a thick rounded paddle on a thick pole, as big as a hand, not thin) on the RIGHT side of the box as seen from the front, a short thick cream post and a round lavender base disc. Side view: the flag paddle is seen with its thickness and the arched profile of the box; back view: the plain arched back without door and badge, the flag pole visible at the left edge.',
  telescope: 'a TELESCOPE, drawn very consistently: a chubby toy telescope with a thick cream barrel that is WIDE at the BACK end and NARROWER toward the FRONT end; the FRONT (narrow) end carries a thick lavender lens ring with a clearly visible round shiny blue GLASS LENS; the BACK (wide) end is closed with a thick lavender cap with a small round knob; cream barrel with dashed stitches and one pink star patch; it is tilted up about 35 degrees and rests on a pivot ball on THREE VERY THICK fat rounded sausage-like lavender tripod legs (nothing thin). FRONT view of the sheet: the telescope seen exactly from its SIDE, the barrel rising from the lower LEFT (wide capped back end with the knob) to the upper RIGHT (narrow front end with the lens ring and glass). SIDE view of the sheet: the telescope seen from the FRONT, looking straight down the barrel: the lens ring with the blue glass is the nearest thing, the wide barrel and the capped back behind it, the three fat legs below. BACK view of the sheet: the exact mirror image of the first view, the barrel rising from the lower RIGHT (wide capped back end) to the upper LEFT (narrow front end with lens ring and glass).',
};
const BASE = `Prop turnaround sheet picture for 3D modelling. The reference picture shows the exact design to keep (ignore its dark purple background): ${D[ITEM]} KEEP EVERYTHING THE SAME as the reference: shape, proportions, colours, texture, outline style. Draw EXACTLY this same object in all three views. `;
const CHUNKY = ['table', 'flower', 'mailbox', 'telescope', 'lamp', 'shelf', 'planet', 'swing'].includes(ITEM) ? ' IMPORTANT: every form is CHUNKY with clearly ROUNDED THICK edges; show the real thickness and roundness of every edge, rim, leaf, flag, leg and petal in all three views (the side view must show the object as a thick solid body, never paper-thin, never a flat cut-out); simple few big shapes only. ' : '';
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
// split into front / side / back with a clear margin on every side (furniture-split.mjs)
const { splitSheet } = await import('./furniture-split.mjs');
await splitSheet(sharp, `${OUT}/${ITEM}/sheet.png`, `${OUT}/${ITEM}`, Number(process.env.FILL || 0.6), log);
await sharp(`${OUT}/${ITEM}/sheet.png`).webp({ quality: 85 }).toFile(`${OUT}/${ITEM}/sheet.webp`);
