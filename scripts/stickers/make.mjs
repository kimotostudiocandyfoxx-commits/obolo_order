// v2 (hood down, no blush, head-crop 2nd reference, colour normalisation, 3-try quality gate, head-only composite for the open mouth).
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
const FRIENDS = (process.env.FRIENDS || 'e01,e03,e07,e10').split(',').filter(Boolean);
const SEEDVAR = process.env.SEEDVARIANTS === '1';
const CROP = process.env.HEADCROP !== '0';
const POOL = Number(process.env.POOL || 4);
const GREEN = { r: 0, g: 255, b: 0 };
if (STAGE !== 'dry' && !KEY) throw new Error('RUNWARE_API_KEY is not set (GitHub secret only)');
for (const d of ['raw', 'key', 'kpng', 'rej', 'ref', 'probe/raw', 'probe/key', 'probe/kpng']) mkdirSync(`${OUT}/${d}`, { recursive: true });
let spent = 0, n = 0, costSum = 0, aborted = false;
const note = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 19)} ${s}\n`); console.log(s); };
const rec = (r) => appendFileSync(`${OUT}/steps.jsonl`, JSON.stringify({ at: new Date().toISOString(), ...r }) + '\n');


const FR = {
  e01: 'round thin gold glasses, straight black bob haircut with bangs',
  e03: 'dark navy blue turban, full black beard',
  e07: 'long dark brown box braids, brown skin',
  e10: 'blonde high ponytail, blue eyes, light freckles',
};
// [closed face, pose, open-mouth face]. NO blush anywhere (code may add it later).
const EXPR = {
  neutral: ['calm gentle face, eyes open looking at the viewer, a small closed-lip smile', 'arms relaxed at the sides like the reference', 'same calm face'],
  happy: ['very happy face, big cheerful closed-lip smile, bright eyes', 'both arms raised up cheerfully, a little hop', 'cheerful, mouth open in a happy smile'],
  laugh: ['laughing hard, eyes squeezed into happy crescents, wide closed-lip grin', 'one hand holding the belly, body bent slightly forward', 'mouth wide open laughing'],
  surprised: ['surprised face, eyes very wide, eyebrows raised high, tiny closed mouth', 'both hands pressed on the cheeks, body leaning back a little', 'mouth open in a round O'],
  sad: ['sad face, eyebrows slanted up in the middle, eyes downcast and watery, lips closed in a small frown', 'shoulders drooped, head lowered a little, arms hanging limp', 'mouth slightly open, sorrowful'],
  angry: ['angry face, eyebrows pulled down hard, glaring eyes, lips pressed in a frown', 'fists clenched at the sides, arms stiff and straight, leaning forward a little', 'mouth open shouting angrily'],
  shy: ['shy face, eyes glancing away to the side, small bashful closed smile, normal skin colour', 'one hand scratching the back of the head, the other arm hanging', 'mouth slightly open, bashful'],
  thinking: ['thinking face, eyes looking up to the side, one eyebrow raised, lips closed and slightly pursed', 'one hand on the chin, the other arm across the belly', 'mouth slightly open as if saying hmm'],
};
// motion key poses (STAGE run with JOBS=e01:m_a1,...): closed mouth only; the figure may leave the ground, so the gate is looser for 'm_' ids
Object.assign(EXPR, {
  m_a1: ['happy excited face, small closed-lip smile', 'anticipation: knees bent, body crouched low, both arms swung back behind the body, ready to jump', ''],
  m_a2: ['very happy face, big closed-lip smile', 'jumping: both feet clearly OFF the ground, knees slightly bent, both arms thrown straight up high', ''],
  m_a3: ['joyful face, eyes squeezed into happy crescents, wide closed-lip grin', 'at the top of the jump in the air, legs tucked up, both arms spread wide up in a V, banzai cheer', ''],
  m_a4: ['happy face, closed-lip smile', 'landing: both feet back on the ground, knees deeply bent, arms coming down halfway at the sides', ''],
  m_a5: ['very happy face, wide closed-lip smile', 'standing straight on both feet, both arms raised up in a V cheer', ''],
  m_a6: ['gentle happy face, small closed-lip smile', 'standing relaxed on both feet, arms hanging at the sides like the reference', ''],
  m_b1: ['calm face, eyes open, closed mouth', 'standing relaxed on both feet, arms at the sides like the reference', ''],
  m_b2: ['startled face, eyes very wide, eyebrows raised, tiny closed mouth', 'squashed low: knees bent, body crouched, both fists pulled up to the chest, ready to spring', ''],
  m_b3: ['shocked face, eyes huge, eyebrows high, tiny closed mouth', 'launching: stretched tall, feet just leaving the ground on tiptoe, arms flung up and out', ''],
  m_b4: ['shocked face, eyes huge and round, eyebrows high, tiny closed mouth', 'at the top of a jump in the air, feet well OFF the ground, arms and legs spread wide like a star', ''],
  m_b5: ['surprised face, eyes wide, tiny closed mouth', 'landing: feet on the ground, knees deeply bent, both hands pressed on the cheeks', ''],
  m_b6: ['surprised face, eyes wide, eyebrows raised, tiny closed mouth', 'standing on both feet, both hands pressed on the cheeks, leaning back a little', ''],
});
// conversational (calm, small-motion) default stickers: t = talk, h = happy talk, s = surprised talk. First/last key of a loop is key 1 (or the original).
Object.assign(EXPR, {
  m_t1: ['calm gentle face, eyes open looking at the viewer, small closed-lip smile', 'standing relaxed on both feet, arms relaxed at the sides exactly like the reference', ''],
  m_t2: ['calm gentle face, eyes open looking at the viewer, small closed-lip smile', 'head tilted slightly to one side, one hand raised a little to chest height with the palm open as if explaining, the other arm relaxed', ''],
  m_t3: ['calm face, eyes open looking at the viewer, small closed-lip smile', 'head nodded slightly down in a small nod, both hands lightly together in front of the belly', ''],
  m_t4: ['calm gentle face, eyes open looking at the viewer, small closed-lip smile', 'head tilted slightly the other way, the other hand raised a little to chest height palm up in a small gesture, the first arm relaxed', ''],
  m_t5: ['calm face, eyes open looking at the viewer, closed-lip smile', 'standing tall, chin slightly up, shoulders relaxed, both arms relaxed at the sides', ''],
  m_h1: ['bright smiling face, eyes open and sparkling, cheerful closed-lip smile', 'standing, body relaxed, arms relaxed at the sides', ''],
  m_h2: ['bright smiling face, eyes open and sparkling, closed-lip smile', 'body swaying slightly to the left, both hands held up at chest height in a small happy gesture', ''],
  m_h3: ['bright smiling face, eyes open and sparkling, closed-lip smile', 'body swaying slightly to the right, both hands clasped together in front of the chest', ''],
  m_h4: ['happy smiling face, eyes open and bright, head tilted a little, closed-lip smile', 'one hand raised to chest height waving gently, the other hand resting on the belly', ''],
  m_s1: ['surprised face, eyes wide open, eyebrows raised, tiny closed mouth', 'standing, both hands raised near the chest with elbows bent, leaning back slightly', ''],
  m_s2: ['surprised face, eyes wide open and round, eyebrows raised, tiny closed mouth', 'both hands held near the cheeks without touching them, shoulders raised a little', ''],
  m_s3: ['wide round eyes, eyebrows high, small closed mouth', 'a tiny hop: heels lifted just off the ground on tiptoe, both hands up at chest height', ''],
  m_s4: ['surprised wide eyes, eyebrows raised, tiny closed mouth', 'leaning back a little, one hand at the chest and the other hand raised near the face', ''],
});
const SAME = (id, crop) =>
  `Edit the reference picture. Keep the SAME character exactly: same face${crop ? ' (the second reference shows the face close up: copy that face exactly)' : ''}, same skin tone, same ${FR[id]}, same deep red hooded robe with cream patterned trim and the small blue round clasp with two tassels, dark trousers, brown boots, the same soft painted storybook style with a thin warm brown ink outline, the same big-head chibi proportions (about 2.7 heads tall). The hood is a flat folded collar lying DOWN on the shoulders behind the neck, never pulled up, never covering the head, hair or turban. Keep every colour of the outfit EXACTLY the same as the reference (the same red, the same cream, the same blue), the same lighting and the same paint texture. The head EXACTLY the same size relative to the body and in the same place as in the reference (do not enlarge the head, do not shorten the body or legs), small hands in the same skin colour as the face (no mittens, no gloves), NO blush, NO added colour on the cheeks, NO new accessories, NO props, the full figure the same size and position, head to boots fully inside the picture. Background: flat pure bright green (#00ff00), no shadow, no ground, no text. `;
const promptClosed = (id, e, crop) => SAME(id, crop) + `Change ONLY the expression and the body pose: ${EXPR[e][0]}. Pose: ${EXPR[e][1]}. Mouth closed.`;
const promptOpen = (id, e, crop) => SAME(id, crop) + `The reference already has the wanted pose and expression. Change ONLY the mouth: open it as if speaking in the middle of a word (${EXPR[e][2]}). Everything else - eyes, brows, head, hair, hands, pose, robe, background - stays pixel-identical.`;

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

const flatRef = async (file) => {
  const fit = await sharp(file).resize(W, H, { fit: 'inside' }).png().toBuffer();
  return sharp({ create: { width: W, height: H, channels: 3, background: GREEN } }).composite([{ input: fit, gravity: 'centre' }]).png().toBuffer();
};
const rawOf = async (buf) => { const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; };
const bboxOf = (r) => { let x0 = r.w, x1 = -1, y0 = r.h, y1 = -1, n = 0; for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (r.data[(y * r.w + x) * 4 + 3] > 128) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { x0, y0, x1, y1, n }; };
/** the head close-up reference: the top 31% of the original figure (face and hair only, no hood) on green */
const headCrop = async (keyedOrig) => {
  const r = await rawOf(keyedOrig); const b = bboxOf(r); const hh = Math.round((b.y1 - b.y0) * 0.31);
  const crop = await sharp(keyedOrig).extract({ left: Math.max(0, b.x0 - 6), top: Math.max(0, b.y0 - 6), width: Math.min(r.w - Math.max(0, b.x0 - 6), b.x1 - b.x0 + 12), height: hh }).png().toBuffer();
  const fit = await sharp(crop).resize(512, 512, { fit: 'inside' }).png().toBuffer();
  return sharp({ create: { width: 512, height: 512, channels: 3, background: GREEN } }).composite([{ input: fit, gravity: 'centre' }]).png().toBuffer();
};
const keyOut = async (buf) => {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0, o = 0; i < data.length; i += 3, o += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const m = Math.max(r, b), d = g - m;
    const a = d <= 28 ? 1 : d >= 110 ? 0 : 1 - (d - 28) / 82;
    out[o] = r; out[o + 1] = a < 1 ? Math.min(g, m) : g > m + 12 ? m + 12 : g; out[o + 2] = b; out[o + 3] = Math.round(a * 255);
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
};
const isRobe = (r, g, b, a) => a > 200 && r > 100 && (r - Math.max(g, b)) / r > 0.5;
const robeMean = (r) => { let s = [0, 0, 0], n = 0, sat = 0; for (let i = 0; i < r.data.length; i += 4) if (isRobe(r.data[i], r.data[i + 1], r.data[i + 2], r.data[i + 3])) { n++; s[0] += r.data[i]; s[1] += r.data[i + 1]; s[2] += r.data[i + 2]; sat += (r.data[i] - Math.max(r.data[i + 1], r.data[i + 2])) / r.data[i]; } return { n, m: s.map((v) => v / Math.max(1, n)), sat: sat / Math.max(1, n) }; };
/** pull the robe back toward the original robe colour (per-channel additive shift on the red-robe pixels only) */
const normRobe = async (keyed, orig) => {
  const k = await rawOf(keyed), o = robeMean(orig), c = robeMean(k);
  if (c.n < 500) return { buf: keyed, dist: 999, before: 999, n: c.n };
  const before = Math.hypot(...c.m.map((v, i) => v - o.m[i]));
  const gain = c.m.map((v, i) => Math.min(35, Math.max(-35, o.m[i] - v))); // additive shift per channel (a gain cannot fix a low channel like blue)
  for (let i = 0; i < k.data.length; i += 4) if (isRobe(k.data[i], k.data[i + 1], k.data[i + 2], k.data[i + 3])) for (let q = 0; q < 3; q++) k.data[i + q] = Math.min(255, Math.max(0, Math.round(k.data[i + q] + gain[q])));
  const after = robeMean(k);
  return { buf: await sharp(k.data, { raw: { width: k.w, height: k.h, channels: 4 } }).png().toBuffer(), dist: Math.hypot(...after.m.map((v, i) => v - o.m[i])), before, n: c.n, satd: after.sat - o.sat };
};
/** head zone of an original: top 37% of the figure, centre +-34% of the canvas width */
const zone = (ob) => { const Hh = ob.y1 - ob.y0; return { y1: Math.round(ob.y0 + 0.37 * Hh), xa: Math.round(W * 0.16), xb: Math.round(W * 0.84), H: Hh, y0: ob.y0 }; };

/** head metrics of a keyed RGBA raw (same measure as the packer): top row, head width and centre at a fixed depth under the top of the head */
const headMetrics = (k) => {
  let sx = 0, n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (k.data[(y * W + x) * 4 + 3] > 128) { sx += x; n++; }
  const c0 = Math.round(sx / Math.max(1, n)); const A = (x, y) => k.data[(y * W + x) * 4 + 3] > 128;
  let ht = 0; for (; ht < H; ht++) { let hit = false; for (let x = c0 - 20; x < c0 + 20; x++) if (A(x, ht)) hit = true; if (hit) break; }
  const ws = [], cs = [];
  for (let y = ht + 10; y < Math.min(H, ht + 110); y++) { if (!A(c0, y)) continue; let l = c0, r = c0; while (l > 0 && A(l - 1, y)) l--; while (r < W - 1 && A(r + 1, y)) r++; ws.push(r - l); cs.push((l + r) / 2); }
  const med = (a) => a.sort((p, q) => p - q)[Math.floor(a.length / 2)] ?? 0;
  return { ht, hw: med(ws) || 230, cx: med(cs) || c0 };
};
const redAt = (k, q) => { const r = k.data[q], g = k.data[q + 1], b = k.data[q + 2]; return k.data[q + 3] > 128 && r > 110 && (r - Math.max(g, b)) / r > 0.4; };
/** hood BEHIND / BESIDE the head: red robe pixels beside the head silhouette above the shoulder line. Calibrated on the 24 key poses of motion3:
 *  rows ht+0.55hw..ht+1.2hw, columns 0.5..0.9 hw either side of the head centre. Hood-behind pictures (e01 s2, e03 s2): 1266 / 732; good pictures: 0-364 (max = a raised open-palm sleeve). Threshold 600. */
const hoodBeside = (k, hm) => {
  let t = 0;
  for (let y = Math.round(hm.ht + 0.55 * hm.hw); y < Math.round(hm.ht + 1.2 * hm.hw) && y < H; y++) for (const sgn of [-1, 1]) for (let f = 0.5; f < 0.9; f += 1 / hm.hw) { const x = Math.round(hm.cx + sgn * f * hm.hw); if (x >= 0 && x < W && redAt(k, (y * W + x) * 4)) t++; }
  return t;
};
const EYE_POS = { e01: [0.208, 0.77], e03: [0.19, 0.905] }; // eye centre relative to the head (dx, dy in head widths), measured on the originals (dark iris blobs)
/** dark (lum<85) pixels in a small window at each eye position; returns [left, right] */
const eyeDark = (k, hm, f) => {
  const pos = EYE_POS[f]; if (!pos) return null; const out = [];
  for (const sgn of [-1, 1]) { const cx = hm.cx + sgn * pos[0] * hm.hw, cy = hm.ht + pos[1] * hm.hw, w = 0.13 * hm.hw; let n = 0;
    for (let y = Math.round(cy - w); y < Math.round(cy + w); y++) for (let x = Math.round(cx - w); x < Math.round(cx + w); x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = (y * W + x) * 4; if (k.data[q + 3] > 200 && 0.3 * k.data[q] + 0.59 * k.data[q + 1] + 0.11 * k.data[q + 2] < 85) n++; }
    out.push(n); }
  return out;
};
const frameGate = async (raw, keyed, orig, ob, loose = false, FID = '') => {
  const k = await rawOf(keyed); const b = bboxOf(k); const why = [];
  const oh = ob.y1 - ob.y0;
  if (b.n < 0.12 * W * H) why.push('figure too small / missing');
  if (b.y1 - b.y0 < 1.2 * (b.x1 - b.x0)) why.push('not standing');
  if (b.y0 <= 1 || b.y1 >= H - 2 || b.x0 <= 1 || b.x1 >= W - 2) why.push('touches the edge');
  const hr = (b.y1 - b.y0) / oh; if (hr < (loose ? 0.85 : 0.94) || hr > (loose ? 1.2 : 1.06)) why.push(`height ratio ${hr.toFixed(2)}`);
  if (!loose && Math.abs(b.y0 - ob.y0) > 14) why.push(`top drift ${b.y0 - ob.y0}`);
  const rd = await rawOf(raw); let bad = 0, tot = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < 8 || y < 8 || x >= W - 8 || y >= H - 8) { tot++; const q = (y * W + x) * 4; if (rd.data[q + 1] - Math.max(rd.data[q], rd.data[q + 2]) < 90) bad++; }
  if (bad / tot > 0.03) why.push(`dirty background ${(100 * bad / tot).toFixed(1)}%`);
  const z = zone(ob); let inter = 0, uni = 0;
  for (let y = 0; y < z.y1; y++) for (let x = z.xa; x < z.xb; x++) { const q = (y * W + x) * 4; const A = k.data[q + 3] > 128, B = orig.data[q + 3] > 128; if (A && B) inter++; if (A || B) uni++; }
  const iou = inter / Math.max(1, uni); if (!loose && iou < 0.8) why.push(`head IoU ${iou.toFixed(2)}`);
  // hood UP: red robe pixels above the face (top 22% of the figure, centre columns); the originals have none there
  let hoodPx = 0, sidePx = 0; const hy1 = ob.y0 + 0.3 * (ob.y1 - ob.y0);
  if (!loose) {
    for (let y = ob.y0; y < hy1; y++) for (let x = Math.round(W * 0.2); x < Math.round(W * 0.8); x++) { const q = (y * W + x) * 4; if (isRobe(k.data[q], k.data[q + 1], k.data[q + 2], k.data[q + 3])) { hoodPx++; if (x < W * 0.29 || x > W * 0.71) sidePx++; } }
    if (hoodPx > 1500 || sidePx > 600) why.push(`hood up (${hoodPx} red px beside/above the head, ${sidePx} at the sides)`);
  } else { // motion poses (arms may be up): hood UP shows as red robe pixels on the very top of the head (calibrated on 12 accepted and 5 hood-up pictures: hood-up 0.35-0.73, hair 0-0.04)
    let cy = H; for (let y = 0; y < H && cy === H; y++) for (let x = Math.round(W * 0.44); x < Math.round(W * 0.56); x++) if (k.data[(y * W + x) * 4 + 3] > 128) { cy = y; break; }
    let tot = 0, red = 0;
    for (let y = cy + 2; y < cy + 22; y++) for (let x = Math.round(W * 0.38); x < Math.round(W * 0.62); x++) { const q = (y * W + x) * 4; if (k.data[q + 3] > 128) { tot++; const r = k.data[q], gg = k.data[q + 1], bb = k.data[q + 2]; if (r > 110 && (r - Math.max(gg, bb)) / r > 0.4) red++; } }
    hoodPx = tot ? red / tot : 0;
    if (hoodPx > 0.2) why.push(`hood up (red robe on ${(100 * hoodPx).toFixed(0)}% of the head top)`);
    const hm = headMetrics(k);
    const hb = hoodBeside(k, hm); if (hb > 600) why.push(`hood behind/beside the head (${hb} red px)`);
    const ed = eyeDark(k, hm, FID); const er = ed && orig.eyeRef ? ed.map((v, i) => v / orig.eyeRef[i]) : null;
    if (er && Math.min(...er) < 0.6) why.push(`eyes closed? (dark eye area ${er.map((v) => v.toFixed(2)).join('/')} of the original)`);
  }
  return { why, hr, iou, top: b.y0 - ob.y0 };
};
/** open-mouth composite: the head zone (feathered) from the open edit over the closed sticker. Returns also pair diagnostics. */
const composite = async (closedK, openK, ob) => {
  const c = await rawOf(closedK), o = await rawOf(openK), z = zone(ob);
  const out = Buffer.from(c.data); let diffOut = 0, diffEyes = 0, eyeArea = 0, figN = 0, seam = 0;
  const F = 10, mouthY0 = ob.y0 + 0.2 * z.H, mouthY1 = ob.y0 + 0.4 * z.H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const q = (y * W + x) * 4; if (c.data[q + 3] > 128) figN++;
    let m = Math.min(1, Math.max(0, (z.y1 - y) / F + 0.5)) * Math.min(1, Math.max(0, (x - z.xa) / F + 0.5)) * Math.min(1, Math.max(0, (z.xb - x) / F + 0.5));
    const d = Math.abs(c.data[q] - o.data[q]) + Math.abs(c.data[q + 1] - o.data[q + 1]) + Math.abs(c.data[q + 2] - o.data[q + 2]) + Math.abs(c.data[q + 3] - o.data[q + 3]) * 0.5;
    if (m <= 0) { if (d > 110) diffOut++; continue; }
    if (Math.abs(c.data[q + 3] - o.data[q + 3]) > 128) seam++;
    if (y < z.y1 && !(y > mouthY0 && y < mouthY1 && x > W * 0.3 && x < W * 0.7)) { eyeArea++; if (d > 110) diffEyes++; }
    for (let k = 0; k < 4; k++) out[q + k] = Math.round(c.data[q + k] * (1 - m) + o.data[q + k] * m);
  }
  return { buf: await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer(), outsideDiff: diffOut / Math.max(1, figN), upperDiff: diffEyes / Math.max(1, eyeArea), seam };
};

