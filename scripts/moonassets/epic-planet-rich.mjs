// Epic planet rich: 2 images (Jupiter, Mercury), each redrawn from the app's own planet-jump globe as the reference. GPT Image 2.5 via Runware.
//   node scripts/moonassets/epic-planet-rich.mjs <out dir>   env: RUNWARE_API_KEY (secret, never printed), M3D_TOOLS (sharp), MAX_YEN (default 25), DRY_RUN=1 (no API call)
// Never repeats a paid call: existing picture is skipped; an error is NOT retried; the first error stops the run.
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
const SIZE = 1024;
let spent = 0, est = 10;
const prior = existsSync(`${OUT}/spent.json`) ? JSON.parse(readFileSync(`${OUT}/spent.json`, 'utf8')) : null;
if (prior) spent = prior.yen;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;
const COMMON = 'The reference picture is the owner\'s own deformed painterly planet. Redraw it as a RICHER painterly planet: keep exactly the same silhouette, identity, colour palette and motifs as the reference, but with much richer, more detailed painterly texture (visible fine brush strokes), depth and cinematic lighting: warm key light from the upper left, soft atmospheric rim glow, subtle shadow side. ONE single complete round planet sphere, centred, filling about 78% of the frame width, on a dark deep-navy starry background with fine sparse stars, suited to being shown as a big planet at the bottom of a phone screen. No text, no logo, no watermark, no rings, no extra objects.';
const PICS = [
  { id: 'JUPITER_RICH', ref: 'refs/ref-jupiter.webp', p: 'SUBJECT: Jupiter as in the reference: cream and orange cloud stripes, forest-green belts of tree canopy with tiny white waterfalls, and a big gold-orange spiral swirl storm with autumn leaves in the middle. ' },
  { id: 'MERCURY_RICH', ref: 'refs/ref-mercury.webp', p: 'SUBJECT: Mercury as in the reference: a deep navy night sea with white foam and wave crests, cloud-white edges, small dark islands with tiny glowing castle lights, and a mint-green and violet aurora curtain at the top. ' },
];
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
const REFDIR = 'design/concepts/moon/epic-planet-rich';
if (DRY) {
  log(`DRY RUN: model openai:gpt-image@2.5-sunburst quality high, size ${SIZE}x${SIZE}, cap ¥${CAP}, already spent ¥${spent}`);
  log(`ESTIMATE: repo records say ¥8.9 per 1024x1024 high picture with references (planet picker, 9 pics about ¥80) => ${PICS.length} pics about ¥${(PICS.length * 8.9).toFixed(1)}; worst-case planning figure ¥${est}/pic => ¥${PICS.length * est}; cap ¥${CAP}; fits=${PICS.length * est <= CAP}`);
  for (const pic of PICS) log(`plan ${pic.id}: prompt ${(pic.p + COMMON).length} chars, ref ${pic.ref} exists=${existsSync(`${REFDIR}/${pic.ref}`)}, exists=${existsSync(`${OUT}/${pic.id}.webp`)}`);
  process.exit(0);
}
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const costs = prior?.costs ?? [];
let stop = false;
for (const pic of PICS) {
  if (stop) break;
  if (spent + est > CAP) { log(`${pic.id}: skipped, cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)})`); continue; }
  if (existsSync(`${OUT}/${pic.id}.webp`)) { log(`${pic.id}: already exists, not repeating`); continue; }
  try {
    const taskUUID = randomUUID();
    const j = await api([{ taskType: 'imageInference', taskUUID, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: pic.p + COMMON, width: SIZE, height: SIZE, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: [b64(`${REFDIR}/${pic.ref}`)] }, settings: { quality: 'high' } }]);
    let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
    if (!d) d = await waitFor(taskUUID);
    const yen = (d.cost ?? est / YEN) * YEN; spent += yen; est = Math.max(est, yen);
    const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
    const meta = await sharp(buf).metadata();
    writeFileSync(`${OUT}/${pic.id}.png`, buf);
    const out = await sharp(buf).webp({ quality: 92 }).toBuffer();
    writeFileSync(`${OUT}/${pic.id}.webp`, out);
    costs.push({ pic: pic.id, yen: +yen.toFixed(2), usd: d.cost ?? null, size: `${meta.width}x${meta.height}`, bytes: out.length });
    log(`${pic.id}: ok ¥${yen.toFixed(2)} (cost field ${d.cost}) ${meta.width}x${meta.height} ${out.length} bytes (total ¥${spent.toFixed(1)})`);
  } catch (e) { log(`${pic.id}: error ${String(e).split(KEY).join('***').slice(0, 500)} (no retry: paid); stopping the run`); stop = true; }
}
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +spent.toFixed(2), costs }, null, 1));
log(`run done: ¥${spent.toFixed(1)}`);
