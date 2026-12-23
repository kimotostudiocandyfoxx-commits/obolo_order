// STAGE 3B approach A: the stage-2B figure generation with a STRICTLY FRONTAL pose (no three-quarter turn, no lean, no head tilt), SYNTHETIC photos only.
// Same call as apps/core/src/figure/runware.ts (photo + approved robe reference -> one GPT 2.5 picture -> cut -> 512x768), only the pose words differ (VARIANT=frontal|strict).
// Dispatch-only via head3d-e2e.yml (script=frontal). node scripts/head3d/frontal-lab.mjs <dir>   env: ONLY=e02,e05, VARIANT, DRY, MAX_YEN, M3D_TOOLS, RUNWARE_API_KEY
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
const DRY = process.env.DRY === '1', KEY = process.env.RUNWARE_API_KEY;
if (!KEY && !DRY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const DIR = process.argv[2], VARIANT = process.env.VARIANT || 'frontal', OUT = `${DIR}/out/frontal/${VARIANT}`;
mkdirSync(OUT, { recursive: true });
const ONLY = (process.env.ONLY || 'e02,e05,e10,e03,e07').split(','), MAX = Number(process.env.MAX_YEN || 45), YEN = 155;
const EARS = { e02: 'dog', e05: 'squirrel', e10: 'fox', e03: 'bear', e07: 'sheep', e04: 'rabbit', e01: 'cat', e06: 'bear', e08: 'wolf', e09: 'panda', e11: 'tiger', e12: 'fox', e13: 'rabbit', d01: 'dog', d02: 'cat', d03: 'squirrel', d04: 'bear', d05: 'sheep', d06: 'wolf' };
const EARW = { dog: 'a brown dog (floppy puppy ears)', bear: 'a brown bear (small round ears)', sheep: 'a white sheep (small curly ram horns beside the ears, plus sheep ears)', fox: 'an orange fox (pointed ears)', squirrel: 'a red squirrel (small ears with tufts)', cat: 'a cat (pointed upright ears)', rabbit: 'a white rabbit (long upright ears)', wolf: 'a grey wolf (pointed ears)', panda: 'a panda (round cream ears)', tiger: 'an orange tiger (small round ears)' };
const log = (s) => { appendFileSync(`${DIR}/out/log.md`, `- ${new Date().toISOString().slice(0, 16)} frontal-lab ${VARIANT} ${s}\n`); console.log(s); };
const accessory = (e) => `round dark sunglasses with a thin gold rim (a secret-society emblem) worn on the eyes: the lenses must fully cover both eyes, and the ears of ${EARW[e]} (EXACTLY TWO ears, one on the LEFT and one on the RIGHT side of the head, the same size, symmetrical, each where that animal\'s ear really grows (floppy ears hang beside the head, upright ears stand at the top corners, never in the middle); NOTHING in the middle of the top of the head, the forehead or the hairline: no third ear, no tuft, no extra ear shape; animal ears only, no animal nose or whiskers)`;
const POSE = {
  frontal: 'Draw ONE cute full-body chibi character, standing perfectly UPRIGHT and STRICTLY FRONTAL: facing the camera head-on, the head, shoulders, hips and feet all square to the viewer (NO three-quarter turn, NO head tilt, NO lean, NO contrapposto), left and right sides symmetrical, on a plain white background. ',
  strict: 'Draw ONE cute full-body chibi character as an orthographic FRONT VIEW for a 3D modeller: standing perfectly upright and symmetrical, looking straight into the camera, head level (no tilt, no turn), shoulders level, both arms hanging straight down at the sides, feet together side by side, the body centre line exactly vertical, on a plain white background. ',
};
const prompt = (e) => POSE[VARIANT === "ears" ? "frontal" : VARIANT] +
  'The FIRST reference picture is a photo of the person this character must be. Redraw that person\'s HEAD as a cute chibi head (round soft head, big friendly eyes, small simple nose, ONE fixed gentle expression: a small closed smile) painted in the same soft storybook style, keeping them clearly recognisable: the same face shape, age, skin tone (deep and dark skin stays exactly as deep and dark, fair skin stays fair), eyebrows, freckles, beard or moustache, and EXACTLY the same hair style, hair length, parting and hair colour; a hijab or turban stays exactly as in the photo (same colour and wrap); any hat, cap or beanie is NOT drawn (the hair under it is shown); real glasses in the photo are replaced by the sunglasses below. ' +
  'The figure wears ' + accessory(e) + '. The sunglasses are painted in the same soft storybook style; the ears sit naturally on the hair or head. ' +
  'The BODY, OUTFIT and PAINTING follow the SECOND reference picture: the same deep red hooded robe with the cream patterned trim and the small blue round clasp with two tassels at the collar, dark trousers, small brown boots, the same soft painted storybook style with a thin warm brown ink outline. Proportions: about 4.3 heads tall in total (the head is about a quarter of the whole height; longer legs and body than the second reference), arms relaxed at the sides with small mitten-like hands, feet together. NO wings, NO balloons, NO props, NO hat, NO text, NO ground shadow, NO frame, never a photograph or a 3D render. The whole figure fits inside the picture with a small margin.';
if (DRY) { log(`dry: ${ONLY.length} figures, estimate ¥${(ONLY.length * 5.2).toFixed(1)}`); process.exit(0); }
const api = async (b, ms = 240_000) => { const r = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(b), signal: AbortSignal.timeout(ms) }); const j = await r.json().catch(() => ({})); if (j.errors?.length && !(j.data ?? []).some((d) => d.imageURL)) throw new Error(`${r.status} ${JSON.stringify(j.errors).slice(0, 200)}`); return j; };
const get = async (u) => Buffer.from(await (await fetch(u, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
const uri = (b) => `data:image/jpeg;base64,${b.toString('base64')}`;
const wait = async (id) => { for (let k = 0; k < 60; k++) { await new Promise((r) => setTimeout(r, 3000)); const d = ((await api([{ taskType: 'getResponse', taskUUID: id }], 60_000)).data ?? []).find((x) => x.taskUUID === id); if (d?.status === 'error') throw new Error('task'); if (d?.imageURL) return d; } throw new Error('timeout'); };
const flat = async (buf) => { const fit = await sharp(buf).flatten({ background: '#fff' }).resize(880, 880, { fit: 'inside' }).png().toBuffer(); return sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#fff' } }).composite([{ input: fit, gravity: 'centre' }]).jpeg({ quality: 93 }).toBuffer(); };
const robe = await flat(readFileSync('design/style-ac/planetmini/d2/out/i2-uranus-gpt.webp'));
let spent = 0;
for (const id of ONLY) {
  if (existsSync(`${OUT}/${id}.webp`) || spent * YEN > MAX) continue;
  const t0 = Date.now(); let usd = 0;
  const task = randomUUID();
  const j = await api([{ taskType: 'imageInference', taskUUID: task, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(EARS[id]).slice(0, 3000), width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: [uri(await flat(readFileSync(`design/style-ac/planetmini/e2e/out/${id}/photo.webp`))), uri(robe)] }, settings: { quality: 'medium' } }]);
  const d = (j.data ?? []).find((r) => r.taskUUID === task && r.imageURL) ?? (await wait(task)); usd += d.cost ?? 0;
  const jpg = await sharp(await get(d.imageURL)).flatten({ background: '#fff' }).jpeg({ quality: 92 }).toBuffer();
  const t = randomUUID(); const cj = await api([{ taskType: 'removeBackground', taskUUID: t, model: 'runware:109@1', inputImage: uri(jpg), outputType: 'URL', outputFormat: 'PNG', includeCost: true }], 120_000);
  const cd = (cj.data ?? []).find((r) => r.imageURL) ?? (await wait(t)); usd += cd.cost ?? 0; spent += usd;
  const trimmed = await sharp(await get(cd.imageURL)).ensureAlpha().trim({ threshold: 1 }).png().toBuffer();
  const fig = await sharp(trimmed).resize(472, 736, { fit: 'inside' }).png().toBuffer(); const meta = await sharp(fig).metadata();
  writeFileSync(`${OUT}/${id}.webp`, await sharp({ create: { width: 512, height: 768, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: fig, left: Math.round((512 - meta.width) / 2), top: 768 - 16 - meta.height }]).webp({ quality: 88, alphaQuality: 90 }).toBuffer());
  log(`${id}: ¥${(usd * YEN).toFixed(2)}, ${Math.round((Date.now() - t0) / 1000)} s`);
}
log(`total ¥${(spent * YEN).toFixed(2)}`);