const model = async (m, prompt, refs, seed, id) => {
  // dry: no call. DRYDIR (optional) replays an earlier run's raw pictures of the same ids, to calibrate the gate for free
  if (STAGE === 'dry') { const f = process.env.DRYDIR && `${process.env.DRYDIR}/raw/${id}.webp`; return { buf: f && existsSync(f) ? readFileSync(f) : refs[0], usd: 0, sec: 0, how: 'dry' }; }
  const t0 = Date.now();
  const base = { taskType: 'imageInference', taskUUID: randomUUID(), model: m, positivePrompt: prompt, width: W, height: H, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, seed };
  let j, how = 'referenceImages';
  try { j = await api([{ ...base, referenceImages: refs.map(uri) }]); } catch (e1) {
    base.taskUUID = randomUUID(); how = 'inputs.referenceImages';
    try { j = await api([{ ...base, inputs: { referenceImages: refs.map(uri) } }]); } catch (e2) { throw new Error(`A: ${String(e1.message).slice(0, 250)} | B: ${String(e2.message).slice(0, 250)}`); }
  }
  let d = (j.data ?? []).find((r) => r.taskUUID === base.taskUUID && r.imageURL) ?? (j.data ?? []).find((r) => r.imageURL);
  if (!d) d = await waitFor(base.taskUUID);
  return { buf: await fetchBuf(d.imageURL), usd: d.cost ?? 0, sec: (Date.now() - t0) / 1000, how };
};

