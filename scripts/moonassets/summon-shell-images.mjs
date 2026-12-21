// Moon summon pad: 4 concept pictures of the open-shell pad (owner's favourite, pad design 5).
//   node scripts/moonassets/summon-shell-images.mjs <out dir>   env: RUNWARE_API_KEY (secret, never printed), M3D_TOOLS (sharp), MAX_YEN (default 45), DRY_RUN=1 (no API call, prints the plan)
// Hard rules: never repeats a picture that already exists in <out dir> (no repeated paid calls); stops before the cap; the key is never printed.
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
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${DRY ? '[DRY] ' : ''}${s}\n`); console.log(s); };
const REF = `${OUT}/ref-pad5.webp`;
const b64 = (f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`;

const BASE = 'A hand-painted game prop for a cosy pastel Moon world: a "summon pad", a big OPEN SHELL lying flat on the ground that a small friend figure will later stand up inside while a hologram rises from it. The reference picture is a rough low-poly test render of the idea (an open pink-cream shell with a lid opened behind and a flat bowl in front); keep that idea but make it MUCH more beautiful, a proper finished design. Hard requirements: the shell is OPEN at about 55 degrees; the lower valve is a wide shallow BOWL with a FLAT, EMPTY floor (room for one standing person), a thick rounded lip and a nacre pink-cream gradient inside; the upper valve is a clearly curved RIBBED lid with rib grooves and a scalloped rim, standing open behind the bowl and tilted back so it frames the bowl without hiding it; a soft rounded hinge at the back; a few tiny flat pearls or bubbles resting in the bowl rim. Palette: soft pastel pink, cream and lavender with a slightly darker warm rose-brown rim line and outline so it stays readable on a pale lavender-cream floor. Style: hand-painted gouache with visible dry-brush strokes and soft flat shading, rounded plush storybook shapes, matching a cute mochi-like winged-moon mascot world. ';
const RULES = 'Camera: three-quarter top-down game-asset view (about 40 degrees above), the whole shell fully inside the frame, centred. Plain flat white background. ONE single object only. No ground, no cast shadow, no person, no character, no text, no glow, no bloom, no sparkles, no light rays, no blur, no emoji. ';
const PICS = [
  { id: 's1_classic_scallop', p: 'Variant: a CLASSIC SCALLOP shell, fan-shaped with about 11 radiating ribs on the lid and a scalloped rim, small ear-like wings at the hinge, bowl lined with smooth pink-cream nacre. ' },
  { id: 's2_conch_spiral', p: 'Variant: a CONCH / SPIRAL shell hybrid: a wide open spiral shell whose big smooth flared opening forms the flat-floored bowl, with the coiled spiral whorl rising behind it like a soft tower, ridged and gently knobbed, pink and cream spiral bands. ' },
  { id: 's3_cloud_clam_pearl', p: 'Variant: a LARGER soft CLOUD-EDGED CLAM: the shell rims are puffy like cloud scallops (rounded cloud bumps, not sharp points), plush and pillowy, and a glossy flat-painted CRESCENT-MOON-shaped pearl rests on the back lip of the bowl. ' },
  { id: 's4_quilted_lined', p: 'Variant: a scallop-style shell whose bowl interior is lined with a soft QUILTED CUSHION (stitched dashes, tufted buttons, like the quilted moon floor), cushion in pale pink and cream, outer shell cream with a rose rim, ribbed lid behind. ' },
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
  for (const pic of PICS) log(`plan ${pic.id}: ${(BASE + pic.p + RULES).length} chars, exists=${existsSync(`${OUT}/${pic.id}.webp`)}`);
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
