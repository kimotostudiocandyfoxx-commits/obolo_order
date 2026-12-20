// Sticker experiment (owner 2026-12-20): expression + pose variants of each user's flat 2.7-head chibi, made with a cheap image-EDIT model
// on Runware, the original chibi (on a flat chroma-green background) as the reference. FICTIONAL test people only. Not wired into the app.
//   node scripts/stickers/make.mjs <chibi dir> <out dir>      env: STAGE=dry|probe|run, RUNWARE_API_KEY (GitHub secret only), M3D_TOOLS (sharp),
//   MODEL (AIR id), SIZE=512x768, MAX_YEN, FRIENDS=e01,e03,e07, SEEDVARIANTS=1, PROBE_MODELS=a,b, EST_YEN (per-image estimate used by the pre-run check)
// dry: NO paid call and no key use: the whole path (flatten -> fake "generation" = the reference -> key out -> webp -> logs) runs free, so the
//      save / upload path can be verified before any money is spent. probe: modelSearch (free) + one picture per probe model. run: the sets.
// A job whose output exists is skipped (never paid twice). The run stops when spent + next estimate > cap.
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const STAGE = process.env.STAGE || 'dry';
const KEY = process.env.RUNWARE_API_KEY;
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [SRC, OUT] = process.argv.slice(2);
const MODEL = process.env.MODEL || 'runware:400@6';
const [W, H] = (process.env.SIZE || '512x768').split('x').map(Number);
const CAP = Number(process.env.MAX_YEN || 20);
const EST = Number(process.env.EST_YEN || 0.8); // per picture, until the first real cost is seen
const YEN = 155; // the repo's rate (design/spec/mini-3d.md uses 160, chibi2d 155)
const FRIENDS = (process.env.FRIENDS || 'e01,e03,e07').split(',').filter(Boolean);
const SEEDVAR = process.env.SEEDVARIANTS !== '0';
const POOL = Number(process.env.POOL || 4);
const GREEN = { r: 0, g: 255, b: 0 };
if (STAGE !== 'dry' && !KEY) throw new Error('RUNWARE_API_KEY is not set (GitHub secret only)');
for (const d of ['raw', 'key', 'rej', 'ref', 'probe/raw', 'probe/key']) mkdirSync(`${OUT}/${d}`, { recursive: true });
let spent = 0, n = 0, costSum = 0, aborted = false;
const note = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 19)} ${s}\n`); console.log(s); };
const rec = (r) => appendFileSync(`${OUT}/steps.jsonl`, JSON.stringify({ at: new Date().toISOString(), ...r }) + '\n');

const FR = {
  e01: 'round thin gold glasses, straight black bob haircut with bangs',
  e03: 'dark navy blue turban, full black beard',
  e07: 'long dark brown box braids, brown skin',
};
const EXPR = {
  neutral: ['calm gentle face, eyes open looking at the viewer, a small closed-lip smile', 'arms relaxed at the sides like the reference', 'same calm face'],
  happy: ['very happy face, big cheerful closed-lip smile, bright eyes, rosy cheeks', 'both arms raised up cheerfully, a little hop', 'cheerful, mouth open in a happy smile'],
  laugh: ['laughing hard, eyes squeezed into happy crescents, wide closed-lip grin', 'one hand holding the belly, body bent slightly forward, head tilted back', 'mouth wide open laughing'],
  surprised: ['surprised face, eyes very wide, eyebrows raised high, tiny closed mouth', 'both hands pressed on the cheeks, body leaning back a little', 'mouth open in a round O'],
  sad: ['sad face, eyebrows slanted up in the middle, eyes downcast and watery, lips closed in a small frown', 'shoulders drooped, head lowered, arms hanging limp', 'mouth slightly open, sorrowful'],
  angry: ['angry face, eyebrows pulled down hard, glaring eyes, lips pressed in a frown', 'fists clenched at the sides, arms stiff and straight, leaning forward a little', 'mouth open shouting angrily'],
  shy: ['shy face, blushing red cheeks, eyes glancing away to the side, small bashful closed smile', 'one hand scratching the back of the head, the other hand holding the robe edge', 'mouth slightly open, bashful'],
  thinking: ['thinking face, eyes looking up to the side, one eyebrow raised, lips closed and slightly pursed', 'one hand on the chin, the other arm across the belly, head tilted a little', 'mouth slightly open as if saying hmm'],
};
const SAME = (id) =>
  `Edit the reference picture. Keep the SAME character exactly: same face, same skin tone, same ${FR[id]}, same deep red hooded robe with cream patterned trim and the small blue round clasp with two tassels, dark trousers, brown boots, the same soft painted storybook style with a thin warm brown ink outline, the same big-head chibi proportions (about 2.7 heads tall), the head EXACTLY the same size relative to the body and in the same place as in the reference (do not enlarge the head, do not shorten the body or legs), small hands in the same skin colour as the face (no mittens, no gloves), no extra blush unless asked, the full figure the same size and position, head to boots fully inside the picture. Background: flat pure bright green (#00ff00), no shadow, no ground, no text, no props. `;
const promptClosed = (id, e) => SAME(id) + `Change ONLY the expression and the body pose: ${EXPR[e][0]}. Pose: ${EXPR[e][1]}. Mouth closed.`;
const promptOpen = (id, e) => SAME(id) + `The reference already has the wanted pose and expression. Change ONLY the mouth: open it as if speaking in the middle of a word (${EXPR[e][2]}). Everything else - eyes, brows, head, hair, hands, pose, robe, background - stays pixel-identical.`;

const api = async (body, ms = 240_000) => {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length && !(j.data ?? []).some((d) => d.imageURL)) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 500)}`);
  return j;
};
const waitFor = async (taskUUID) => {
  for (let k = 0; k < 60; k++) {
    await new Promise((r) => setTimeout(r, 3000));
    const j = await api([{ taskType: 'getResponse', taskUUID }], 60_000);
    const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID);
    if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 300));
    if (d?.imageURL) return d;
  }
  throw new Error('timeout');
};
const fetchBuf = async (u) => Buffer.from(await (await fetch(u, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
const uri = (b) => `data:image/png;base64,${b.toString('base64')}`;
const seedOf = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) % 2147483647; };

/** the original chibi (alpha) -> flat green, same canvas as the output */
const flatRef = async (file) => {
  const fit = await sharp(file).resize(W, H, { fit: 'inside' }).png().toBuffer();
  return sharp({ create: { width: W, height: H, channels: 3, background: GREEN } }).composite([{ input: fit, gravity: 'centre' }]).png().toBuffer();
};
/** chroma key: green dominance -> alpha with a soft ramp, plus despill. Free, local. */
const keyOut = async (buf) => {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0, o = 0; i < data.length; i += 3, o += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const m = Math.max(r, b), d = g - m;
    let a = d <= 28 ? 1 : d >= 110 ? 0 : 1 - (d - 28) / 82;
    out[o] = r; out[o + 1] = a < 1 ? Math.min(g, m) : g > m + 12 ? m + 12 : g; out[o + 2] = b; out[o + 3] = Math.round(a * 255);
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
};
/** free gate: clean background (border is green), one figure of the right size, not cut at the edge */
const gate = async (raw, keyed) => {
  const { data, info } = await sharp(keyed).raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, x1 = -1, y0 = info.height, y1 = -1, cnt = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 4 + 3] > 128) { cnt++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const { data: rd } = await sharp(raw).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let bad = 0, tot = 0; // border ring 8 px: must be green
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (x < 8 || y < 8 || x >= info.width - 8 || y >= info.height - 8) { tot++; const k = (y * info.width + x) * 3; if (rd[k + 1] - Math.max(rd[k], rd[k + 2]) < 90) bad++; }
  const why = [];
  if (cnt < 0.12 * info.width * info.height) why.push('figure too small / missing');
  if (y1 - y0 < 1.2 * (x1 - x0)) why.push(`not standing (${x1 - x0}x${y1 - y0})`);
  if (y0 <= 1 || y1 >= info.height - 2 || x0 <= 1 || x1 >= info.width - 2) why.push('touches the edge');
  if (bad / tot > 0.03) why.push(`dirty background ${(100 * bad / tot).toFixed(1)}%`);
  return { ok: !why.length, why: why.join('; '), bbox: [x0, y0, x1, y1] };
};

const model = async (m, prompt, refBuf, seed) => {
  if (STAGE === 'dry') return { buf: refBuf, usd: 0, sec: 0, how: 'dry' };
  const t0 = Date.now();
  const base = { taskType: 'imageInference', taskUUID: randomUUID(), model: m, positivePrompt: prompt, width: W, height: H, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, seed };
  let j, how = 'referenceImages';
  try { j = await api([{ ...base, referenceImages: [uri(refBuf)] }]); } catch (e1) {
    base.taskUUID = randomUUID(); how = 'inputs.referenceImages';
    try { j = await api([{ ...base, inputs: { referenceImages: [uri(refBuf)] } }]); } catch (e2) { throw new Error(`A: ${String(e1.message).slice(0, 250)} | B: ${String(e2.message).slice(0, 250)}`); }
  }
  let d = (j.data ?? []).find((r) => r.taskUUID === base.taskUUID && r.imageURL) ?? (j.data ?? []).find((r) => r.imageURL);
  if (!d) d = await waitFor(base.taskUUID);
  return { buf: await fetchBuf(d.imageURL), usd: d.cost ?? 0, sec: (Date.now() - t0) / 1000, how };
};

/** one picture: up to 2 tries (a gate reject re-rolls with another seed and is paid) */
const make = async (id, m, prompt, refBuf, seedTag, dir = '') => {
  if (existsSync(`${OUT}/${dir}key/${id}.webp`)) return sharp(`${OUT}/${dir}raw/${id}.webp`).png().toBuffer();
  for (let tr = 1; tr <= 2; tr++) {
    const nextEst = n ? costSum / n * YEN : EST;
    if (aborted || spent * YEN + nextEst > CAP) { aborted = true; note(`${id}: not started, cap ¥${CAP} would be exceeded (spent ¥${(spent * YEN).toFixed(2)})`); return null; }
    try {
      const r = await model(m, prompt, refBuf, seedOf(`${id}:${seedTag}:${tr}`));
      spent += r.usd; if (r.usd) { n++; costSum += r.usd; }
      const png = await sharp(r.buf).resize(W, H, { fit: 'fill' }).png().toBuffer();
      const keyed = await keyOut(png);
      const g = await gate(png, keyed);
      rec({ id, model: m, try: tr, ok: g.ok, usd: r.usd, yen: +(r.usd * YEN).toFixed(3), sec: +r.sec.toFixed(1), how: r.how, why: g.why, bbox: g.bbox });
      if (!g.ok) { writeFileSync(`${OUT}/rej/${id}.try${tr}.webp`, await sharp(png).webp({ quality: 70 }).toBuffer()); note(`${id}: REJECT try ${tr}: ${g.why}`); continue; }
      writeFileSync(`${OUT}/${dir}raw/${id}.png`, png); // raw is kept as png locally for the chain; only webp is committed
      writeFileSync(`${OUT}/${dir}key/${id}.webp`, await sharp(keyed).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
      writeFileSync(`${OUT}/${dir}raw/${id}.webp`, await sharp(png).webp({ quality: 92 }).toBuffer());
      note(`${id}: ok ¥${(r.usd * YEN).toFixed(3)} ${r.sec.toFixed(1)} s (${r.how})`);
      return png;
    } catch (e) { rec({ id, try: tr, ok: false, why: String(e).slice(0, 400) }); note(`${id}: error ${String(e).slice(0, 300)}`); if (tr === 2) return null; }
  }
  return null;
};

const originals = {};
for (const f of FRIENDS) { originals[f] = await flatRef(`${SRC}/${f}.webp`); writeFileSync(`${OUT}/ref/${f}.webp`, await sharp(originals[f]).webp({ quality: 92 }).toBuffer()); }
note(`stage ${STAGE}, model ${MODEL}, ${W}x${H}, cap ¥${CAP}, friends ${FRIENDS.join(',')}, key ${KEY ? 'present' : 'absent'}`);

if (STAGE === 'probe') {
  try {
    const j = await api([{ taskType: 'modelSearch', taskUUID: randomUUID(), search: 'klein', limit: 30 }], 60_000);
    const list = j.data?.[0]?.results ?? j.data ?? [];
    writeFileSync(`${OUT}/probe/modelsearch-klein.txt`, list.map((m) => `${m.air ?? m.model} | ${m.name ?? ''} | ${m.category ?? ''} | ${m.architecture ?? ''}`).join('\n'));
  } catch (e) { note(`modelSearch failed: ${String(e.message).slice(0, 200)}`); }
  for (const pm of (process.env.PROBE_MODELS || MODEL).split(',')) {
    const slug = pm.replace(/\W+/g, '_');
    await make(`e01-happy-c.${slug}`, pm, promptClosed('e01', 'happy'), originals.e01, 'probe', 'probe/');
  }
} else {
  const jobs = [];
  for (const f of FRIENDS) for (const e of Object.keys(EXPR)) jobs.push({ f, e, seed: 's1' });
  if (SEEDVAR && FRIENDS.includes('e01')) for (const e of Object.keys(EXPR)) jobs.push({ f: 'e01', e, seed: 's2', closedOnly: true });
  let next = 0;
  const worker = async () => {
    while (next < jobs.length && !aborted) {
      const j = jobs[next++];
      const sfx = j.seed === 's2' ? '.s2' : '';
      const c = await make(`${j.f}-${j.e}-c${sfx}`, MODEL, promptClosed(j.f, j.e), originals[j.f], j.seed);
      if (c && !j.closedOnly) await make(`${j.f}-${j.e}-o${sfx}`, MODEL, promptOpen(j.f, j.e), c, j.seed);
    }
  };
  await Promise.all(Array.from({ length: POOL }, worker));
}
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ stage: STAGE, model: MODEL, yen: +(spent * YEN).toFixed(3), usd: +spent.toFixed(5), pictures: n, aborted }));
note(`done: ¥${(spent * YEN).toFixed(2)} for ${n} pictures${aborted ? ' (stopped at the cap)' : ''}`);
