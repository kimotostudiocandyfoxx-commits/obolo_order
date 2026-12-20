// Moon friend body (floating chibi body without head): modeling-ready pictures for ONE Tripo call. Standing A-pose version (round 3).
//   node scripts/moonassets/images.mjs <out dir>   env: RUNWARE_API_KEY (GitHub secret, never printed), M3D_TOOLS (sharp), MAX_YEN (default 100)
// Model: openai:gpt-image@2.5-sunburst quality high with the owner's reference picture(s) as input; falls back to bytedance:seedream@5.0-pro.
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const CAP = Number(process.env.MAX_YEN || 40);
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const YEN = 155;
let spent = 0, est = 12;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;
const REF = 'design/concepts/moon/refs/ref_friends.webp';

const RULES = 'Plain flat uniform light-grey background (#d9d9d9) edge to edge. ONE single object, fully inside the frame with a margin, centred. No shadow, no ground, no floor line, no reflection, no text, no glow, no bloom, no sparkles, no blur. Even soft flat lighting, same colours and same shape in every view. Hand-painted storybook look like the reference: soft painted cloth texture, thin dark-brown outline. ';
const HERO_REF = 'design/concepts/moon/body/body_hero.webp';
const BODY = 'Draw the small chibi robed BODY ONLY of the characters in the first reference picture, the SAME body as in the second reference picture (same red robe with woven cream-and-rose trim, blue tassel clasp, dark baggy trousers, brown lace-up boots, bare hands), as an object for 3D modelling, but now STANDING on its own two feet in a neutral relaxed A-pose: both feet flat, standing, about one boot-width apart, legs straight, knees not raised, the weight even; the arms hang slightly away from the body (about 25 degrees, like an A-pose) with the hands open and relaxed, fingers slightly apart; the red robe open at the front like the reference, the hood lying flat and folded down on the back of the shoulders. The HEAD IS COMPLETELY REMOVED: no head, no hair, no face: the body ends at a clean flat round collar opening at the top (a cream-trimmed round neckline, hollow, nothing sticking out of it). Same chunky chibi proportions as the second reference. No floating, no raised knees, no running. ';
const PICS = [
  { id: 'stand_hero', refs: [REF, HERO_REF], dep: [], p: BODY + 'Camera: front three-quarter view, camera level with the body, the whole body including both boots visible. ' },
  { id: 'stand_side', refs: [REF, HERO_REF], dep: ['stand_hero'], p: BODY + 'Camera: exact side view (profile), the feet on the same line. ' },
  { id: 'stand_back', refs: [REF, HERO_REF], dep: ['stand_hero'], p: BODY + 'Camera: back three-quarter view, seen from behind (plain red back, the hood folded flat). ' },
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
const MODELS = [
  { id: 'openai:gpt-image@2.5-sunburst', extra: { settings: { quality: 'high' } } },
  { id: 'bytedance:seedream@5.0-pro', extra: {} },
];
const costs = [];
for (const pic of PICS) {
  if (ONLY.length && !ONLY.includes(pic.id)) continue;
  const refs = [...pic.refs.map(b64), ...pic.dep.filter((d) => existsSync(`${OUT}/${d}.webp`)).map((d) => b64(`${OUT}/${d}.webp`))];
  let ok = false;
  for (const m of MODELS) {
    if (spent + est > CAP) { log(`${pic.id}: skipped, cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)})`); ok = true; break; }
    try {
      const taskUUID = randomUUID();
      const j = await api([{ taskType: 'imageInference', taskUUID, model: m.id, positivePrompt: pic.p + RULES + (refs.length > 1 ? 'The first reference is the design; the later references show the same object from another angle: keep it identical. ' : ''), width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: refs }, ...m.extra }]);
      let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
      if (!d) d = await waitFor(taskUUID);
      const yen = (d.cost ?? est / YEN) * YEN; spent += yen; est = Math.max(est, yen);
      const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
      let q = 85, out;
      do { out = await sharp(buf).resize(1024, 1024, { fit: 'inside' }).webp({ quality: q }).toBuffer(); q -= 8; } while (out.length > 290_000 && q > 30);
      writeFileSync(`${OUT}/${pic.id}.webp`, out);
      costs.push({ pic: pic.id, model: m.id, yen: +yen.toFixed(2) });
      log(`${pic.id}: ok ${m.id} ¥${yen.toFixed(2)} (total ¥${spent.toFixed(1)})`);
      ok = true; break;
    } catch (e) { log(`${pic.id}: ${m.id} error ${String(e).split(KEY).join('***').slice(0, 500)}`); }
  }
  if (!ok) log(`${pic.id}: failed on all models`);
}
const done = PICS.map((p) => p.id).filter((id) => existsSync(`${OUT}/${id}.webp`));
if (done.length) {
  const T = 341;
  const tiles = await Promise.all(done.map(async (id, i) => ({ input: await sharp(`${OUT}/${id}.webp`).resize(T, T, { fit: 'cover' }).toBuffer(), left: (i % 3) * T, top: Math.floor(i / 3) * T })));
  await sharp({ create: { width: T * 3, height: T, channels: 3, background: '#fff' } }).composite(tiles).webp({ quality: 80 }).toFile(`${OUT}/sheet.webp`);
}
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +spent.toFixed(2), costs }, null, 1));
log(`run done: ¥${spent.toFixed(1)}`);
