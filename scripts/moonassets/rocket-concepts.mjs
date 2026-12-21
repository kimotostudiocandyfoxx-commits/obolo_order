// Moon rocket concepts: 4 images (one per direction), 3 style references. GPT Image 2.5 via Runware.
//   node scripts/moonassets/rocket-concepts.mjs <out dir>   env: RUNWARE_API_KEY (secret, never printed), M3D_TOOLS (sharp), MAX_YEN (default 25), DRY_RUN=1 (no API call)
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
let spent = 0, est = 9.6;
const prior = existsSync(`${OUT}/spent.json`) ? JSON.parse(readFileSync(`${OUT}/spent.json`, 'utf8')) : null;
if (prior) spent = prior.yen;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;
const COMMON = 'Use the reference pictures only for the painterly storybook style, soft pastel palette (cream, lavender, soft pink, navy) and the stitched-quilt lavender floor with dashed stitches; do not copy their subjects. SCENE: ONE cute rocket standing on a small round piece of the Moon plaza floor (a stitched quilt-like lavender floor with dashed stitches and a few soft cream clouds around its base) which is its launch spot, centred, the whole rocket and its launch spot fully visible, on a dark navy starry background with fine sparse stars. 3/4 front view, camera slightly from above. Painterly storybook illustration, hand-painted soft brush texture with a hand-drawn brown/navy brush outline, cute and very rounded shapes, soft even lighting, NO glow, NO bloom, NO lens flare, no flame. No text, no letters, no logo, no watermark, no characters. ';
const PICS = [
  { id: '1_chubby_pastel', p: 'ROCKET: a chubby pastel rocket with a cream body, lavender fins and a big round porthole window, resting on a puffy cloud base, decorated with a few small stitched patches. ' },
  { id: '2_crescent_moon', p: 'ROCKET: a crescent-moon rocket whose body or fins form a crescent moon shape, matching a cream-and-lavender crescent moon sofa, with a small star at the tip of the nose. ' },
  { id: '3_shell_pearl', p: 'ROCKET: a rocket inspired by a pink clam shell summon pad: scalloped shell-shaped fins, a pearl-like round nose cone, soft coral pink and cream body. ' },
  { id: '4_plush_patchwork', p: 'ROCKET: a hand-sewn plush toy rocket made of soft fabric with quilt patches, sewn buttons and visible stitches (matching the stitched floor), with small butterfly-wing-shaped fins. ' },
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
const REFDIR = 'design/concepts/moon/rocket';
const REFS = ['refs/ref-sofa.webp', 'refs/ref-shell.webp', 'refs/ref-floor.webp'];
if (DRY) {
  log(`DRY RUN: model openai:gpt-image@2.5-sunburst quality high, size ${SIZE}x${SIZE}, cap ¥${CAP}, already spent ¥${spent}`);
  log(`ESTIMATE: repo records say about ¥9.6 per 1024x1024 high picture with references (epic-planet-rich: ¥9.59 and ¥9.60) => ${PICS.length} pics about ¥${(PICS.length * 8.9).toFixed(1)}; planning figure ¥${est}/pic => ¥${(PICS.length * est).toFixed(1)}; cap ¥${CAP}; fits=${PICS.length * est <= CAP + 0.001}`);
  for (const pic of PICS) log(`plan ${pic.id}: prompt ${(pic.p + COMMON).length} chars, refs exist=${REFS.every((r) => existsSync(`${REFDIR}/${r}`))}, exists=${existsSync(`${OUT}/${pic.id}.webp`)}`);
  process.exit(0);
}
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const costs = prior?.costs ?? [];
let stop = false;
for (const pic of PICS) {
  if (stop) break;
  if (spent + est > CAP + 0.001) { log(`${pic.id}: skipped, cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)})`); continue; }
  if (existsSync(`${OUT}/${pic.id}.webp`)) { log(`${pic.id}: already exists, not repeating`); continue; }
  try {
    const taskUUID = randomUUID();
    const j = await api([{ taskType: 'imageInference', taskUUID, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: pic.p + COMMON, width: SIZE, height: SIZE, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: REFS.map((r) => b64(`${REFDIR}/${r}`)) }, settings: { quality: 'high' } }]);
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
