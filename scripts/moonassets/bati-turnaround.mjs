// Moon Bati (original look + small butterfly wings): a 3-view TURNAROUND (front, left side, back), one image per view, for a multiview 3D step.
//   node scripts/moonassets/bati-turnaround.mjs <out dir>   env: RUNWARE_API_KEY (secret, never printed), M3D_TOOLS (sharp), MAX_YEN (default 30), DRY_RUN=1 (no call), ONLY=side (one view, for the single allowed retry)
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
let spent = 0, est = 10;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${DRY ? '[DRY] ' : ''}${s}\n`); console.log(s); };
const W1 = 'design/concepts/moon/bati-original-wings/tripo-in/bati_w1g.webp';
const REF = 'design/concepts/moon/bati-original-reference.webp';
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;

const BASE = 'Character turnaround sheet picture for 3D modelling. The FIRST reference is the exact design (Bati: plump rounded pastel-pink mochi blob, watercolour and coloured-pencil texture, ONE soft swirl/curl of hair on top with a small cut notch at its tip, two small glossy black eyes, tiny "w" smile, big soft pink blush cheeks, two small round stubby feet, thin dark-reddish outline, and two small soft butterfly-style wings at the back / upper sides). The SECOND reference is the original look of the same creature. Draw EXACTLY this same creature: same body shape and proportions, same pastel pink colours (light, soft, not dark), same swirl, same face, same feet, same wings, same painted texture and outline. The whole creature has the same size, the same height and the same neutral standing pose in every view, wings in the same relaxed slightly open position, fully inside the frame, centred, with the feet on the same baseline. ';
const RULES = 'Plain flat white background, ONE single creature only, no shadow, no ground line, no text, no labels, no glow, no sparkles, no blur, no extra objects. Orthographic-looking straight view, no perspective tilt, camera exactly level with the body. ';
const PICS = [
  { id: 'front', p: 'View: exactly FRONT view, the creature looks straight at the camera, face fully visible, both wings visible symmetrically at the two sides of the body. ' },
  { id: 'side', p: 'View: exactly LEFT SIDE view (90 degrees), the creature faces to the left of the picture, pure profile: the swirl profile on top with its notch, the round belly, the nearest stubby foot, the cheek and one eye in profile, and the near wing seen from its side at a slight angle attached at the back of the body. ' },
  { id: 'back', p: 'View: exactly BACK view (180 degrees), the creature faces away from the camera: the plump smooth round back of the body in the same pastel pink painted texture (no face visible, not dark, not flat), the back of the swirl on top, both small butterfly wings visible from behind at the two sides, the two stubby feet at the bottom. ' },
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
  log(`DRY RUN: openai:gpt-image@2.5-sunburst quality high, refs ${W1} (${existsSync(W1)}) + ${REF} (${existsSync(REF)}), cap ¥${CAP}, est ¥${est}/pic, views ${todo.map((p) => p.id).join(',')}`);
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
    const j = await api([{ taskType: 'imageInference', taskUUID, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: BASE + pic.p + RULES, width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: [b64(W1), b64(REF)] }, settings: { quality: 'high' } }]);
    let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
    if (!d) d = await waitFor(taskUUID);
    const yen = (d.cost ?? est / YEN) * YEN; spent += yen; est = Math.max(est, yen);
    const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
    writeFileSync(`${OUT}/${pic.id}.png`, buf); // lossless original, kept for the 3D step
    let q = 90, out;
    do { out = await sharp(buf).resize(1024, 1024, { fit: 'inside' }).webp({ quality: q }).toBuffer(); q -= 8; } while (out.length > 290_000 && q > 30);
    writeFileSync(`${OUT}/${pic.id}.webp`, out);
    costs.push({ pic: pic.id, yen: +yen.toFixed(2) });
    log(`${pic.id}: ok ¥${yen.toFixed(2)} (total ¥${spent.toFixed(1)})`);
  } catch (e) { log(`${pic.id}: error ${String(e).split(KEY).join('***').slice(0, 500)} (no retry: paid)`); }
}
const done = PICS.map((p) => p.id).filter((id) => existsSync(`${OUT}/${id}.webp`));
if (done.length) {
  const T = 512;
  const tiles = await Promise.all(done.map(async (id, i) => ({ input: await sharp(`${OUT}/${id}.webp`).resize(T, T, { fit: 'cover' }).toBuffer(), left: i * T, top: 0 })));
  await sharp({ create: { width: T * done.length, height: T, channels: 3, background: '#fff' } }).composite(tiles).webp({ quality: 85 }).toFile(`${OUT}/sheet.webp`);
}
const prev = existsSync(`${OUT}/spent.json`) ? JSON.parse(readFileSync(`${OUT}/spent.json`, 'utf8')) : { yen: 0, costs: [] };
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +(prev.yen + spent).toFixed(2), costs: [...prev.costs, ...costs] }, null, 1));
log(`run done: ¥${spent.toFixed(1)}`);
