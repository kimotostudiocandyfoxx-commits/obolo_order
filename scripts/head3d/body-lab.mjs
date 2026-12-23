// STAGE 3B body lab (design/spec/moon-core/HEAD3D-3B.md §5): the shared body of the generated 2D figures (same robe, same standing pose, arms down), WITHOUT the head,
// as a 3-view turnaround for Tripo. SYNTHETIC figure only. Dispatch-only (head3d-e2e.yml script=body). Key = GitHub secret, never printed.
//   node scripts/head3d/body-lab.mjs <dir>   env: STAGE=front|views|tripo, SRC=<figure webp>, TAG=<out name>, VARIANTS=A,B, RUNWARE_API_KEY, M3D_TOOLS, DRY, MAX_YEN
// front : head-less FRONT view(s) from the figure (1 GPT call + cut each, ~¥4.3)       -> out/body/<TAG>/front.<V>.webp
// views : left + back from out/body/<TAG>/front.webp (2 calls, ~¥4.9 each) + the four clean views -> views/
// tripo : Tripo 3.1 4-view from views/ (~¥46.5)                                          -> body-raw.glb
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!KEY && !DRY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const DIR = process.argv[2], STAGE = process.env.STAGE || 'front', TAG = process.env.TAG || 'b1';
const SRC = process.env.SRC || 'apps/web/public/lab/face-figure/e02.D.webp';
const OUT = `${DIR}/out/body/${TAG}`;
mkdirSync(OUT, { recursive: true });
const MAX = Number(process.env.MAX_YEN || 80), YEN = 155;
let spent = 0;
const log = (s) => { appendFileSync(`${DIR}/out/log.md`, `- ${new Date().toISOString().slice(0, 16)} body-lab ${STAGE}/${TAG} ${s}\n`); console.log(s); };
const rec = (r) => appendFileSync(`${DIR}/out/steps.jsonl`, JSON.stringify({ at: new Date().toISOString(), body: TAG, stage: STAGE, ...r }) + '\n');
const api = async (body, ms = 240_000) => {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length && !(j.data ?? []).some((d) => d.imageURL || d.outputs)) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 300)}`);
  return j;
};
const fetchBuf = async (u) => Buffer.from(await (await fetch(u, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
const uri = (b, m = 'image/jpeg') => `data:${m};base64,${b.toString('base64')}`;
const waitFor = async (id, key = 'imageURL', tries = 60, every = 4000) => {
  for (let k = 0; k < tries; k++) {
    await new Promise((r) => setTimeout(r, every));
    const d = ((await api([{ taskType: 'getResponse', taskUUID: id }], 60_000)).data ?? []).find((r) => r.taskUUID === id);
    if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 200));
    if (key === 'imageURL' ? d?.imageURL : d?.outputs?.files?.length) return d;
  }
  throw new Error('timeout');
};
const flat = async (buf, w = 1024, h = 1024) => {
  const fit = await sharp(buf).flatten({ background: '#ffffff' }).resize(Math.round(w * 0.9), Math.round(h * 0.9), { fit: 'inside' }).png().toBuffer();
  return sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } }).composite([{ input: fit, gravity: 'centre' }]).jpeg({ quality: 93 }).toBuffer();
};
async function picture(prompt, refs) {
  const id = randomUUID();
  const j = await api([{ taskType: 'imageInference', taskUUID: id, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt.slice(0, 3000), width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: refs.map((r) => uri(r)) }, settings: { quality: 'medium' } }]);
  const d = (j.data ?? []).find((r) => r.taskUUID === id && r.imageURL) ?? (await waitFor(id));
  let usd = d.cost ?? 0;
  const jpg = await sharp(await fetchBuf(d.imageURL)).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer();
  const t = randomUUID();
  const cj = await api([{ taskType: 'removeBackground', taskUUID: t, model: 'runware:109@1', inputImage: uri(jpg), outputType: 'URL', outputFormat: 'PNG', includeCost: true }], 120_000);
  const cd = (cj.data ?? []).find((r) => r.imageURL) ?? (await waitFor(t));
  usd += cd.cost ?? 0;
  return { buf: await fetchBuf(cd.imageURL), usd };
}
const ORTHO = 'Orthographic turnaround reference for a 3D modeller: exactly one figure, centred with a margin, camera level at the middle of the body, no perspective, even flat light, no shadow, NO text, on a plain flat pure white background.';
const KEEP = 'EXACTLY the same hooded deep-red robe with the cream patterned trim and the small blue round clasp with two blue tassels at the collar, the same dark trousers and small brown boots, the same soft painted storybook style, the SAME standing pose (arms hanging relaxed at the sides, small mitten-like hands, feet together), the same body proportions and the same size';
const FRONT = {
  A: `The reference picture is a finished chibi character. Draw ONLY its BODY: remove the head completely (NO head, NO hair, NO ears, NO sunglasses, NO face) and show instead a short bare skin-coloured NECK STUMP rising from the collar, cut flat at the top; the hood of the robe hangs open and empty around the neck stump like a collar. ${KEEP}. Seen exactly from the FRONT. ${ORTHO}`,
  B: `The reference picture is a finished chibi character. Draw the SAME character's body but with a plain smooth bald head-sized neutral SKIN-COLOURED BALL as a placeholder head (no face, no ears, no hair, no glasses, no features at all), the robe hood resting open behind it. ${KEEP}. Seen exactly from the FRONT. ${ORTHO}`,
};
const side = (s) => `The FIRST reference picture is the finished FRONT view of this headless body (or a body with a plain placeholder head); the SECOND is the original character. Draw the SAME body (identical robe, hood, trim, clasp and tassels, trousers, boots, same standing pose with arms hanging at the sides, same size), ${s === 'left' ? 'rotated exactly 90 degrees: the LEFT side in full SIDE PROFILE (the front of the body points to the LEFT edge of the picture)' : 'seen exactly from directly BEHIND (back of the robe and the hood)'}. Keep the head part exactly as in the first reference (no head: only the neck stump, or the plain ball). ${ORTHO}`;
const spend = (u) => { spent += u; if (spent * YEN > MAX) throw new Error('cap'); };

