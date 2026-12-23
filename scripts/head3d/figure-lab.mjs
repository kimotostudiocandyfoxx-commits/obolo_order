// STAGE 3B feasibility lab (design/spec/moon-core/HEAD3D-3B.md): the finished FIGURE (stage 2B: front chibi WITH round sunglasses +
// animal ears painted in) -> head-only front -> left + back -> Tripo 3.1 4-view (R master). SYNTHETIC people only.
// Run by the dispatch-only workflow head3d-e2e.yml (input script=figure); the Runware key is the GitHub secret, never printed.
//   node scripts/head3d/figure-lab.mjs <dir>    <dir>/people.json = { people: [{ id, figure, ears, cover? }] } (figure = repo path of the figure webp)
//   env: RUNWARE_API_KEY, M3D_TOOLS (sharp), ONLY=e02,e05, STAGES=views|all, DRY=1 (estimate + free local checks only), MAX_YEN, PAR
// Per step one automatic re-roll; per person cap ¥120; every call is written to out/steps.jsonl {id, step, try, ok, usd, s, why}.
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { declothe } from './declothe.mjs';

const DRY = process.env.DRY === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!KEY && !DRY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const DIR = process.argv[2];
const cfg = JSON.parse(readFileSync(`${DIR}/people.json`, 'utf8'));
const OUT = `${DIR}/out`;
mkdirSync(OUT, { recursive: true });
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const STAGES = process.env.STAGES || 'all';
const RUN_CAP = Number(process.env.MAX_YEN || 200);
const PAR = Number(process.env.PAR || 3);
const USER_CAP = 120;
const YEN = 155;
let spent = 0;
const yen = (usd) => usd * YEN;
const log = (s) => {
  appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`);
  console.log(s);
};
const rec = (r) => appendFileSync(`${OUT}/steps.jsonl`, JSON.stringify({ at: new Date().toISOString(), ...r }) + '\n');

// ---------- Runware ----------
const api = async (body, ms = 240_000) => {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  const got = (j.data ?? []).some((d) => d.imageURL || d.outputs);
  if (j.errors?.length && !got) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 400)}`);
  return j;
};
const fetchBuf = async (u) => Buffer.from(await (await fetch(u, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
const uri = (b, m = 'image/jpeg') => `data:${m};base64,${b.toString('base64')}`;
const waitFor = async (taskUUID, key = 'imageURL', tries = 60, every = 4000) => {
  for (let k = 0; k < tries; k++) {
    await new Promise((r) => setTimeout(r, every));
    const j = await api([{ taskType: 'getResponse', taskUUID }], 60_000);
    const d = (j.data ?? []).find((r) => r.taskUUID === taskUUID);
    if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 300));
    if (key === 'imageURL' ? d?.imageURL : d?.outputs?.files?.length) return d;
  }
  throw new Error('timeout');
};
const flat = async (buf, w = 1024, h = 1024) => {
  const fit = await sharp(buf).flatten({ background: '#ffffff' }).resize(Math.round(w * 0.86), Math.round(h * 0.86), { fit: 'inside' }).png().toBuffer();
  return sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } }).composite([{ input: fit, gravity: 'centre' }]).jpeg({ quality: 93 }).toBuffer();
};
async function picture({ model, prompt, refs = [], quality = 'medium', cut = false, noDeclothe = false }) {
  const taskUUID = randomUUID();
  const body = { taskType: 'imageInference', taskUUID, model, positivePrompt: prompt.slice(0, 3000), width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: refs.length ? { referenceImages: refs.map((r) => uri(r)) } : {}, settings: { quality } };
  const j = await api([body]);
  let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
  if (!d) d = await waitFor(taskUUID);
  let usd = d.cost ?? 0;
  let buf = await fetchBuf(d.imageURL);
  if (cut) {
    const t = randomUUID();
    const cj = await api([{ taskType: 'removeBackground', taskUUID: t, model: 'runware:109@1', inputImage: uri(await sharp(buf).jpeg({ quality: 92 }).toBuffer()), outputType: 'URL', outputFormat: 'PNG', includeCost: true }], 120_000);
    const cd = (cj.data ?? []).find((r) => r.imageURL) ?? (await waitFor(t));
    usd += cd.cost ?? 0;
    buf = await fetchBuf(cd.imageURL);
    if (!noDeclothe) buf = (await declothe(buf)).buf;
  }
  return { buf, usd };
}
async function critic(images, question) {
  const parts = [];
  for (const [label, buf] of images) {
    const jpg = await sharp(buf).flatten({ background: '#ffffff' }).resize({ width: 640, height: 640, fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
    parts.push({ type: 'text', text: `Picture ${label}:` }, { type: 'image_url', image_url: { url: uri(jpg) } });
  }
  parts.push({ type: 'text', text: question + '\nAnswer with ONE JSON object only, no other text.' });
  const res = await fetch('https://api.runware.ai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify({ model: cfg.criticModel || 'google:gemini@3.8-flash', messages: [{ role: 'user', content: parts }], max_tokens: 1500 }), signal: AbortSignal.timeout(90_000) });
  const j = await res.json().catch(() => ({}));
  const text = j?.choices?.[0]?.message?.content ?? '';
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error(`critic: no JSON (${res.status} ${JSON.stringify(j).slice(0, 200)})`);
  const u = j.usage ?? {};
  const usd = Number(u.cost ?? j.cost ?? 0) || ((u.prompt_tokens ?? 0) * 0.5 + ((u.completion_tokens ?? 0) + (u.completion_tokens_details?.reasoning_tokens ?? 0)) * 3) / 1e6;
  return { ans: JSON.parse(m[0]), usd };
}

// ---------- free local gates ----------
async function alphaGate(buf, cover) {
  const { data, info } = await sharp(buf).ensureAlpha().resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, A = new Uint8Array(W * H);
  let n = 0;
  for (let i = 0; i < W * H; i++) if (data[i * 4 + 3] > 128) (A[i] = 1), n++;
  if (n < 2000) return { ok: false, why: 'nothing left after the cut' };
  const seen = new Uint8Array(W * H);
  let best = 0;
  for (let s = 0; s < W * H; s++) {
    if (!A[s] || seen[s]) continue;
    let c = 0;
    const st = [s];
    seen[s] = 1;
    while (st.length) {
      const p = st.pop();
      c++;
      const x = p % W, y = (p / W) | 0;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (q >= 0 && A[q] && !seen[q]) (seen[q] = 1), st.push(q);
    }
    best = Math.max(best, c);
  }
  const share = best / n;
  let y0 = H, y1 = 0, x0 = W, x1 = 0;
  const rowW = new Array(H).fill(0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (A[y * W + x]) (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y)), (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), rowW[y]++;
  const aspect = (y1 - y0 + 1) / (x1 - x0 + 1);
  const maxW = Math.max(...rowW);
  const bottom = rowW[Math.max(y0, y1 - Math.round((y1 - y0) * 0.04))] / maxW;
  const fails = [];
  if (share < 0.97) fails.push(`pieces (largest ${(share * 100).toFixed(1)} %)`);
  if (aspect < 0.6 || aspect > 1.9) fails.push(`aspect ${aspect.toFixed(2)}`);
  if (!cover && bottom > 0.8) fails.push(`wide bottom ${bottom.toFixed(2)} (shoulders/clothes?)`);
  return { ok: !fails.length, why: fails.join('; '), share: +share.toFixed(3), aspect: +aspect.toFixed(2), bottom: +bottom.toFixed(2) };
}
/** the head and upper shoulders of the figure, enlarged: the detail reference for the head-only pictures (free, local) */
async function headCrop(figBuf) {
  const m = await sharp(figBuf).ensureAlpha().trim({ threshold: 10 }).toBuffer({ resolveWithObject: true });
  const top = await sharp(m.data).extract({ left: 0, top: 0, width: m.info.width, height: Math.round(m.info.height * (LONG ? 0.68 : 0.42)) }).toBuffer();
  return flat(top);
}

// ---------- prompts ----------
const LONG = process.env.LONG === '1'; // stage 3B: long hair keeps its FULL length (the old wording cut the hair at the neck line)
const ORTHO_SHORT = 'Orthographic turnaround reference for a 3D modeller: exactly one head, centred with a margin, camera level, no perspective, even flat light, no shadow, NO text, on a plain flat pure white background. The picture ends at the bottom of the short neck: NO robe, NO hood, NO collar, NO shoulders, NO clothing of any kind below the neck (a hijab or turban is not clothing and stays).';
const ORTHO = LONG
  ? 'Orthographic turnaround reference for a 3D modeller: exactly one head with its hair, centred with a margin, camera level at the middle of the head, no perspective, even flat light, no shadow, NO text, on a plain flat pure white background. Below the head there is only the short bare neck and the HAIR: long hair, braids or ponytails keep their FULL length exactly as in the reference and hang down in front of and behind the shoulders to the chest or waist; the picture is tall enough for the lowest hair. NO robe, NO hood, NO collar, NO shoulders, NO body and NO clothing of any kind (a hijab or turban is not clothing and stays).'
  : ORTHO_SHORT;
const EARS = { dog: 'brown floppy dog ears', cat: 'pointed upright cat ears', bear: 'small round brown bear ears', rabbit: 'long upright white rabbit ears', sheep: 'small curly ram horns beside white sheep ears', wolf: 'pointed grey wolf ears', panda: 'round cream panda ears', tiger: 'small round orange tiger ears', fox: 'pointed orange fox ears', squirrel: 'small red squirrel ears with tufts' };
const earsOf = (p) => EARS[p.ears] ?? `${p.ears} ears`;
const acc = (p) => `the SAME round dark sunglasses with a thin gold rim, lenses covering both eyes (the thin gold arms run back along the temples), and the SAME ${earsOf(p)}: EXACTLY TWO ears, one on the LEFT and one on the RIGHT side of the head, the same size, symmetrical, each where that animal\'s ear really grows (floppy ears hang beside the head, upright ears stand at the top corners, never in the middle); NOTHING in the middle of the top of the head, the forehead or the hairline: no third ear, no tuft, no extra ear shape (same places, size and colour as the reference)`;
const frontPrompt = (p, extra = '') =>
  `The reference picture is the upper part of a finished chibi character (a person in a red hooded robe). Draw ONLY this character's HEAD as a clean FRONT view for a 3D modeller: exactly the same face, skin tone (deep and dark skin stays as deep and dark), hair style, hair length, parting and hair colour${p.cover ? `, and the ${p.cover} exactly as it is` : ''}, with ${acc(p)}, and the same gentle small closed smile. NO hood, NO robe, NO collar, NO shoulders, NO body: only the head with its hair and a short bare neck. Long hair, braids or ponytails keep their FULL length and hang down with NOTHING behind them: no top, no shirt, no dark fabric. Keep the soft hand-painted storybook gouache style of the reference (visible brush strokes, matte colours, clean brown outlines), NOT a 3D render. Seen exactly from the FRONT. ${ORTHO}${extra ? ' IMPORTANT, fix this from the last try: ' + extra : ''}`;
const sidePrompt = (p, side, extra = '') =>
  `The FIRST reference picture is the finished FRONT view of this exact chibi head; the SECOND is the upper part of the same character (use it for the hair at the side and back). Draw the SAME chibi head (identical face, skin, hair style, hair length and colour, painted style) with ${acc(p)}, ${
    side === 'left' ? 'rotated exactly 90 degrees: the LEFT side in full SIDE PROFILE, the nose pointing to the LEFT edge of the picture' : 'seen exactly from directly BEHIND (the back of the head, the hair, the ears from behind, the back of the short neck; NO face visible)'
  }. ${ORTHO}${extra ? ' IMPORTANT, fix this from the last try: ' + extra : ''}`;
const FRONT_Q = (p) => `Picture A is a finished chibi character with round dark sunglasses and ${earsOf(p)}; picture B should be ONLY the head of the same character. Check B strictly. Fields: "oneHead" (exactly one head, true/false), "clothes" (B shows robe, hood, collar, shoulders or any clothing below the neck, true/false), "glasses" (round dark sunglasses fully cover both eyes, true/false), "ears" (${earsOf(p)} are on the head, true/false), "earCount" (ears counted on the head, an integer, 2 is right), "sameHair" (hair colour and style match A, true/false), "same" (B is clearly the same character as A, true/false), "why" (one short sentence).`;
const VIEWS_Q = (p) => `Pictures F, L and K are the front, left-side and back views of ONE chibi head for a 3D turnaround (round dark sunglasses, ${earsOf(p)}). Fields: "leftOk" (L is a true side profile with the nose pointing to the LEFT edge, true/false), "backOk" (K shows the back of the head with no face, true/false), "sameHair" (hair colour and style match across all three, true/false), "ears" (the ears are in all three views and the same, true/false), "glasses" (the sunglasses are visible on F and L, true/false), "clothes" (any view shows clothing or shoulders, true/false), "why" (one short sentence).`;

const readSteps = () => (existsSync(`${OUT}/steps.jsonl`) ? readFileSync(`${OUT}/steps.jsonl`, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
// unit prices measured in the old pipeline (user-head-pipeline.md §12): front 5.38, left / back 4.85 each, critics 0.46, Tripo 46.5
const EST = { front: 5.4, sides: 9.7, critics: 1.0, tripo: 46.5 };

async function person(p) {
  const dir = `${OUT}/${p.id}${LONG ? '-long' : ''}`;
  mkdirSync(dir, { recursive: true });
  const f = (n) => `${dir}/${n}`;
  const fig = readFileSync(p.figure);
  const crop = await headCrop(fig);
  writeFileSync(f('crop.jpg'), crop);
  if (DRY) return log(`${p.id}: dry run, figure ${p.figure} ok, head crop ${crop.length} bytes, estimate ¥${(EST.front + EST.sides + EST.critics + EST.tripo).toFixed(1)} (front ${EST.front} + left/back ${EST.sides} + critics ${EST.critics} + Tripo ${EST.tripo})`);
  const userUsd = () => readSteps().filter((r) => r.id === p.id).reduce((s, r) => s + (r.usd || 0), 0);
  const step = async (name, fn, { tries = 2, extra: extra0 = '' } = {}) => {
    let extra = extra0;
    for (let t = 1; t <= tries; t++) {
      if (Math.round(yen(spent)) >= RUN_CAP) throw new Error(`run cap ¥${RUN_CAP}`);
      if (yen(userUsd()) >= USER_CAP) throw new Error('user cap');
      const t0 = Date.now();
      try {
        const r = await fn(extra, t);
        spent += r.usd;
        rec({ id: p.id, step: name, try: t, ok: r.ok !== false, usd: +r.usd.toFixed(5), s: Math.round((Date.now() - t0) / 1000), why: r.why || undefined, gate: r.gate });
        if (r.ok !== false) return r;
        extra = r.why;
        log(`${p.id} ${name} try ${t}: gate failed (${r.why})`);
      } catch (e) {
        rec({ id: p.id, step: name, try: t, ok: false, usd: 0, s: Math.round((Date.now() - t0) / 1000), why: `error ${String(e.message ?? e).slice(0, 300)}` });
        log(`${p.id} ${name} try ${t}: error ${String(e.message ?? e).slice(0, 200)}`);
      }
    }
    return null;
  };
  const model = cfg.chibiModel || 'openai:gpt-image@2.5-sunburst';
  // 1. head-only front + gates
  if (!existsSync(f('front.webp'))) {
    const r = await step('head-front', async (extra, t) => {
      const { buf, usd } = await picture({ model, prompt: frontPrompt(p, extra), refs: [crop], cut: true, noDeclothe: !!p.cover });
      writeFileSync(f(`front.try${t}.webp`), await sharp(buf).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
      const a = await alphaGate(buf, p.cover);
      let c = { ans: {}, usd: 0 };
      try { c = await critic([['A', fig], ['B', buf]], FRONT_Q(p)); } catch (e) { log(`${p.id} front critic: ${String(e.message ?? e).slice(0, 160)}`); }
      const q = c.ans, fails = [];
      if (!a.ok) fails.push(a.why);
      if (q.oneHead === false) fails.push('draw exactly one head');
      if (q.clothes === true) fails.push('no robe, no hood, no collar, no shoulders: the picture ends at the short neck');
      if (q.glasses === false) fails.push('round dark sunglasses fully covering both eyes');
      if (q.ears === false || (typeof q.earCount === 'number' && q.earCount !== 2)) fails.push(`exactly TWO ${earsOf(p)}, one each side of the head, nothing in the middle`);
      if (q.same === false) fails.push('the same character as the reference');
      return { usd: usd + c.usd, ok: !fails.length, why: fails.join('; '), gate: { alpha: a, critic: q }, buf };
    });
    if (!r) return log(`${p.id}: flagged at the head front (2 tries)`);
    writeFileSync(f('front.webp'), await sharp(r.buf).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
  }
  const front = readFileSync(f('front.webp'));
  // 2. left + back in parallel, one views critic, a failing view is re-rolled once
  let fix = {};
  const side = (name, round) =>
    step(`head-${name}`, async (extra, t) => {
      const { buf, usd } = await picture({ model, prompt: sidePrompt(p, name, extra), refs: [await flat(front), crop], cut: true, noDeclothe: !!p.cover });
      writeFileSync(f(`${name}.try${t}.webp`), await sharp(buf).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
      const a = await alphaGate(buf, p.cover);
      return { usd, ok: a.ok, why: a.why, gate: { alpha: a }, buf };
    }, { tries: round ? 1 : 2, extra: fix[name] ?? '' });
  for (let round = 0; round < 2 && !(existsSync(f('left.webp')) && existsSync(f('back.webp'))); round++) {
    const need = ['left', 'back'].filter((n) => !existsSync(f(`${n}.webp`)));
    const got = await Promise.all(need.map((n) => side(n, round)));
    if (got.some((g) => !g)) return log(`${p.id}: flagged at the side/back views`);
    const bufs = Object.fromEntries(need.map((n, i) => [n, got[i].buf]));
    const L = bufs.left ?? readFileSync(f('left.webp'));
    const K = bufs.back ?? readFileSync(f('back.webp'));
    let q = {};
    const t0 = Date.now();
    try {
      const c = await critic([['F', front], ['L', L], ['K', K]], VIEWS_Q(p));
      spent += c.usd;
      q = c.ans;
      rec({ id: p.id, step: 'critic-views', try: round + 1, ok: true, usd: +c.usd.toFixed(5), s: Math.round((Date.now() - t0) / 1000), gate: q });
    } catch (e) {
      rec({ id: p.id, step: 'critic-views', try: round + 1, ok: false, usd: 0, s: 0, why: String(e.message ?? e).slice(0, 200) });
    }
    const leftBad = q.leftOk === false || q.clothes === true;
    const backBad = q.backOk === false || q.clothes === true;
    if (round === 0 && (leftBad || backBad)) {
      fix = { left: leftBad ? `${q.why ?? ''} The nose must point to the LEFT edge, a true 90-degree profile, keep the sunglasses and ears.` : '', back: backBad ? `${q.why ?? ''} Only the back of the head, no face, keep the ears.` : '' };
      log(`${p.id} views: re-roll ${leftBad ? 'left ' : ''}${backBad ? 'back' : ''} (${q.why ?? ''})`);
      if (!leftBad && bufs.left) writeFileSync(f('left.webp'), await sharp(L).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
      if (!backBad && bufs.back) writeFileSync(f('back.webp'), await sharp(K).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
      continue;
    }
    writeFileSync(f('left.webp'), await sharp(L).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
    writeFileSync(f('back.webp'), await sharp(K).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
    if (leftBad || backBad) rec({ id: p.id, step: 'views-flag', try: round + 1, ok: false, usd: 0, s: 0, why: q.why });
  }
  // 3. clean views (same as e2e.mjs / planet-mini run.mjs `views`)
  const vd = `${dir}/views`;
  if (!existsSync(`${vd}/right.jpg`)) {
    mkdirSync(vd, { recursive: true });
    const size = 1024, base = Math.round(size * 0.93);
    const srcs = { front: f('front.webp'), left: f('left.webp'), back: f('back.webp') };
    let shrink = 1;
    for (const s of Object.values(srcs)) {
      const m = await sharp(readFileSync(s)).ensureAlpha().trim({ threshold: 10 }).toBuffer({ resolveWithObject: true });
      shrink = Math.min(shrink, (size * 0.94) / ((m.info.width * size * 0.86) / m.info.height));
    }
    const one = async (s, flop) => {
      let img = sharp(readFileSync(s)).ensureAlpha();
      if (flop) img = img.flop();
      const tr = await img.trim({ threshold: 10 }).png().toBuffer({ resolveWithObject: true });
      const k = ((size * 0.86) / tr.info.height) * shrink;
      const w = Math.max(1, Math.round(tr.info.width * k)), h = Math.max(1, Math.round(tr.info.height * k));
      const fit = await sharp(tr.data).resize(w, h).png().toBuffer();
      return sharp({ create: { width: size, height: size, channels: 3, background: '#ffffff' } }).composite([{ input: fit, left: Math.round((size - w) / 2), top: base - h }]).jpeg({ quality: 94 }).toBuffer();
    };
    writeFileSync(`${vd}/front.jpg`, await one(srcs.front));
    writeFileSync(`${vd}/left.jpg`, await one(srcs.left));
    writeFileSync(`${vd}/back.jpg`, await one(srcs.back));
    writeFileSync(`${vd}/right.jpg`, await one(srcs.left, true));
  }
  if (STAGES === 'views') return log(`${p.id}: stopped before Tripo (stages=views)`);
  // 4. Tripo 3.1 4-view, faceLimit 20000 (the R master); at most 2 calls
  if (!existsSync(f('head-raw.glb')) && !existsSync(f('tripo.done'))) {
    const r = await step('tripo', async () => {
      const taskUUID = randomUUID();
      const imgs = ['front', 'left', 'back', 'right'].map((v) => uri(readFileSync(`${vd}/${v}.jpg`)));
      const first = await api([{ taskType: '3dInference', taskUUID, model: cfg.tripoModel || 'tripo:v3.1@0', inputs: { images: imgs }, settings: { pbr: false, textureAlignment: 'original_image', faceLimit: 20000 }, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }], 120_000);
      let d = (first.data ?? []).find((x) => x.taskUUID === taskUUID && x.outputs?.files?.length);
      if (!d) d = await waitFor(taskUUID, 'outputs', 160, 5000);
      const main = d.outputs.files.find((x) => !x.role) ?? d.outputs.files[0];
      const glb = await fetchBuf(main.url);
      writeFileSync(f('head-raw.glb'), glb);
      writeFileSync(f('tripo.done'), JSON.stringify({ bytes: glb.length, usd: d.cost ?? 0 }));
      return { usd: d.cost ?? 0 };
    });
    if (!r) return log(`${p.id}: flagged at Tripo (2 calls)`);
  }
  log(`${p.id}: done, steps ¥${yen(userUsd()).toFixed(1)}`);
}

const queue = cfg.people.filter((p) => !ONLY.length || ONLY.includes(p.id));
const per = EST.front + EST.sides + EST.critics + EST.tripo;
log(`run: ${queue.length} people, dry=${DRY}, stages ${STAGES}, cap ¥${RUN_CAP}, estimate ¥${(per * queue.length).toFixed(0)} (¥${per.toFixed(1)} each)`);
if (!DRY && per * queue.length > RUN_CAP * 1.2) { log(`estimate over the cap: refusing`); process.exit(1); }
await Promise.all(Array.from({ length: PAR }, async () => {
  for (let p = queue.shift(); p; p = queue.shift()) {
    try { await person(p); } catch (e) { log(`${p.id}: stopped (${String(e.message ?? e).slice(0, 200)})`); }
  }
}));
log(`run total: $${spent.toFixed(4)} (about ¥${yen(spent).toFixed(1)})`);
