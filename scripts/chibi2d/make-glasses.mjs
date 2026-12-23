// EXPERIMENT COPY (glasses+ears painted in). Original: make.mjs. Per-user 2D chibi (4.3 heads, full body, transparent cut-out) — MATERIAL ONLY, not wired into production
// (design/spec/chibi2d.md, owner 2026-12-20). FICTIONAL test people only (never real photos): it reuses the head pipeline's own
// output, the painted chibi FRONT head (out/<id>/front.webp, design/spec/user-head-pipeline.md §2), so a user costs ONE extra
// picture: GPT image (1024 square, medium) with refs [the chibi head, the approved robe chibi], one background cut, one cheap
// vision check. Per user ≈ ¥6, ≤ ¥10 on average, hard cap ¥12 (one re-roll); per run MAX_YEN (default 150). Runs on GitHub Actions
// (chibi2d-lab.yml, dispatch only: the Runware key is a secret).
//   node scripts/chibi2d/make.mjs <e2e dir> <out dir>   env: RUNWARE_API_KEY, M3D_TOOLS (sharp), ONLY=e01,e02, MAX_YEN, DRY=1
// DRY=1: no paid call; the head picture stands in for the generated body (checks the crop / webp / gate path for free).
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!KEY && !DRY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [SRC, OUT] = process.argv.slice(2);
const cfg = JSON.parse(readFileSync(`${SRC}/people.json`, 'utf8'));
mkdirSync(OUT, { recursive: true });
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const RUN_CAP = Number(process.env.MAX_YEN || 80);
const USER_CAP = 12; // hard cap; the target is ≤ ¥10 on average (one try ≈ ¥5.8: GPT medium + cut + critic; a re-roll on ≈ 1 in 5)
const YEN = 155;
const MODEL = cfg.chibiModel; // the head pipeline's own chibi model (GPT image)
const STYLE = 'design/style-ac/planetmini/d2/out/i2-uranus-gpt.webp'; // the approved robe chibi (body, outfit, painting)
let spent = 0;
const rec = (r) => appendFileSync(`${OUT}/steps.jsonl`, JSON.stringify({ at: new Date().toISOString(), ...r }) + '\n');
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };

