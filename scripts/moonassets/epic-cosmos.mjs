// Epic cosmos (dome theme 6): EARTH-centric wide backdrops, 4 variants, GPT Image 2.5 via Runware.
//   node scripts/moonassets/epic-cosmos.mjs <out dir>   env: RUNWARE_API_KEY (secret, never printed), M3D_TOOLS (sharp), MAX_YEN (default 45), DRY_RUN=1 (no API call, prints the plan)
// Never repeats a paid call: a picture that already exists is skipped; an error is NOT retried; the first error stops the run (so a wrong size costs nothing more).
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
const SIZE = { w: Number(process.env.GEN_W || 1536), h: Number(process.env.GEN_H || 1024) };
let spent = 0, est = 11;
const prior = existsSync(`${OUT}/spent.json`) ? JSON.parse(readFileSync(`${OUT}/spent.json`, 'utf8')) : null;
if (prior) spent = prior.yen; // the cap counts what earlier runs already spent
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };
const REFS = ['design/concepts/moon/epic-cosmos/refs/ref-earth-aurora.webp', 'design/concepts/moon/epic-cosmos/refs/ref-ringed-planet.webp'];
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;

const BASE = 'The two reference pictures are the owner\'s own style references: (1) the curved horizon of the Earth seen from orbit with glowing aurora curtains over a deep Milky Way star field, (2) a giant glowing amber ringed planet with rose-orange nebula clouds and one tiny moon. Make a NEW picture in that same cinematic, photoreal, grand and emotional style: rich deep-space colours, natural luminous atmosphere light, fine real stars, very high detail on the hero subject. This is a wide landscape wallpaper (3:2). COMPOSITION RULE: user-interface rows will be laid over the centre and the lower 60% of the picture, so keep the centre and the whole lower 60% calm, dark and low-detail (deep indigo to near-black, sparse stars, no bright shapes there); put the grand subject in the UPPER part and at the sides. ';
const RULES = 'No text, no logos, no watermark, no people, no figures, no silhouettes of humans, no spacecraft, no satellites, no real brands. Natural colour grading, not cartoon.';
const PICS_EARTH = [
  { id: 'A_limb_aurora', p: 'SUBJECT: the EARTH as the hero. A huge glowing limb of the Earth sweeps in a great arc across the upper third of the frame, a thin bright atmosphere line, green-teal and violet aurora curtains rising from the limb into space, a golden sunrise flare breaking at the right edge of the limb, a band of the Milky Way crossing the sky above. Below the arc the frame fades into calm deep dark space. ' },
  { id: 'B_moon_earth_rise', p: 'SUBJECT: the MOON very near and large in the upper-left, a thick crescent lit by the sun, finely detailed craters, and the EARTH rising enormous behind it on the right with its blue oceans, white clouds and a thin glowing atmosphere. Only a very thin low ridge of the lunar surface in soft pink-cream along the very bottom edge (under 12% of the height), everything above it calm dark space with sparse stars. ' },
  { id: 'C_moon_horizon_dusk', p: 'SUBJECT: a view from the Moon surface at dusk-purple: a thin low lunar horizon along the bottom edge (under 10% of the height, soft cream-lilac regolith), and the EARTH large in the upper right, a thin golden atmosphere line around its edge, city lights glowing on its night side, swirling clouds, rich stars all around in a deep violet-indigo sky. Centre and lower area calm and dark. ' },
  { id: 'D_earth_ringed_nebula', p: 'SUBJECT: a dreamy cosmic vista of grand scale: the EARTH medium-sized in the upper left, and a giant ringed amber-gold planet in the upper right with fine ring detail, a rose, indigo and gold nebula filling the upper sky between them, a tiny moon. Lower 60% calm dark deep-indigo space with sparse fine stars. ' },
];
// SET=planets: the released planets' backdrops (same style, same composition rules)
const PICS_PLANETS = [
  { id: 'J1_jupiter_storms', p: 'SUBJECT: JUPITER as the hero: a grand amber-and-cream banded gas giant in the upper right, huge swirling storms and the great red spot, faint thin rings, one of its small moons nearby, a rose-gold nebula and fine stars filling the upper sky. Lower 60% calm dark deep-indigo space. ' },
  { id: 'J2_jupiter_limb', p: 'SUBJECT: JUPITER seen very close: its enormous curved banded limb sweeps across the upper third like the Earth in the first reference, glowing amber and cream atmosphere bands with storm swirls, a tiny moon in front of it, a golden sunrise flare at the edge of the limb. Lower 60% calm dark space with sparse stars. ' },
  { id: 'M1_mercury_horizon', p: 'SUBJECT: MERCURY, a small grey-blue jelly-like cratered world: a thin low cool grey-blue horizon along the bottom edge (under 10% of the height), a bright sun flare low at the right edge in a cool blue-violet nebula sky, rich stars. Calm dark centre and lower area. ' },
  { id: 'M2_mercury_orbit', p: 'SUBJECT: MERCURY in the upper left, a smooth grey-blue cratered sphere with a soft jelly-like sheen and a thin bright rim lit by a huge distant sun flare at the upper right, a cool teal-violet nebula and fine stars around. Lower 60% calm dark deep-indigo space. ' },
];
const PICS = process.env.SET === 'planets' ? PICS_PLANETS : PICS_EARTH;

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
  log(`DRY RUN: model openai:gpt-image@2.5-sunburst quality high, size ${SIZE.w}x${SIZE.h}, refs ${REFS.map((r) => `${r} exists=${existsSync(r)}`).join(' ')}, cap ¥${CAP}, already spent ¥${spent}, est ¥${est}/pic, ${PICS.length} pics (max ${Math.floor((CAP - spent) / est)} fit the cap)`);
  for (const pic of PICS) log(`plan ${pic.id}: ${(BASE + pic.p + RULES).length} chars, exists=${existsSync(`${OUT}/${pic.id}.webp`)}`);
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
    const j = await api([{ taskType: 'imageInference', taskUUID, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: BASE + pic.p + RULES, width: SIZE.w, height: SIZE.h, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: REFS.map(b64) }, settings: { quality: 'high' } }]);
    let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
    if (!d) d = await waitFor(taskUUID);
    const yen = (d.cost ?? est / YEN) * YEN; spent += yen; est = Math.max(est, yen);
    const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
    const meta = await sharp(buf).metadata();
    let q = 86, out;
    do { out = await sharp(buf).resize(2048, 2048, { fit: 'inside', withoutEnlargement: true }).webp({ quality: q }).toBuffer(); q -= 6; } while (out.length > 600_000 && q > 30);
    writeFileSync(`${OUT}/${pic.id}.webp`, out);
    costs.push({ pic: pic.id, yen: +yen.toFixed(2), size: `${meta.width}x${meta.height}`, bytes: out.length });
    log(`${pic.id}: ok ¥${yen.toFixed(2)} ${meta.width}x${meta.height} ${out.length} bytes (total ¥${spent.toFixed(1)})`);
  } catch (e) { log(`${pic.id}: error ${String(e).split(KEY).join('***').slice(0, 500)} (no retry: paid); stopping the run`); stop = true; }
}
const done = PICS.map((p) => p.id).filter((id) => existsSync(`${OUT}/${id}.webp`));
if (done.length) {
  const TW = 768, TH = 512;
  const tiles = await Promise.all(done.map(async (id, i) => ({ input: await sharp(`${OUT}/${id}.webp`).resize(TW, TH, { fit: 'cover' }).toBuffer(), left: (i % 2) * TW, top: Math.floor(i / 2) * TH })));
  await sharp({ create: { width: TW * 2, height: TH * Math.ceil(done.length / 2), channels: 3, background: '#000' } }).composite(tiles).webp({ quality: 84 }).toFile(`${OUT}/sheet.webp`);
}
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +spent.toFixed(2), costs }, null, 1));
log(`run done: ¥${spent.toFixed(1)}`);
