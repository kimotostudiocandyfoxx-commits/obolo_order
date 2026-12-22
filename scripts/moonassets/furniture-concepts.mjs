// Moon furniture / interior concepts: TWO sheets, FIVE items each (1536x1024). GPT Image 2.5 via Runware.
//   node scripts/moonassets/furniture-concepts.mjs <out dir>   env: RUNWARE_API_KEY (secret, never printed), M3D_TOOLS (sharp), MAX_YEN (default 30), DRY_RUN=1 (no API call), ONLY=A or B
// Never repeats a paid call: an existing sheet is skipped; an error is NOT retried; the first error stops the run.
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY_RUN === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!DRY && !KEY) throw new Error('RUNWARE_API_KEY is not set');
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const CAP = Number(process.env.MAX_YEN || 30);
const YEN = 155;
let spent = 0, est = 14.5; // planning figure; measured: 1536x1024 high with 1 reference = ¥8.72 (rocket-door turnaround)
const prior = existsSync(`${OUT}/spent.json`) ? JSON.parse(readFileSync(`${OUT}/spent.json`, 'utf8')) : null;
if (prior) spent = prior.yen;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${DRY ? '[DRY] ' : ''}${s}\n`); console.log(s); };
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;
const REFS = ['design/concepts/moon/sofa/round5/s5a.webp', 'design/concepts/moon/rocket/refs/ref-shell.webp', 'design/concepts/moon/rocket/1_chubby_pastel.webp'];

const COMMON = 'Concept sheet of FIVE separate cute pieces of furniture / interior decoration for a pastel storybook Moon plaza, to be modelled later as simple low-poly 3D toys. Use the reference pictures only for the painterly style, the soft pastel palette (cream, lavender, soft pink, peach-cream clouds, a little navy) and the stitched quilt look with dashed stitch lines; do not copy their subjects. Painterly storybook illustration, hand-painted gouache texture, hand-drawn brown/navy brush outline, very chubby rounded simple silhouettes with few parts and no thin fragile pieces, so each item reads clearly when small on a phone; solid colour areas, soft even lighting. Each item is drawn ONCE, complete, fully inside the picture, 3/4 front view slightly from above, standing on a small soft contact shadow only. The background of the whole picture is ONE plain flat muted lilac-navy colour with no stars, no floor, no horizon. LAYOUT: five items well separated with clear empty space between them, at the same scale feel, arranged as three items in the top row (top-left, top-centre, top-right) and two items in the bottom row (bottom-left, bottom-right, centred under the gaps). NO text, NO letters, NO numbers, NO labels, NO logo, NO watermark, NO glow, NO bloom, NO lens flare, NO sparkles, NO characters or people, no extra props. ';
const SHEETS = [
  { id: 'sheetA', p: 'THE FIVE ITEMS: (top-left) a fluffy round CLOUD CUSHION: a thick, puffy cream-white cloud-shaped floor cushion with three soft lobes and a few dashed quilt stitches, with a faint lavender underside. (top-centre) a PLUSH STAR: a chubby five-pointed sewn plush star toy in soft butter-yellow and cream with stitched seams and a pink stitched patch, no face, sitting upright on its two lower points. (top-right) a ROUND LOW TABLE: a short, wide round table top covered by a lavender quilted cloth with dashed stitches and a scalloped hem hanging down, standing on a thick cream cylinder base shaped like a small cloud, with an empty flat top. (bottom-left) a small CRESCENT-MOON BOOKSHELF: a chubby cream crescent moon standing upright on a round base, its inner curve holding three shelves with a few thick rounded lavender, pink and blue book blocks and one tiny star ornament; no thin parts. (bottom-right) a CRESCENT SWING: a very chubby cream crescent-moon seat with a soft lavender cushion hanging by two thick rope loops from a sturdy rounded cream arch frame with two fat legs on a round base, the whole swing clearly the tallest of the five items. ' },
  { id: 'sheetB', p: 'THE FIVE ITEMS: (top-left) a MOON LAMP: a smooth cream crescent moon on a short chubby lavender stem and round base, the crescent itself is a solid matte painted shade (it is NOT lit and has no glow or light rays). (top-centre) a TELESCOPE: a chubby cream-and-lavender toy telescope with a thick short barrel with a round lens ring and a small eyepiece, tilted up, on a sturdy three-legged rounded tripod with fat legs and a small star patch on the barrel. (top-right) a MOON FLOWER POT: a round lavender plant pot with a dashed stitch band and a pink patch, holding one big cheerful moon-flower: a thick green stem, two chubby leaves and a large cream crescent-shaped bloom with a soft pink centre; simple and sturdy. (bottom-left) a MAILBOX: a chubby cream post box shaped like a rounded arch with a lavender roof, a round pink star-shaped door badge, a small lavender flag on the side and a short thick cream post on a round base. (bottom-right) a MINI PLANET ON A STAND: a small soft watercolour planet ball (pastel pink and cream with one lavender ring tilted around it, like a toy globe) floating-looking but held by a short thick curved cream arm on a round lavender base. ' },
];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const todo = SHEETS.filter((s) => !only || only.includes(s.id.slice(-1)) || only.includes(s.id));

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
if (DRY) {
  log(`DRY RUN: openai:gpt-image@2.5-sunburst quality high, 1536x1024, ${REFS.length} references (all exist=${REFS.every(existsSync)}), cap ¥${CAP}, already spent ¥${spent}`);
  log(`ESTIMATE: measured ¥8.72 for a 1536x1024 high picture with 1 reference (rocket-door turnaround); ¥9.6 for 1024x1024 with 3 references. Planning figure ¥${est}/sheet (covers 3 references) => ¥${(todo.length * est).toFixed(1)} worst case for ${todo.length} sheets, expected about ¥${(todo.length * 10.5).toFixed(0)}; fits cap=${todo.length * est <= CAP}`);
  for (const s of todo) log(`plan ${s.id}: prompt ${(s.p + COMMON).length} chars, exists=${existsSync(`${OUT}/${s.id}.webp`)}`);
  process.exit(0);
}
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const costs = prior?.costs ?? [];
let stop = false;
for (const s of todo) {
  if (stop) break;
  if (spent + est > CAP + 0.001) { log(`${s.id}: skipped, cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)})`); continue; }
  if (existsSync(`${OUT}/${s.id}.png`)) { log(`${s.id}: already exists, not repeating`); continue; }
  try {
    const taskUUID = randomUUID();
    const j = await api([{ taskType: 'imageInference', taskUUID, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: s.p + COMMON, width: 1536, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: REFS.map(b64) }, settings: { quality: 'high' } }]);
    let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
    if (!d) d = await waitFor(taskUUID);
    const yen = (d.cost ?? est / YEN) * YEN; spent += yen; est = Math.max(est, yen);
    const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
    writeFileSync(`${OUT}/${s.id}.png`, buf);
    const meta = await sharp(buf).metadata();
    let q = 90, out;
    do { out = await sharp(buf).webp({ quality: q }).toBuffer(); q -= 8; } while (out.length > 450_000 && q > 30);
    writeFileSync(`${OUT}/${s.id}.webp`, out);
    costs.push({ pic: s.id, yen: +yen.toFixed(2), usd: d.cost ?? null, size: `${meta.width}x${meta.height}`, bytes: out.length });
    log(`${s.id}: ok ¥${yen.toFixed(2)} (cost field ${d.cost}) ${meta.width}x${meta.height} webp ${out.length} bytes (total ¥${spent.toFixed(1)})`);
  } catch (e) { log(`${s.id}: error ${String(e).split(KEY).join('***').slice(0, 500)} (no retry: paid); stopping the run`); stop = true; }
}
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +spent.toFixed(2), costs, cap: CAP }, null, 1));
log(`run done: ¥${spent.toFixed(1)}`);

// labelled contact sheets (numbers + English ids only: runner fonts may lack Japanese)
const NAMES = { sheetA: ['1 cloud-cushion', '2 plush-star', '3 round-table', '4 crescent-bookshelf', '5 crescent-swing'], sheetB: ['6 moon-lamp', '7 telescope', '8 moon-flower-pot', '9 mailbox', '10 mini-planet'] };
const POS = [[1 / 6, 0.02], [3 / 6, 0.02], [5 / 6, 0.02], [1 / 3, 0.52], [2 / 3, 0.52]];
for (const s of SHEETS) {
  if (!existsSync(`${OUT}/${s.id}.png`)) continue;
  const W = 1536, H = 1024;
  const tags = NAMES[s.id].map((n, i) => { const x = Math.round(POS[i][0] * W), y = Math.round(POS[i][1] * H) + 14; return `<g><rect x="${x - 120}" y="${y}" width="240" height="40" rx="20" fill="#fff" fill-opacity=".9" stroke="#5a4a7a" stroke-width="2"/><text x="${x}" y="${y + 27}" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="700" fill="#33295a" text-anchor="middle">${n}</text></g>`; }).join('');
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${tags}</svg>`);
  await sharp(`${OUT}/${s.id}.png`).composite([{ input: svg }]).png().toFile(`${OUT}/contact-${s.id}.png`);
  log(`contact-${s.id}.png written`);
}