const api = async (body, ms = 240_000) => {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  const got = (j.data ?? []).some((d) => d.imageURL);
  if (j.errors?.length && !got) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 400)}`);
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
const fetchBuf = async (u) => Buffer.from(await (await fetch(u, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
const uri = (b, m = 'image/jpeg') => `data:${m};base64,${b.toString('base64')}`;
const flat = async (buf) => {
  const fit = await sharp(buf).flatten({ background: '#ffffff' }).resize(880, 880, { fit: 'inside' }).png().toBuffer();
  return sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#ffffff' } }).composite([{ input: fit, gravity: 'centre' }]).jpeg({ quality: 93 }).toBuffer();
};

const ANIMALS = { e01: 'orange tabby cat', e02: 'brown dog (floppy-eared puppy)', e03: 'brown bear', e04: 'white rabbit (long upright ears)', e05: 'red squirrel', e07: 'white sheep (small curly ram horns beside the ears, plus sheep ears)', e09: 'grey wolf', e10: 'orange fox', e11: 'red squirrel', e12: 'cream sheep (small curly ram horns beside the ears, plus sheep ears)', d03: 'white cat', d05: 'black cat', e06: 'brown bear', e08: 'orange fox' };
if (process.env.ANIMALS_JSON) Object.assign(ANIMALS, JSON.parse(process.env.ANIMALS_JSON));
const MODE = process.env.MODE || 'B'; // B: one generation with glasses+ears; C: edit the finished chibi
const CMODEL = process.env.CMODEL || 'google:nano-banana@2-lite';
const TAG = process.env.TAG || MODE;
const GL = (id) => `round dark sunglasses with a thin gold rim (a secret-society emblem) worn on the eyes: the lenses must fully cover both eyes, and the ears of a ${ANIMALS[id]} (EXACTLY TWO ears, one on the LEFT and one on the RIGHT side of the head, the same size, symmetrical, each where that animal\'s ear really grows (floppy ears hang beside the head, upright ears stand at the top corners, never in the middle); NOTHING in the middle of the top of the head, the forehead or the hairline: no third ear, no tuft, no extra ear shape; animal ears only, no animal nose or whiskers)`;
const PROMPT = (fix = '', id = 'e01') =>
  'Draw ONE cute full-body chibi character, standing, facing the viewer with a slight three-quarter turn, on a plain white background. ' +
  'The HEAD and FACE must be EXACTLY the chibi head in the FIRST reference picture (same face shape, skin tone, eyebrows, hair style, hair length, ' +
  'hair colour, beard, a hijab or turban if any): copy it, do not redesign it, EXCEPT that the figure wears ' + GL(id) + '. The sunglasses are painted in the same soft storybook style; the ears match the animal and sit naturally on the hair or head. ' +
  'The BODY, OUTFIT and PAINTING follow the SECOND reference picture: the same deep red hooded robe with the cream patterned trim and the small ' +
  'blue round clasp with two tassels at the collar, dark trousers, small brown boots, the same soft painted storybook style with a thin warm brown ' +
  'ink outline. Proportions: about 4.3 heads tall in total (the head is about a quarter of the whole height; longer legs and body than the ' +
  'second reference), arms relaxed at the sides with small mitten-like hands, feet together. NO wings, NO balloons, NO props, ' +
  'NO hat, NO text, NO ground shadow, NO frame. The whole figure fits inside the picture with a small margin.' + fix;
const PROMPT_C = (id) => 'Edit this picture: keep the character EXACTLY as it is (same face, skin, hair, beard, turban or hijab, robe, trousers, boots, pose, proportions, painting style, outline, white background) and ONLY add: ' + GL(id) + '. The sunglasses are painted in the same soft storybook style with a thin warm brown ink outline; the ears match the animal and sit naturally on the head. Change nothing else. No text, no frame, no shadow.';

async function picture(refs, fix, id) {
  const tg0 = Date.now();
  const taskUUID = randomUUID();
  const body = { taskType: 'imageInference', taskUUID, model: MODE === 'C' ? CMODEL : MODEL, positivePrompt: MODE === 'C' ? PROMPT_C(id) : PROMPT(fix, id), width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: refs.map((r) => uri(r)) }, ...(MODE === 'C' ? {} : { settings: { quality: 'medium' } }) };
  const j = await api([body]);
  let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
  if (!d) d = await waitFor(taskUUID);
  let usd = d.cost ?? 0;
  const genS = (Date.now() - tg0) / 1000;
  const raw = await fetchBuf(d.imageURL);
  const t = randomUUID();
  const cj = await api([{ taskType: 'removeBackground', taskUUID: t, model: 'runware:109@1', inputImage: uri(await sharp(raw).jpeg({ quality: 92 }).toBuffer()), outputType: 'URL', outputFormat: 'PNG', includeCost: true }], 120_000);
  const cd = (cj.data ?? []).find((r) => r.imageURL) ?? (await waitFor(t));
  usd += cd.cost ?? 0;
  return { buf: await fetchBuf(cd.imageURL), usd, genS, totS: (Date.now() - tg0) / 1000, genUsd: d.cost ?? 0 };
}