const stats = { tries: 0, rejects: 0, errors: 0, flapFallbacks: 0, items: 0 };
/** one picture, up to MAXTRY tries with fresh seeds; kind c = closed (from the original), o = open (edit of the closed one, then composited) */
const make = async (ctx, id, kind, e, refs, dir = '', maxTry = 3, mdl = MODEL, crop = CROP) => {
  const kp = `${OUT}/${dir}kpng/${id}.png`;
  if (existsSync(kp)) return { keyed: readFileSync(kp), raw: readFileSync(`${OUT}/${dir}raw/${id}.png`) };
  stats.items++;
  const prompt = kind === 'c' ? promptClosed(ctx.f, e, crop) : promptOpen(ctx.f, e, crop);
  for (let tr = 1; tr <= maxTry; tr++) {
    const nextEst = n ? costSum / n * YEN : EST;
    if (aborted || spent * YEN + nextEst > CAP) { aborted = true; note(`${id}: not started, cap ¥${CAP} would be exceeded (spent ¥${(spent * YEN).toFixed(2)})`); return null; }
    try {
      const r = await model(mdl, prompt, refs, seedOf(`${id}:${process.env.SEEDSALT || ''}:${tr}`), id);
      spent += r.usd; if (r.usd) { n++; costSum += r.usd; } stats.tries++;
      const png = await sharp(r.buf).resize(W, H, { fit: 'fill' }).png().toBuffer();
      const keyed0 = await keyOut(png);
      const nr = await normRobe(keyed0, ctx.orig);
      let why = []; let diag = {};
      if (kind === 'c') {
        const g = await frameGate(png, nr.buf, ctx.orig, ctx.ob, e.startsWith('m_'), ctx.f); why = g.why; diag = { hr: +g.hr.toFixed(3), iou: +g.iou.toFixed(3), top: g.top };
      } else {
        const g = await frameGate(png, nr.buf, ctx.orig, ctx.ob); why = g.why; diag = { hr: +g.hr.toFixed(3), iou: +g.iou.toFixed(3) };
      }
      if (nr.dist > 16 && nr.dist !== 999) why.push(`robe colour dist ${nr.dist.toFixed(0)} after normalisation`);
      if (nr.dist === 999) why.push('robe lost');
      let comp = null;
      if (!why.length && kind === 'o') {
        comp = await composite(ctx.closedKeyed, nr.buf, ctx.ob);
        diag.outsideDiff = +comp.outsideDiff.toFixed(4); diag.upperDiff = +comp.upperDiff.toFixed(4);
        if (comp.outsideDiff > 0.075) why.push(`pose moved outside the head (${(100 * comp.outsideDiff).toFixed(1)}%)`);
        diag.seam = comp.seam; if (comp.seam > 600) why.push(`silhouette differs inside the head zone (${comp.seam} px: a hand/arm moved)`);
        if (comp.upperDiff > 0.12) why.push(`eyes/head changed besides the mouth (${(100 * comp.upperDiff).toFixed(1)}%)`);
      }
      rec({ id, model: mdl, try: tr, ok: !why.length, usd: r.usd, yen: +(r.usd * YEN).toFixed(3), sec: +r.sec.toFixed(1), how: r.how, robeBefore: +nr.before.toFixed(1), robeAfter: +nr.dist.toFixed(1), ...diag, why: why.join('; ') });
      if (why.length) { stats.rejects++; writeFileSync(`${OUT}/rej/${id}.try${tr}.webp`, await sharp(nr.buf).webp({ quality: 70 }).toBuffer()); note(`${id}: REJECT try ${tr}: ${why.join('; ')}`); continue; }
      const finalK = kind === 'o' ? comp.buf : nr.buf;
      writeFileSync(kp, finalK); writeFileSync(`${OUT}/${dir}raw/${id}.png`, png);
      writeFileSync(`${OUT}/${dir}key/${id}.webp`, await sharp(finalK).webp({ quality: 90, alphaQuality: 95 }).toBuffer());
      writeFileSync(`${OUT}/${dir}raw/${id}.webp`, await sharp(png).webp({ quality: 90 }).toBuffer());
      note(`${id}: ok try ${tr} ¥${(r.usd * YEN).toFixed(3)} ${r.sec.toFixed(1)} s robe ${nr.before.toFixed(0)}->${nr.dist.toFixed(0)}`);
      return { keyed: finalK, raw: png };
    } catch (e) { stats.errors++; rec({ id, try: tr, ok: false, why: String(e).slice(0, 400) }); note(`${id}: error ${String(e).slice(0, 300)}`); }
  }
  return null;
};

