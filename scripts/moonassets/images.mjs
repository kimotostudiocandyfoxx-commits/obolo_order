// My Moon plaza: modeling-ready images (clean single object, flat grey background) for Tripo.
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
const CAP = Number(process.env.MAX_YEN || 100);
const YEN = 155;
let spent = 0, est = 12;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;
const SOFA_REF = 'design/concepts/moon/refs/ref_sofa.webp';
const DOME_REF = 'design/concepts/moon/refs/ref_dome.webp';

const RULES = 'Plain flat uniform light-grey background (#d9d9d9) edge to edge. ONE single object, fully inside the frame with a margin, centred. No shadow, no ground, no floor line, no reflection, no text, no people, no characters, no glow, no bloom, no sparkles, no blur. Even soft flat lighting, same colours and same shape in every view. Hand-painted storybook look: flat colour shapes, thin warm brown outline. ';
const SOFA = 'Draw EXACTLY the floating crescent-moon bed-sofa of the reference picture, as an object for 3D modelling: a large crescent-moon shaped bed-sofa, smooth cream outer shell, deep quilted fluffy lavender and cream mattress inside, two lavender pillows and one small cream pillow at the head end, a draped lavender blanket with short fringe over the side, two small star charms and one tiny crescent charm on the shell. ONLY the sofa: leave out the round side stool and its box completely. ';
const CLOUD = 'Draw a fluffy RING of cream and pale-lavender swirled storybook clouds, like the cloud foot of the glass globe in the reference picture, as an object for 3D modelling: thick rounded puffy cloud lobes with curled spiral swirls, cream with soft lavender shading, a continuous wide ring that is about 3 times wider than it is tall, with an OPEN EMPTY CENTRE (a round hole in the middle, nothing inside it). No glass globe, no moon, no stars, no yellow rays, no sofa. ';
const PICS = [
  { id: 'sofa_hero', refs: [SOFA_REF], dep: [], p: SOFA + 'Camera: front three-quarter view from the open (inner) side, slightly above, the whole crescent visible. ' },
  { id: 'sofa_side', refs: [SOFA_REF], dep: ['sofa_hero'], p: SOFA + 'Camera: exact side view (profile), camera perfectly level with the sofa, the crescent seen from its side so both horns show. ' },
  { id: 'sofa_back', refs: [SOFA_REF], dep: ['sofa_hero'], p: SOFA + 'Camera: back three-quarter view, seen from behind the outer smooth shell. ' },
  { id: 'sofa_top', refs: [SOFA_REF], dep: ['sofa_hero'], p: SOFA + 'Camera: high top-down three-quarter view looking down into the mattress. ' },
  { id: 'cloud_hi34', refs: [DOME_REF], dep: [], p: CLOUD + 'Camera: high three-quarter view looking down at the ring. ' },
  { id: 'cloud_top', refs: [DOME_REF], dep: ['cloud_hi34'], p: CLOUD + 'Camera: straight top-down view, the ring seen from directly above, the open centre visible as a round hole. ' },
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
  await sharp({ create: { width: T * 3, height: T * 2, channels: 3, background: '#fff' } }).composite(tiles).webp({ quality: 80 }).toFile(`${OUT}/sheet.webp`);
}
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +spent.toFixed(2), costs }, null, 1));
log(`run done: ¥${spent.toFixed(1)}`);