if (DRY) { log(`dry: stage ${STAGE}, estimate ¥${STAGE === 'front' ? (process.env.VARIANTS || 'A,B').split(',').length * 4.4 : STAGE === 'views' ? 10 : 46.5}`); process.exit(0); }
const fig = readFileSync(SRC);
if (STAGE === 'front') {
  for (const v of (process.env.VARIANTS || 'A,B').split(',')) {
    const t0 = Date.now(), r = await picture(FRONT[v], [await flat(fig)]);
    spend(r.usd);
    writeFileSync(`${OUT}/front.${v}.webp`, await sharp(r.buf).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
    rec({ step: 'front', v, usd: +r.usd.toFixed(5), s: Math.round((Date.now() - t0) / 1000) });
    log(`front ${v}: ¥${(r.usd * YEN).toFixed(2)}`);
  }
} else if (STAGE === 'views') {
  const fp = existsSync(`${OUT}/front.webp`) ? `${OUT}/front.webp` : `${OUT}/front.A.webp`; // the chosen front (variant A: head-less, neck stump)
  const front = readFileSync(fp);
  const got = await Promise.all(['left', 'back'].map(async (s) => { const r = await picture(side(s), [await flat(front), await flat(fig)]); spend(r.usd); writeFileSync(`${OUT}/${s}.webp`, await sharp(r.buf).webp({ quality: 90, alphaQuality: 95 }).toBuffer()); rec({ step: s, usd: +r.usd.toFixed(5) }); return r; }));
  const vd = `${OUT}/views`; mkdirSync(vd, { recursive: true });
  const size = 1024, base = Math.round(size * 0.95);
  let shrink = 1;
  const srcs = { front: fp, left: `${OUT}/left.webp`, back: `${OUT}/back.webp` };
  for (const s of Object.values(srcs)) { const m = await sharp(readFileSync(s)).ensureAlpha().trim({ threshold: 10 }).toBuffer({ resolveWithObject: true }); shrink = Math.min(shrink, (size * 0.94) / ((m.info.width * size * 0.9) / m.info.height)); }
  const one = async (s, flop) => {
    let img = sharp(readFileSync(s)).ensureAlpha(); if (flop) img = img.flop();
    const tr = await img.trim({ threshold: 10 }).png().toBuffer({ resolveWithObject: true });
    const k = ((size * 0.9) / tr.info.height) * shrink, w = Math.max(1, Math.round(tr.info.width * k)), h = Math.max(1, Math.round(tr.info.height * k));
    return sharp({ create: { width: size, height: size, channels: 3, background: '#ffffff' } }).composite([{ input: await sharp(tr.data).resize(w, h).png().toBuffer(), left: Math.round((size - w) / 2), top: base - h }]).jpeg({ quality: 94 }).toBuffer();
  };
  writeFileSync(`${vd}/front.jpg`, await one(srcs.front)); writeFileSync(`${vd}/left.jpg`, await one(srcs.left)); writeFileSync(`${vd}/back.jpg`, await one(srcs.back)); writeFileSync(`${vd}/right.jpg`, await one(srcs.left, true));
  log(`views: ¥${(got.reduce((a, r) => a + r.usd, 0) * YEN).toFixed(2)}`);
} else if (STAGE === 'tripo') {
  const vd = `${OUT}/views`, id = randomUUID(), t0 = Date.now();
  const first = await api([{ taskType: '3dInference', taskUUID: id, model: 'tripo:v3.1@0', inputs: { images: ['front', 'left', 'back', 'right'].map((v) => uri(readFileSync(`${vd}/${v}.jpg`))) }, settings: { pbr: false, textureAlignment: 'original_image', faceLimit: Number(process.env.FACE_LIMIT || 30000) }, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }], 120_000);
  const d = (first.data ?? []).find((x) => x.taskUUID === id && x.outputs?.files?.length) ?? (await waitFor(id, 'outputs', 160, 5000));
  spend(d.cost ?? 0);
  writeFileSync(`${OUT}/body-raw.glb`, await fetchBuf((d.outputs.files.find((x) => !x.role) ?? d.outputs.files[0]).url));
  rec({ step: 'tripo', usd: d.cost ?? 0, s: Math.round((Date.now() - t0) / 1000) });
  log(`tripo: ¥${((d.cost ?? 0) * YEN).toFixed(2)}`);
}
log(`total ¥${(spent * YEN).toFixed(2)}`);
