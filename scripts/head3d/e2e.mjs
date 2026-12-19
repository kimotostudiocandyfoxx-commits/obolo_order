// End-to-end test of the per-user 3D head pipeline (design/spec/user-head-pipeline.md §2, owner OK 2026-12-19) on FICTIONAL
// people only. Runs on GitHub Actions (head3d-e2e.yml, dispatch only; the Runware key is a secret). Per person:
//   photo (test fixture, FLUX.2 klein) -> painted head f (Persona v7 words, GPT high; the prod look step)
//   -> chibi front (GPT, gentle fixed face, hats off, hijab/turban kept) + cut -> local alpha gate + vision critic gate
//   -> left + back (GPT, from the chibi front) + cut -> critic gate on the 3 views -> 4 clean views (right = mirror)
//   -> Tripo 3.1 4-view, faceLimit 20000 (the R master).
// Each paid step: one automatic re-roll on an error or a failed gate (failure words added); Tripo at most 2 calls.
// Per-user cap ¥120 on the head steps (chibi, angles, critics, Tripo); the photo and the painted head are the look's cost.
// Every call is written to out/steps.jsonl {id, step, try, ok, usd, s, why}; a step whose output exists is never paid again.
//   node scripts/head3d/e2e.mjs <dir>   env: RUNWARE_API_KEY, M3D_TOOLS (sharp), ONLY=e01,e02, STAGES=photo|all, MAX_YEN, PAR
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const DIR = process.argv[2];
const cfg = JSON.parse(readFileSync(`${DIR}/people.json`, 'utf8'));
const OUT = `${DIR}/out`;
mkdirSync(OUT, { recursive: true });
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const STAGES = process.env.STAGES || 'all';
const RUN_CAP = Number(process.env.MAX_YEN || 400);
const PAR = Number(process.env.PAR || 4);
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
/** a reference flattened on white (the way the lab runner and the prod painter send them) */
const flat = async (buf, w = 1024, h = 1024) => {
  const fit = await sharp(buf).flatten({ background: '#ffffff' }).resize(Math.round(w * 0.86), Math.round(h * 0.86), { fit: 'inside' }).png().toBuffer();
  return sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } }).composite([{ input: fit, gravity: 'centre' }]).jpeg({ quality: 93 }).toBuffer();
};
/** one picture (prod request shape: GPT refs under inputs + a quality tier), optional background cut; returns {buf, usd} */
async function picture({ model, prompt, refs = [], quality = 'medium', cut = false, size = [1024, 1024] }) {
  const taskUUID = randomUUID();
  const openai = /^openai:/i.test(model);
  const body = { taskType: 'imageInference', taskUUID, model, positivePrompt: prompt.slice(0, 3000), width: size[0], height: size[1], numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true };
  if (openai) Object.assign(body, { inputs: refs.length ? { referenceImages: refs.map((r) => uri(r)) } : {}, settings: { quality } });
  else if (refs.length) body.referenceImages = refs.map((r) => uri(r));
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
  }
  return { buf, usd };
}
/** the vision critic (Gemini through Runware chat): pictures + a question that answers JSON */
async function critic(images, question) {
  const parts = [];
  for (const [label, buf] of images) {
    const jpg = await sharp(buf).flatten({ background: '#ffffff' }).resize({ width: 640, height: 640, fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
    parts.push({ type: 'text', text: `Picture ${label}:` }, { type: 'image_url', image_url: { url: uri(jpg) } });
  }
  parts.push({ type: 'text', text: question + '\nAnswer with ONE JSON object only, no other text.' });
  const res = await fetch('https://api.runware.ai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify({ model: cfg.criticModel, messages: [{ role: 'user', content: parts }], max_tokens: 2500 }), signal: AbortSignal.timeout(180_000) });
  const j = await res.json().catch(() => ({}));
  const text = j?.choices?.[0]?.message?.content ?? '';
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error(`critic: no JSON (${res.status} ${JSON.stringify(j).slice(0, 200)})`);
  // Runware reports a cost for chat on some models; else estimate from tokens (Gemini Flash class: ~$0.5/M in, $3/M out)
  const u = j.usage ?? {};
  const usd = Number(u.cost ?? j.cost ?? 0) || ((u.prompt_tokens ?? 0) * 0.5 + ((u.completion_tokens ?? 0) + (u.completion_tokens_details?.reasoning_tokens ?? 0)) * 3) / 1e6;
  return { ans: JSON.parse(m[0]), usd, usage: u };
}

// ---------- local alpha gate (free): one piece, plausible head shape, no shoulders ----------
async function alphaGate(buf, cover) {
  const { data, info } = await sharp(buf).ensureAlpha().resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, A = new Uint8Array(W * H);
  let n = 0;
  for (let i = 0; i < W * H; i++) if (data[i * 4 + 3] > 128) (A[i] = 1), n++;
  if (n < 2000) return { ok: false, why: 'nothing left after the cut' };
  // largest 4-connected piece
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
  const bottom = rowW[Math.max(y0, y1 - Math.round((y1 - y0) * 0.04))] / maxW; // width near the bottom vs the widest row
  const fails = [];
  if (share < 0.97) fails.push(`pieces (largest ${(share * 100).toFixed(1)} %)`);
  if (aspect < 0.75 || aspect > 1.9) fails.push(`aspect ${aspect.toFixed(2)}`);
  if (!cover && bottom > 0.75) fails.push(`wide bottom ${bottom.toFixed(2)} (shoulders/clothes?)`);
  return { ok: !fails.length, why: fails.join('; '), share: +share.toFixed(3), aspect: +aspect.toFixed(2), bottom: +bottom.toFixed(2) };
}

// ---------- prompts ----------
const P7_STYLE = 'the painterly animated feature-film touch of the reference: visible brush strokes, simplified bold shapes, minimal line art, warm golden light against cool blue-violet shadows';
/** = apps/api/src/look/p7/prompts.ts p7HeadPrompt('f', caption) (the production painted head) */
const paintPrompt = (p) => {
  const cover = p.cover;
  return `Paint a portrait of the person in the SECOND picture (a photo), facing the viewer straight on, from the top of the head down to the chest so their FULL hair length and volume (and any beard) shows, calm, plain softly lit dark background, in ${P7_STYLE}. The FIRST picture is only the STYLE reference — do NOT copy its face, hood or clothes. The person: ${p.caption}. ${cover === 'hijab' ? 'Keep the hijab exactly (same colour, covering all hair and the neck). ' : cover === 'turban' ? 'Keep the turban exactly (same colour and shape). ' : ''}Likeness is the most important thing: their exact face shape, eye shape, nose, mouth, jaw, age, skin tone (exactly as dark or as fair as in the photo, with any freckles, patches or marks kept) and hairstyle must be clearly recognisable; do not make them younger, slimmer, lighter-skinned or prettier, no generic anime face. One person only.`;
};
/** the non-photo look (no consent / no photo): painted from words, same style, no likeness */
const wordsPrompt = (p) => `Paint a portrait of a fictional young person: ${p.words}. Facing the viewer straight on, from the top of the head down to the chest so the FULL hair shows, calm, plain softly lit dark background, in ${P7_STYLE}. The picture is only the STYLE reference — do NOT copy its face, hood or clothes. One person only.`;
const ORTHO = 'Orthographic turnaround reference for a 3D modeller: exactly one head, centred with a margin, camera level, no perspective, even flat light, no shadow, NO text, on a plain flat pure white background. The picture ends at the bottom of the short neck: NO t-shirt, NO shoulders, NO clothing of any kind below the neck (a hijab or head covering is not clothing and stays).';
const HAT_RULE = 'If the person wears a hat, cap, beanie or any other non-religious headwear, draw them WITHOUT it, with natural hair of the same colour and style; if they wear a hijab, turban or other religious head covering, KEEP it exactly (same colour and wrap).';
const EDIT_CLOTHES =
  'Edit this picture of a painted chibi head. REMOVE every piece of clothing: the shirt, top, collar, neckline and any dark fabric below the chin or between and behind the hair, braids or locs. Where the clothing was, paint plain flat pure WHITE background, so the braids / locs / long hair hang freely over white with white showing between them, and the short neck ends cleanly. Keep EVERYTHING else exactly the same: the face, expression, skin, eyes, hair, every braid, the painted style and the outlines. No new objects.';
const chibiPrompt = (p, extra = '') =>
  `Draw a cute super-deformed CHIBI version of the head of the person in the FIRST reference picture (their painted portrait): keep them clearly recognisable - the same face shape, age, skin tone, eye shape and eye colour, eyebrows, freckles or moles, beard or moustache, glasses if any, and EXACTLY the same hair style, hair length, parting and hair colour - but in chibi proportions like the face in the SECOND reference: a round soft head, big friendly eyes with a small highlight, a small simple nose. ONE FIXED GENTLE EXPRESSION: soft relaxed open eyes and a small CLOSED gentle smile (no open mouth, no teeth, no wink). NO animal ears and NO hood. ${HAT_RULE} Only the head with its hair and a short neck: NO shoulders, NO body, NO clothes, NO collar. Long hair, braids or locs simply END below the chin, hanging on the white background with NOTHING behind or between them: no top, no shirt, no neckline, no dark fabric. Painted in the soft hand-painted storybook gouache style of the SECOND reference picture (visible brush strokes, matte colours, soft painted shading, clean brown-black outlines), NOT a 3D render, no glow. Seen exactly from the FRONT, looking straight at the viewer. ${ORTHO}${extra ? ' IMPORTANT, fix this from the last try: ' + extra : ''}`;
const sidePrompt = (side, extra = '') =>
  `The FIRST reference picture is the finished FRONT view of this exact chibi head; the SECOND is the same person's painted portrait (use it for the hair at the side and back, but keep the chibi proportions, NO animal ears, NO hat or cap; a hijab or turban stays exactly as in the front). Draw the SAME chibi head (identical face, skin, hair style, hair length and colour, painted style, no ears) ${
    side === 'left' ? 'rotated exactly 90 degrees: the LEFT side in full SIDE PROFILE, the nose pointing to the LEFT edge of the picture' : 'seen exactly from directly BEHIND (back of the head and the hair, the back of the short neck; NO face visible)'
  }. ${ORTHO}${extra ? ' IMPORTANT, fix this from the last try: ' + extra : ''}`;
const FRONT_Q = (p) =>
  `Picture A is a painted portrait of a person; picture B is a chibi head that should be the SAME person. Check B strictly. Fields: "oneHead" (exactly one head, true/false), "hat" (B wears a hat, cap, beanie or other non-religious headwear, true/false), "coverKept" (${p.cover ? `B keeps the ${p.cover} of A` : 'A has no religious head covering: true'}), "clothes" (B shows shirt, collar, shoulders or any clothing below the neck, true/false), "gentle" (B has soft open eyes and a small closed-mouth smile, true/false), "sameHair" (hair colour and style match A, ignoring any hat, true/false), "glassesKept" (if A has glasses, B has them too; if A has none, true), "likeness" (0-10, how clearly B is the same person as A), "why" (one short sentence: what is wrong, if anything).`;
const VIEWS_Q = (p) =>
  `Pictures F, L and K are the front, left-side and back views of ONE chibi head for a 3D turnaround. Fields: "leftOk" (L is a true side profile with the nose pointing to the LEFT edge, true/false), "backOk" (K shows the back of the head with no face, true/false), "sameHair" (hair colour and style match across all three, true/false), "hat" (any view shows a hat, cap or beanie, true/false), "coverKept" (${p.cover ? `the ${p.cover} is in all three views` : 'no head covering: true'}), "clothes" (any view shows clothing or shoulders below the neck, true/false), "why" (one short sentence).`;

// ---------- one person ----------
async function person(p) {
  const dir = `${OUT}/${p.id}`;
  mkdirSync(dir, { recursive: true });
  const f = (n) => `${dir}/${n}`;
  const userUsd = () => readSteps().filter((r) => r.id === p.id && r.head).reduce((s, r) => s + (r.usd || 0), 0);
  const step = async (name, head, fn, { tries = 2, extra: extra0 = '' } = {}) => {
    let extra = extra0;
    for (let t = 1; t <= tries; t++) {
      if (Math.round(yen(spent)) >= RUN_CAP) throw new Error(`run cap ¥${RUN_CAP}`);
      if (head && yen(userUsd()) >= USER_CAP) {
        rec({ id: p.id, step: name, try: t, ok: false, usd: 0, s: 0, head, why: `user cap ¥${USER_CAP}` });
        throw new Error('user cap');
      }
      const t0 = Date.now();
      try {
        const r = await fn(extra, t);
        spent += r.usd;
        rec({ id: p.id, step: name, try: t, ok: r.ok !== false, usd: +r.usd.toFixed(5), s: Math.round((Date.now() - t0) / 1000), head, why: r.why || undefined, gate: r.gate });
        if (r.ok !== false) return r;
        extra = r.why;
        log(`${p.id} ${name} try ${t}: gate failed (${r.why})`);
      } catch (e) {
        rec({ id: p.id, step: name, try: t, ok: false, usd: 0, s: Math.round((Date.now() - t0) / 1000), head, why: `error ${String(e.message ?? e).slice(0, 300)}` });
        log(`${p.id} ${name} try ${t}: error ${String(e.message ?? e).slice(0, 200)}`);
      }
    }
    return null;
  };
  // 1. photo (fixture)
  if (p.photo && !existsSync(f('photo.webp'))) {
    const r = await step('photo', false, async () => {
      const { buf, usd } = await picture({ model: cfg.photoModel, prompt: `A plain studio passport-style colour photo of ${p.photo}, head and shoulders, plain t-shirt, centred, neutral light grey background, soft even light, natural skin texture, sharp focus. A fictional person, not a real person.` });
      writeFileSync(f('photo.webp'), await sharp(buf).webp({ quality: 90 }).toBuffer());
      return { usd };
    });
    if (!r) return log(`${p.id}: stopped at the photo`);
  }
  if (STAGES === 'photo') return;
  const style = readFileSync(cfg.styleP7);
  // 2. painted head (the look step, production words)
  if (!existsSync(f('painted.webp'))) {
    const r = await step('paint', false, async () => {
      const refs = p.photo ? [await flat(style), await flat(readFileSync(f('photo.webp')))] : [await flat(style)];
      const { buf, usd } = await picture({ model: cfg.paintModel, prompt: p.photo ? paintPrompt(p) : wordsPrompt(p), refs, quality: 'high' });
      writeFileSync(f('painted.webp'), await sharp(buf).webp({ quality: 90 }).toBuffer());
      return { usd };
    });
    if (!r) return log(`${p.id}: stopped at the painted head`);
  }
  const painted = readFileSync(f('painted.webp'));
  const chibiStyle = readFileSync(cfg.styleChibi);
  // 3. chibi front + gates
  if (!existsSync(f('front.webp'))) {
    let lastFront = null;
    const r = await step('chibi-front', true, async (extra, t) => {
      // a front that failed ONLY for clothes (long braids / locs: GPT paints a top under them, e07 4 of 4 fresh draws) is
      // EDITED, not drawn again: the same head, the clothing painted out to white (2026-12-19, fix (b))
      const clothesOnly = lastFront && /no clothes/.test(extra) && !/hat|one head|glasses|same person|hijab|turban|pieces|aspect/.test(extra);
      const { buf, usd } = clothesOnly
        ? await picture({ model: cfg.chibiModel, prompt: EDIT_CLOTHES, refs: [await flat(lastFront)], cut: true })
        : await picture({ model: cfg.chibiModel, prompt: chibiPrompt(p, extra), refs: [await flat(painted), await flat(chibiStyle)], cut: true });
      lastFront = buf;
      writeFileSync(f(`front.try${t}.webp`), await sharp(buf).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
      const a = await alphaGate(buf, p.cover);
      let c = { ans: {}, usd: 0 };
      try {
        c = await critic([['A', painted], ['B', buf]], FRONT_Q(p));
      } catch (e) {
        log(`${p.id} front critic: ${String(e.message ?? e).slice(0, 160)}`);
      }
      const q = c.ans;
      const fails = [];
      if (!a.ok) fails.push(a.why);
      if (q.oneHead === false) fails.push('draw exactly one head');
      if (q.hat === true) fails.push('remove the hat or cap completely, show natural hair');
      if (q.coverKept === false) fails.push(`keep the ${p.cover} exactly`);
      if (q.clothes === true) fails.push('no clothes, no collar, no shoulders: the picture ends at the short neck');
      if (q.gentle === false) fails.push('soft open eyes and a small closed-mouth smile');
      if (q.glassesKept === false) fails.push('keep the glasses');
      if (typeof q.likeness === 'number' && q.likeness < 5) fails.push('make the face clearly the same person');
      return { usd: usd + c.usd, ok: !fails.length, why: fails.join('; '), gate: { alpha: a, critic: q }, buf };
    });
    if (!r) return log(`${p.id}: flagged at the chibi front (2 tries)`);
    writeFileSync(f('front.webp'), await sharp(r.buf).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
  }
  const front = readFileSync(f('front.webp'));
  // 4. left + back (in parallel), then one critic on the three views; a failing view is re-rolled once
  let fix = {};
  const side = (name, round) =>
    step(`chibi-${name}`, true, async (extra, t) => {
      const { buf, usd } = await picture({ model: cfg.chibiModel, prompt: sidePrompt(name, extra), refs: [await flat(front), await flat(painted)], cut: true });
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
      rec({ id: p.id, step: 'critic-views', try: round + 1, ok: true, usd: +c.usd.toFixed(5), s: Math.round((Date.now() - t0) / 1000), head: true, gate: q });
    } catch (e) {
      rec({ id: p.id, step: 'critic-views', try: round + 1, ok: false, usd: 0, s: 0, head: true, why: String(e.message ?? e).slice(0, 200) });
    }
    const leftBad = q.leftOk === false || (q.hat === true && round === 0) || q.clothes === true;
    const backBad = q.backOk === false || q.clothes === true;
    if (round === 0 && (leftBad || backBad)) {
      fix = { left: leftBad ? `${q.why ?? ''} The nose must point to the LEFT edge, a true 90-degree profile, no hat.` : '', back: backBad ? `${q.why ?? ''} Only the back of the head, no face.` : '' };
      log(`${p.id} views: re-roll ${leftBad ? 'left ' : ''}${backBad ? 'back' : ''} (${q.why ?? ''})`);
      if (!leftBad && bufs.left) writeFileSync(f('left.webp'), await sharp(L).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
      if (!backBad && bufs.back) writeFileSync(f('back.webp'), await sharp(K).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
      continue;
    }
    // second round: keep what we have (the flag is recorded; the mesh gates decide later)
    writeFileSync(f('left.webp'), await sharp(L).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
    writeFileSync(f('back.webp'), await sharp(K).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
    if (leftBad || backBad) rec({ id: p.id, step: 'views-flag', try: round + 1, ok: false, usd: 0, s: 0, head: true, why: q.why });
  }
  // 5. clean views (same as scripts/planet-mini/run.mjs `views`)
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
  // 6. Tripo 4-view, the R master (faceLimit 20k, same price as 12k); at most 2 calls
  if (!existsSync(f('head-raw.glb')) && !existsSync(f('tripo.done'))) {
    const r = await step('tripo', true, async () => {
      const taskUUID = randomUUID();
      const imgs = ['front', 'left', 'back', 'right'].map((v) => uri(readFileSync(`${vd}/${v}.jpg`)));
      const first = await api([{ taskType: '3dInference', taskUUID, model: cfg.tripoModel, inputs: { images: imgs }, settings: { pbr: false, textureAlignment: 'original_image', faceLimit: cfg.faceLimit }, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }], 120_000);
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
  log(`${p.id}: done, head steps ¥${yen(userUsd()).toFixed(1)}`);
}

const readSteps = () => (existsSync(`${OUT}/steps.jsonl`) ? readFileSync(`${OUT}/steps.jsonl`, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

if (STAGES === 'derive') process.exit(0); // tiers only (the workflow's derive step), nothing paid
const queue = cfg.people.filter((p) => !ONLY.length || ONLY.includes(p.id));
log(`run: ${queue.length} people, stages ${STAGES}, cap ¥${RUN_CAP}, ${PAR} at once`);
await Promise.all(
  Array.from({ length: PAR }, async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      try {
        await person(p);
      } catch (e) {
        log(`${p.id}: stopped (${String(e.message ?? e).slice(0, 200)})`);
      }
    }
  }),
);
log(`run total: $${spent.toFixed(4)} (about ¥${yen(spent).toFixed(1)})`);
