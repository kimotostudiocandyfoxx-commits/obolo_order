// Moon summon pad (cloud clam with crescent pearl, concept s3): a 3-view TURNAROUND (front, left side, back), one image per view, for a multiview 3D step.
//   node scripts/moonassets/summon-shell-turnaround.mjs <out dir>   env: RUNWARE_API_KEY (secret, never printed), M3D_TOOLS (sharp), MAX_YEN (default 30), DRY_RUN=1 (no call), ONLY=side (one view, for the single allowed retry)
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY_RUN === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!DRY && !KEY) throw new Error('RUNWARE_API_KEY is not set');
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const CAP = Number(process.env.MAX_YEN || 33);
const YEN = 155;
let spent = 0, est = 10;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${DRY ? '[DRY] ' : ''}${s}\n`); console.log(s); };
const REF = 'design/concepts/moon/summon-pad-shell/s3_cloud_clam_pearl.webp';
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;

const BASE = 'Prop turnaround sheet picture for 3D modelling. The reference picture is the exact design: a big OPEN CLOUD-EDGED CLAM SHELL "summon pad" lying on the ground, hand-painted pastel pink / cream / lavender nacre with a darker warm rose-brown rim line, puffy cloud-bump rims on both valves, a ribbed plush lid hinged at the BACK and opened to about 60 degrees, a wide shallow flat-floored EMPTY bowl in front, a small glossy crescent-moon-shaped pearl on the back lip of the bowl and a few tiny pearls. Draw EXACTLY this same object: same shape, same proportions, same colours, same painted gouache texture, same outline, same lid open angle (about 60 degrees) in every view, the same size and the same baseline in every view, fully inside the frame and centred. ';
const RULES = 'The camera is raised about 28 degrees above the horizon in ALL views (so the open bowl is visible from a slight top-down angle), looking at the object centre, orthographic-looking, no strong perspective. Plain flat white background, ONE single object only, no shadow, no ground, no person, no character, no text, no labels, no glow, no sparkles, no blur. ';
const PICS = [
  { id: 'front', p: 'View: exactly FRONT (the open bowl is nearest to the camera, the ribbed inside of the open lid stands behind it, the crescent pearl on the back lip, symmetrical). ' },
  { id: 'side', p: 'View: exactly the LEFT SIDE (90 degrees to the left of the front): the hinge at the back is on the RIGHT of the picture, the open lid seen edge-on tilted back at about 60 degrees, the profile of the thick rounded lip and the cloud bumps, the bowl floor visible as a thin slice from the raised camera. ' },
  { id: 'back', p: 'View: exactly the BACK (the camera stands behind the shell, 180 degrees from the front, looking at the hinge side). The open lid now faces AWAY from the camera: we see the OUTSIDE (convex back) of the lid, smooth with soft rib bumps and puffy cloud-bump edges, tilted at the same open angle; we do NOT see the pink inside of the lid. In front of it (lower in the picture) the back edge of the bowl with the hinge and the crescent pearl may peek; the bowl floor is mostly hidden behind the bowl wall. Same colours, size and baseline as the front. ' },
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
  log(`DRY RUN: openai:gpt-image@2.5-sunburst quality high, ref ${REF} (${existsSync(REF)}), cap ¥${CAP}, est ¥${est}/pic, views ${todo.map((p) => p.id).join(',')}`);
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
    const j = await api([{ taskType: 'imageInference', taskUUID, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: BASE + pic.p + RULES, width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: [b64(REF)] }, settings: { quality: 'high' } }]);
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
