// Moon Bati (original look) + wings: 4 concept variants.
//   node scripts/moonassets/bati-original-wings.mjs <out dir>   env: RUNWARE_API_KEY (secret, never printed), M3D_TOOLS (sharp), MAX_YEN (default 45), DRY_RUN=1 (no API call, prints the plan)
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY_RUN === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!DRY && !KEY) throw new Error('RUNWARE_API_KEY is not set');
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const CAP = Number(process.env.MAX_YEN || 45);
const YEN = 155;
let spent = 0, est = 11;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };
const REF = 'design/concepts/moon/bati-original-reference.webp';
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;

const BASE = 'The reference picture shows the owner\'s character "Bati": a plump rounded peach-pink mochi-like blob, watercolour and coloured-pencil texture, ONE soft swirl/curl of hair on top with a small cut notch at its tip, two small glossy black round eyes, a tiny "w" shaped smile, big soft pink blush cheeks, two small round stubby feet at the bottom, thin dark-reddish outline. Draw EXACTLY this same creature (same body shape, same colours, same swirl, same face, same blush, same feet, same outline and painted texture, same proportions) and ONLY ADD a pair of small wings attached at the back / upper sides of the body, so the face, swirl and feet stay fully clear and visible. The wings are cute, soft, hand-painted in the same watercolour and coloured-pencil style, in pale peach-pink and cream with a thin dark-reddish outline, small and in proportion to a palm-sized body. ';
const RULES = 'Camera: front three-quarter view, the whole creature with both wings fully inside the frame, centred. Plain flat white background. ONE single creature only, not two. No shadow, no ground, no text, no glow, no bloom, no sparkles, no blur, no extra accessories. ';
const PICS = [
  { id: 'w1_small_butterfly', p: 'Wings: small butterfly-style wings, each a soft rounded upper lobe and a smaller lower lobe, about half the body width in total span, held slightly open and tilted back. ' },
  { id: 'w2_large_butterfly', p: 'Wings: slightly larger butterfly-style wings, soft rounded upper and lower lobes with a few painted vein lines, total span a bit wider than the body, spread gently as if flapping softly. ' },
  { id: 'w3_round_fairy', p: 'Wings: tiny round fairy wings, two small plump rounded oval wings (like little leaves or petals) on each side, very small, with soft translucent painted look and a thin outline. ' },
  { id: 'w4_swirl_motif', p: 'Wings: each wing is shaped like a small copy of the swirl/curl on top of the head, a soft curled tip with the same small cut notch, same peach-pink shading as the swirl, like two little swirl-shaped wings. ' },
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

if (DRY) {
  log(`DRY RUN: model openai:gpt-image@2.5-sunburst quality high, ref ${REF} exists=${existsSync(REF)}, cap ¥${CAP}, est ¥${est}/pic, ${PICS.length} pics (max ${Math.floor(CAP / est)} fit the cap)`);
  for (const pic of PICS) log(`plan ${pic.id}: ${(BASE + pic.p + RULES).length} chars`);
  process.exit(0);
}
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const costs = [];
for (const pic of PICS) {
  if (spent + est > CAP) { log(`${pic.id}: skipped, cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)})`); continue; }
  if (existsSync(`${OUT}/${pic.id}.webp`)) { log(`${pic.id}: already exists, not repeating`); continue; }
  try {
    const taskUUID = randomUUID();
    const j = await api([{ taskType: 'imageInference', taskUUID, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: BASE + pic.p + RULES, width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: [b64(REF)] }, settings: { quality: 'high' } }]);
    let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
    if (!d) d = await waitFor(taskUUID);
    const yen = (d.cost ?? est / YEN) * YEN; spent += yen; est = Math.max(est, yen);
    const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
    let q = 88, out;
    do { out = await sharp(buf).resize(1024, 1024, { fit: 'inside' }).webp({ quality: q }).toBuffer(); q -= 8; } while (out.length > 290_000 && q > 30);
    writeFileSync(`${OUT}/${pic.id}.webp`, out);
    costs.push({ pic: pic.id, yen: +yen.toFixed(2) });
    log(`${pic.id}: ok ¥${yen.toFixed(2)} (total ¥${spent.toFixed(1)})`);
  } catch (e) { log(`${pic.id}: error ${String(e).split(KEY).join('***').slice(0, 500)} (no retry: paid)`); }
}
const done = PICS.map((p) => p.id).filter((id) => existsSync(`${OUT}/${id}.webp`));
if (done.length) {
  const T = 512;
  const tiles = await Promise.all(done.map(async (id, i) => ({ input: await sharp(`${OUT}/${id}.webp`).resize(T, T, { fit: 'cover' }).toBuffer(), left: (i % 2) * T, top: Math.floor(i / 2) * T })));
  await sharp({ create: { width: T * 2, height: T * 2, channels: 3, background: '#fff' } }).composite(tiles).webp({ quality: 82 }).toFile(`${OUT}/sheet.webp`);
}
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +spent.toFixed(2), costs }, null, 1));
log(`run done: ¥${spent.toFixed(1)}`);