const ctxs = {};
for (const f of FRIENDS) {
  const flat = await flatRef(`${SRC}/${f}.webp`);
  const keyedOrig = await keyOut(flat);
  const orig = await rawOf(keyedOrig); const ob = bboxOf(orig);
  orig.eyeRef = eyeDark(orig, headMetrics(orig), f);
  ctxs[f] = { f, flat, keyedOrig, orig, ob, crop: CROP ? await headCrop(keyedOrig) : null };
  writeFileSync(`${OUT}/ref/${f}.webp`, await sharp(flat).webp({ quality: 92 }).toBuffer());
  if (CROP) writeFileSync(`${OUT}/ref/${f}-head.webp`, await sharp(ctxs[f].crop).webp({ quality: 90 }).toBuffer());
}
note(`v2 stage ${STAGE}, model ${MODEL}, ${W}x${H}, cap ¥${CAP}, friends ${FRIENDS.join(',')}, head-crop ref ${CROP}, key ${KEY ? 'present' : 'absent'}`);

if (STAGE === 'probe') {
  // model comparison on one friend: "model|crop" pairs, closed picture only, one try each
  const c = ctxs[FRIENDS[0]];
  for (const spec of (process.env.PROBE_MODELS || MODEL).split(',')) {
    const [pm, useCrop] = spec.split('|'); const slug = pm.replace(/\W+/g, '_') + (useCrop === '0' ? '_nocrop' : '_crop');
    for (const e of (process.env.PROBE_EXPR || 'neutral,laugh').split(',')) {
      const refs = useCrop === '0' ? [c.flat] : [c.flat, c.crop];
      await make(c, `${c.f}-${e}-c.${slug}`, 'c', e, refs, 'probe/', 1, pm, useCrop !== '0');
    }
  }
} else {
  const jobs = [];
  const only = (process.env.JOBS || '').split(',').filter(Boolean); // e.g. e07:thinking,e10:* (empty = all)
  for (const f of FRIENDS) for (const e of Object.keys(EXPR)) if ((only.length ? true : !e.startsWith('m_')) && (!only.length || only.includes(`${f}:${e}`) || only.includes(`${f}:*`))) jobs.push({ f, e });
  let next = 0;
  const worker = async () => {
    while (next < jobs.length && !aborted) {
      const j = jobs[next++]; const c = ctxs[j.f];
      const cr = await make(c, `${j.f}-${j.e}-c`, 'c', j.e, CROP ? [c.flat, c.crop] : [c.flat]);
      if (!cr) continue;
      if (process.env.CLOSEDONLY === '1') continue; // owner 2026-12-20: no mouth flap, closed stickers only
      c.closedKeyed = cr.keyed;
      const o = await make({ ...c, closedKeyed: cr.keyed }, `${j.f}-${j.e}-o`, 'o', j.e, CROP ? [cr.raw, c.crop] : [cr.raw]);
      if (!o) { stats.flapFallbacks++; note(`${j.f}-${j.e}: no flap (open mouth failed the gate 3 times): closed sticker only`); }
    }
  };
  await Promise.all(Array.from({ length: POOL }, worker));
}
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ stage: STAGE, model: MODEL, yen: +(spent * YEN).toFixed(3), usd: +spent.toFixed(5), pictures: n, aborted, ...stats }));
note(`done: ¥${(spent * YEN).toFixed(2)} for ${n} pictures; tries ${stats.tries}, rejects ${stats.rejects}, errors ${stats.errors}, no-flap ${stats.flapFallbacks}${aborted ? ' (stopped at the cap)' : ''}`);
