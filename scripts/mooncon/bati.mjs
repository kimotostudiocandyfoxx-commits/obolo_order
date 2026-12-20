// Moon-form Bati images (palm-sized, oval). GPT Image 2.5 (openai:gpt-image@2.5-sunburst, quality high) through Runware with the CURRENT planet Bati as reference
// (design/style-ac/planetmini/r18/out/bati-base-rose.webp: pink mochi slime, tuft, dot eyes, cat mouth, cheeks). Falls back to Seedream 5 Pro if reference input fails.
//   node scripts/mooncon/bati.mjs <out dir>   env: RUNWARE_API_KEY, M3D_TOOLS (sharp), MAX_YEN (default 50), DRY=1
import { mkdirSync, writeFileSync, appendFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!KEY && !DRY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const CAP = Number(process.env.MAX_YEN || 50), YEN = 155;
let spent = 0, est = 12;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };
const refBuf = await sharp('design/style-ac/planetmini/r18/out/bati-base-rose.webp').resize(1024, 1024, { fit: 'inside' }).jpeg({ quality: 90 }).toBuffer();
const REF = `data:image/jpeg;base64,${refBuf.toString('base64')}`;

const BASE = 'Hero picture of the MOON form of Bati, the small round companion creature shown in the reference picture. Keep EXACTLY the same character and the same face as the reference: soft pink mochi-slime body with a small two-lobed tuft on top, two small dark round dot eyes with a tiny white catch-light set wide apart, a tiny cat-like omega mouth just under the eyes, and two soft rosy cheek spots. ' +
  'The Moon form is VERY SMALL, palm-sized, cute: a roughly OVAL body (a little wider than tall), seen from the front three-quarter view, centred. Its size is shown by a small soft crescent-moon cushion (hand-sized) lying right beside it, bigger than the creature by only a little. NO person, no hands, no text, no emoji. ' +
  'Plain flat light cream background, only a small flat soft grey ground shadow. Flat hand-painted watercolour and gouache look like the reference, thin warm brown outline, gentle paper grain. NO glow, NO bloom, NO sparkles, NO blur. ';
const SHOTS = [
  ['moonbati1', 'Variant 1: the plain oval body only, nothing on it, the crescent cushion beside it.'],
  ['moonbati2', 'Variant 2: the oval body with one tiny crescent-moon ornament (a small flat cream crescent charm) fixed on the tuft, the crescent cushion beside it.'],
  ['moonbati3', 'Variant 3: the oval body with a small subtle moon-craters pattern: a few soft round crater dimples in slightly darker pink on its body, the face unchanged, the crescent cushion beside it.'],
  ['moonbati4', 'Variant 4: the oval body curled up and resting cuddled inside the curve of a small crescent moon (the crescent is its bed), looking out at us.'],
].map(([id, v]) => [id, BASE + v]);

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
const MODELS = [
  { id: 'openai:gpt-image@2.5-sunburst', extra: { settings: { quality: 'high' } }, short: 'gpt-image-2-5' },
  { id: 'bytedance:seedream@5.0-pro', extra: {}, short: 'seedream-5-pro' },
];
let mi = 0;
const done = [], costs = [];
for (const [id, prompt] of SHOTS) {
  if (spent + est > CAP) { log(`${id}: skipped, cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)})`); continue; }
  for (;;) {
    const m = MODELS[mi];
    try {
      if (DRY) { await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#eed' } }).webp().toFile(`${OUT}/${id}.webp`); done.push(id); break; }
      const taskUUID = randomUUID();
      const j = await api([{ taskType: 'imageInference', taskUUID, model: m.id, positivePrompt: prompt, width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: [REF] }, ...m.extra }]);
      let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
      if (!d) d = await waitFor(taskUUID);
      const yen = (d.cost ?? est / YEN) * YEN; spent += yen; est = Math.max(est, yen);
      const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
      let q = 84, out;
      do { out = await sharp(buf).resize(1024, 1024, { fit: 'inside' }).webp({ quality: q }).toBuffer(); q -= 8; } while (out.length > 300_000 && q > 30);
      writeFileSync(`${OUT}/${id}.webp`, out); done.push(id); costs.push({ pic: id, model: m.id, yen: +yen.toFixed(2) });
      log(`${id}: ok ${m.short} ¥${yen.toFixed(2)} (total ¥${spent.toFixed(1)})`);
      break;
    } catch (e) {
      log(`${id}: error ${m.short} ${String(e).replace(KEY || '\0', '***').slice(0, 600)}`);
      if (mi < MODELS.length - 1) { mi++; log('falling back to ' + MODELS[mi].short); continue; }
      break;
    }
  }
}
if (done.length) {
  const T = 512;
  const tiles = await Promise.all(done.map(async (id, i) => ({ input: await sharp(`${OUT}/${id}.webp`).resize(T, T, { fit: 'cover' }).toBuffer(), left: (i % 2) * T, top: Math.floor(i / 2) * T })));
  await sharp({ create: { width: T * 2, height: T * Math.ceil(done.length / 2), channels: 3, background: '#fff' } }).composite(tiles).webp({ quality: 80 }).toFile(`${OUT}/sheet.webp`);
}
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +spent.toFixed(2), costs, done }, null, 1));
log(`run done: ¥${spent.toFixed(1)}`);