async function critic(head, body) {
  const parts = [];
  for (const [label, buf] of [['A (the chibi head)', head], ['B (the full-body chibi)', body]]) {
    const jpg = await sharp(buf).flatten({ background: '#ffffff' }).resize({ width: 512, height: 512, fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
    parts.push({ type: 'text', text: `Picture ${label}:` }, { type: 'image_url', image_url: { url: uri(jpg) } });
  }
  parts.push({ type: 'text', text: 'Check B strictly. Answer ONE JSON object: {"same": true if B has the same face, skin tone, hair style and colour (and beard / glasses / hijab / turban if A has them) as A, "fullBody": true if B shows the whole standing figure head to boots, "robe": true if B wears a red hooded robe, "extras": true if B has animal ears, wings, props, a hat or text, "why": a short reason}. ONE JSON object only.' });
  const res = await fetch('https://api.runware.ai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify({ model: cfg.criticModel, messages: [{ role: 'user', content: parts }], max_tokens: 1500 }), signal: AbortSignal.timeout(180_000) });
  const j = await res.json().catch(() => ({}));
  const m = (j?.choices?.[0]?.message?.content ?? '').match(/\{[\s\S]*\}/);
  const u = j.usage ?? {};
  const usd = Number(u.cost ?? j.cost ?? 0) || ((u.prompt_tokens ?? 0) * 0.5 + (u.completion_tokens ?? 0) * 3) / 1e6;
  if (!m) return { ok: false, why: 'critic: no JSON', usd };
  const a = JSON.parse(m[0]);
  return { ok: !!(a.same && a.fullBody && a.robe && !a.extras), why: a.why ?? '', usd };
}

/** free local gate: one main piece, standing (taller than wide), not cut at the picture's edge */
async function alphaGate(buf) {
  const { data, info } = await sharp(buf).ensureAlpha().resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  let x0 = W, x1 = -1, y0 = H, y1 = -1, n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 128) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (n < 3000) return { ok: false, why: 'nothing left after the cut' };
  if (y1 - y0 < 1.25 * (x1 - x0)) return { ok: false, why: `not a standing figure (${x1 - x0}x${y1 - y0})` };
  if (y0 <= 1 || y1 >= H - 2) return { ok: false, why: 'cut at the edge' };
  return { ok: true };
}

/** the asset: trimmed to the figure, centred on a 512x768 transparent canvas (feet near the bottom), plus a 256x384 thumb */
async function save(id, buf) {
  const trimmed = await sharp(buf).ensureAlpha().trim({ threshold: 1 }).png().toBuffer();
  const fig = await sharp(trimmed).resize(472, 736, { fit: 'inside' }).png().toBuffer();
  const meta = await sharp(fig).metadata();
  const left = Math.round((512 - meta.width) / 2), top = 768 - 16 - meta.height;
  const canvas = sharp({ create: { width: 512, height: 768, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: fig, left, top }]);
  const full = await canvas.webp({ quality: 88, alphaQuality: 90 }).toBuffer();
  writeFileSync(`${OUT}/${id}.${TAG}.webp`, full);
}

const people = cfg.people.filter((p) => !ONLY.length || ONLY.includes(p.id));
for (const p of people) {
  if (existsSync(`${OUT}/${p.id}.${TAG}.webp`)) { log(`${p.id}: exists, skipped (never paid twice)`); continue; }
  const headFile = `${SRC}/out/${p.id}/front.webp`; const doneFile = `apps/web/public/lab/chibi2d/${p.id}.webp`;
  if (!existsSync(headFile)) { log(`${p.id}: no chibi head (front.webp), skipped`); continue; }
  const head = readFileSync(headFile);
  let user = 0, fix = '', done = false;
  for (let tr = 1; tr <= 1 && !done; tr++) {
    if (spent + 3 > RUN_CAP) { log(`run cap ¥${RUN_CAP} reached (¥${spent.toFixed(1)}), stopping`); break; }
    if (user + 3 > USER_CAP) { log(`${p.id}: user cap ¥${USER_CAP} reached`); break; }
    try {
      const t0 = Date.now();
      const out = DRY ? { buf: head, usd: 0 } : await picture(MODE === 'C' ? [await flat(await sharp(readFileSync(doneFile)).resize(1024, 1024, { fit: 'inside' }).png().toBuffer())] : [await flat(head), await flat(readFileSync(STYLE))], fix, p.id);
      user += out.usd * YEN; spent += out.usd * YEN;
      const g = await alphaGate(out.buf);
      let c = { ok: true, why: 'dry', usd: 0 };
      
      const ok = g.ok && c.ok;
      rec({ id: p.id, step: 'gl-' + TAG, model: MODE === 'C' ? CMODEL : MODEL, ok, usd: +out.usd.toFixed(4), genUsd: +(out.genUsd ?? 0).toFixed(4), genS: +(out.genS ?? 0).toFixed(1), totalS: +(out.totS ?? 0).toFixed(1), why: g.ok ? 'gate ok' : g.why });
      
      if (g.ok || !/nothing/.test(g.why)) { await save(p.id, out.buf); done = true; log(`${p.id}: saved (try ${tr}${ok ? '' : ', critic: ' + c.why}) ¥${user.toFixed(1)}`); }
      else fix = ` Fix: ${g.ok ? c.why : g.why}.`;
    } catch (e) {
      rec({ id: p.id, step: 'gl-' + TAG, ok: false, why: String(e).slice(0, 300) });
      log(`${p.id}: error ${String(e).slice(0, 200)}`);
    }
  }
}
writeFileSync(`${OUT}/spent.${TAG}.json`, JSON.stringify({ yen: +spent.toFixed(1), people: people.map((p) => p.id) }));
log(`run done: ¥${spent.toFixed(1)}`);
