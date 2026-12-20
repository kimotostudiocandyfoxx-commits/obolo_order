// My Moon plaza concept images (world feel). Gemini (Nano Banana, google:4@1) through Runware only; key from env RUNWARE_API_KEY (GitHub secret), never printed.
//   node scripts/mooncon/make.mjs <out dir>   env: RUNWARE_API_KEY, M3D_TOOLS (sharp), MAX_YEN (default 40), DRY=1
import { existsSync, mkdirSync, writeFileSync, appendFileSync, readFileSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!KEY && !DRY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const CAP = Number(process.env.MAX_YEN || 40);
const R10 = process.env.ROUND === '10';
const YEN = 155; let EST = R10 ? 12 : 6.5; // estimated yen per picture (Nano Banana 1K-class); abort before a call if spent + EST > CAP
const MODEL = process.env.ROUND === '10' ? 'google:4@3' : 'google:4@1';
const W = 1344, H = 768;
const SQ = ['3', '4', '5', '6', '7', '8', '9'].includes(process.env.ROUND);
const REF = process.env.ROUND === '4' ? readFileSync('design/concepts/moon/sofa/sofa3.webp') : null;
const REF9 = process.env.ROUND === '9' ? ['design/concepts/moon/sofa/round5/s5a.webp', 'design/concepts/moon/sofa/round6/t1.webp'].map((f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`) : null;
const REF7 = process.env.ROUND === '7' ? `data:image/webp;base64,${readFileSync('design/concepts/moon/sofa/round4/s4_34.webp').toString('base64')}` : null;
const REFS = process.env.ROUND === '5' ? ['design/concepts/moon/sofa/round2/sofa3.webp', 'design/concepts/moon/sofa/round2/s2back.webp'].map((f) => `data:image/webp;base64,${readFileSync(f).toString('base64')}`) : null;
let spent = 0;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };

const STYLE = 'Painted in the OBOLO storybook look: soft watercolour and gouache, flat colour shapes with dry-brush edges, thin warm brown ink outlines, gentle paper grain, calm and cosy. ' +
  'Hard rules: NO glow, NO bloom, NO lens flare, NO soft blurry light, NO neon. Light is only crisp flat semi-transparent colour bands with dry-brush edges plus a few tiny flat white brush-dab sparkles. ' +
  'No text anywhere except the one speech bubble line if asked, no UI, no buttons, no watermark, no emoji, no real people, no ranking.';
const CENTRE = 'In the middle of the plaza: one BIG crescent-moon-shaped sofa (a thick curved crescent seat, cushioned, big enough for two), with a small round table beside it. ' +
  'On the table stands a small item box called Bluena (a little blue treasure box with a lid). From the Bluena a mystical flat projector cone rises diagonally up and to the side: a crisp flat semi-transparent pale cyan and lilac colour band shaped like a wide beam, with dry-brush edges, and a framed painting-like picture projected on it. ';
const PEOPLE = 'In the foreground the player character (a small chibi 4.5-heads-tall figure seen from behind three-quarter, with a hooded red robe) stands next to a small round cream-coloured fluffy companion creature named Bati that walks beside them. ' +
  'Around the plaza 4 to 5 simplified little 3D-looking friend figures (chibi dolls, 4-5 heads tall, readable cute faces, different hair colours and outfits: yellow raincoat, green dress, orange hoodie, purple cape, teal jacket) float and fly slowly in the air at different distances; the nearer ones are bigger and closer to the viewer, the far ones small. ';
const JA = 'Above one friend there is a small flat white speech bubble with the Japanese line 「今日の絵見た？」 in simple dark handwriting.';
const JA2 = 'Above one friend there is a small flat white speech bubble with the Japanese line 「こんばんは」 in simple dark handwriting.';
const SHOTS = [
  ['a1', 'Wide view of a lunar dome plaza: white-grey regolith ground with many round craters, a dome-like open structure (a half-sphere white frame with open arches) at the back, black star sky with a pale blue-grey planet horizon. ' + CENTRE + PEOPLE + JA],
  ['a2', 'Lower camera, closer view of a lunar dome plaza: pale grey regolith, craters and small boulders, an open white dome structure with arches overhead, deep navy sky with tiny stars. ' + CENTRE + PEOPLE + JA2],
  ['b1', 'A quiet night plaza on the Moon: dark blue-grey ground with soft flat paint patches, very still mood, the Earth visible far away in the sky as a flat painted blue-and-white disc (NO glow around it, no halo). ' + CENTRE + PEOPLE + JA],
  ['b2', 'A quiet night plaza on the Moon seen from slightly above: indigo sky full of tiny flat star dabs, the Earth small and far away on the horizon as a flat painted disc with no glow, a few low craters. ' + CENTRE + PEOPLE + JA2],
  ['c1', 'A gentle hilly plaza on the Moon in the friendly look of the planet Jupiter\'s home meadow: rolling soft hills and a few round storybook trees, but recoloured in moon colours (silver-grey, cream, pale lavender, dusty blue, with leaves in sage green-grey). Sky is dusk violet with stars. ' + CENTRE + PEOPLE + JA],
  ['c2', 'Another view of the same gentle hilly Moon plaza: round trees with silver-green leaves, grassy-looking hills in pale grey-lavender, a winding path, small flat stars. ' + CENTRE + PEOPLE + JA2],
];

// ROUND=2 (owner 2026-12-20): chunky 3D crescent hammock sofa; normal state = open plaza, seated state = glass dome rises.
const SOFA2 = 'The sofa is a chunky 3D crescent moon: a thick, soft, rounded cream-coloured crescent-shaped hammock-like body, smooth pastel material, hand-painted watercolour and flat look; the inner curve of the crescent is the seat to lean back in. A small round table stands beside it with a small blue treasure box (Bluena) on it. ';
const FRIENDS2 = 'Simplified little 3D-looking chibi friend figures (4-5 heads tall, readable cute faces, different hair colours and outfits) fly slowly in the open sky at different distances, nearer ones bigger; one or two have a small flat white speech bubble with a short Japanese line. ';
const DOME = 'A translucent glass dome has risen and surrounds the sofa like a private room: flat crisp pale-blue translucent panes with thin white frame lines and a few flat white highlight strokes (NO glow, NO blur). From the Bluena a flat crisp semi-transparent projector cone rises diagonally, and several framed paintings (works) are projected onto the dome glass. ';
const SHOTS2 = [
  ['r2a', 'NORMAL STATE, wide view of an open lunar plaza: white-grey regolith with craters, a low open white arched structure far in the background, black star sky. ' + SOFA2 + 'NO dome over the sofa, only the sofa and table in the open. The player (small chibi 4.5-heads figure in a red hooded robe, seen from behind) stands beside a small round cream fluffy companion creature, Bati. ' + FRIENDS2],
  ['r2b', 'SEATED STATE at night: the player sits leaning back in the crescent hammock sofa. ' + SOFA2 + DOME + 'Outside the glass the night plaza is dark blue-grey, and far away in the sky is the Earth as a small flat painted blue-and-white disc with no glow. A few tiny friends are visible far outside the glass, small. Bati sits beside the sofa.'],
  ['r2c', 'SEATED STATE seen from INSIDE the dome looking up through the glass: ' + SOFA2 + DOME + 'Through the glass above and around, gentle rolling hills and round storybook trees in moon colours (silver-grey, cream, lavender, sage grey-green) under a dusk violet starry sky; tiny friends fly far outside. The player sits in the sofa seen from behind, Bati beside them.'],
];

// ROUND=3 (owner 2026-12-20): the crescent hammock sofa ALONE, 4 views, fixed seed, plain flat light background.
const SOFA_DESC = 'ONE single chunky, thick, soft 3D crescent-moon-shaped sofa, like a fat banana-curved crescent with a rounded thick cushion-like body, smooth cream and pale-gold pastel material, hand-painted watercolour and flat look with thin warm brown ink outline. It lies so that the inner curve of the crescent is a hammock-like seat a person could lean back into. Slightly raised pointed tips at both ends, small rounded feet. ';
const SOFA_RULES = 'Isolated on a plain flat light cream-white background so it can be cut out, only a soft flat grey ground shadow under it. ONLY the sofa: no table, no characters, no people, no dome, no box, no scene, no text, no glow, no bloom. ';
const SHOTS3 = [
  ['sofa1', 'Front three-quarter view. '], ['sofa2', 'Pure side view. '], ['sofa3', 'Top-down three-quarter view looking down into the seat curve. '], ['sofa4', 'Back three-quarter view. '],
].map(([id, v]) => [id, v + SOFA_DESC + SOFA_RULES]);

// ROUND=4: sofa redo. The word banana is never used. sofa3.webp (top-down, round 3) is the image reference for the other views and stays view 4.
const SOFA4 = 'a thick, soft, rounded crescent-moon-shaped upholstered hammock sofa with a seat cushion and a low curved back, cream and pale-gold pastel, small rounded feet, hand-painted watercolour and flat look with thin warm brown ink outline';
const SHOTS4 = [['s2front', 'front three-quarter view'], ['s2side', 'pure side view'], ['s2back', 'back three-quarter view']].map(([id, v]) =>
  [id, `Draw EXACTLY the same sofa as in the reference picture (identical shape, proportions, colours, cushion and feet): ${SOFA4}. Show it from a different camera: ${v}. Isolated on a plain flat light cream-white background so it can be cut out, only a soft flat grey ground shadow under it. ONLY the sofa: no table, no people, no characters, no box, no scene, no text, no glow, no bloom. `]);

// ROUND=5: true orthographic side and front views only; refs = sofa/round2/sofa3.webp (top) + s2back.webp (back). Output: sofa/round3 only.
const R5 = ['design/concepts/moon/sofa/round2/sofa3.webp', 'design/concepts/moon/sofa/round2/s2back.webp'];
const SHOTS5 = [
  ['s3side', 'an orthographic SIDE view, camera exactly level with the sofa, looking at its long side at 90 degrees, flat elevation, no top surface visible'],
  ['s3front', 'an orthographic FRONT view, camera exactly level, looking straight into the seat opening at 90 degrees, flat elevation, symmetrical, no top surface visible'],
].map(([id, v]) => [id, `Draw EXACTLY the same sofa as in the two reference pictures (identical shape, proportions, colours, seat cushion, low curved back and small round feet): ${SOFA4}. Show it as ${v}. Isolated on a plain flat light cream-white background so it can be cut out, only a soft flat grey ground shadow under it. ONLY the sofa: no table, no people, no characters, no box, no scene, no text, no glow, no bloom. `]);

// ROUND=6: UPRIGHT crescent chair (owner 2026-12-20), words only. 3/4 view first (no ref), then the other views use it as our own image reference.
const CHAIR = 'An UPRIGHT giant crescent moon standing on its edge like a deep armchair or cradle swing: a thick, chunky, smooth rounded crescent body in cream-white pastel, the crescent standing vertically with its opening facing to the right, the two soft rounded tips pointing up and down-forward. Inside the curve at the bottom is a flat soft seat cushion in a slightly darker cream, so a person could sit in the curve leaning back against the inner wall of the crescent. A low rounded base plinth at the bottom. Hand-painted watercolour and flat look with a thin warm brown ink outline. NO face on the moon. ';
const CHAIR_RULES = 'Isolated on a plain flat light cream-white background so it can be cut out, only a soft flat grey ground shadow under it. ONLY the chair: no table, no people, no characters, no scene, no text, no glow, no bloom. ';
const SHOTS6 = [
  ['s4_34', 'Front three-quarter view from the open (opening) side, camera level. '],
  ['s4side', 'True side view, the exact profile of the crescent with its opening facing right, camera exactly level, flat elevation. '],
  ['s4front', 'Front view looking straight at the seat opening from the open side, camera exactly level, flat elevation, symmetrical. '],
  ['s4back', 'Back three-quarter view from behind the crescent, camera level. '],
].map(([id, v], i) => [id, (i ? 'Draw EXACTLY the same chair as in the reference picture (identical shape, proportions, colours, cushion, base). ' : '') + v + CHAIR + CHAIR_RULES]);

// ROUND=7: three fluffy/mystical variants of the upright crescent chair, front 3/4 only; round4/s4_34.webp = shape reference only.
const BIG = 'Front three-quarter view from the opening side, camera level. Use the reference picture for the SHAPE only (an upright crescent moon standing on its edge with its opening to the right, a seat inside the curve), but make it MUCH BIGGER and chunkier: a giant, very thick moon cushion tall enough to read as a room-sized seat, with plush cloud-like fluffy upholstery (puffy quilted bouncy fabric, soft pillowy edges, visible soft creases), cute rounded tips, and a deep inviting seat nest inside the curve with one big fluffy cushion. A tiny ordinary round cushion beside it shows the scale. Mystical touches done WITHOUT glow: a few tiny flat stars and small flat crescent and star charms, dry-brush painted flat shading, a few tiny flat white brush-dab sparkles. Hand-painted watercolour and flat look with a thin warm brown ink outline. NO face on the moon. ';
const BIG_RULES = 'Isolated on a plain flat light cream-white background so it can be cut out, only a soft flat grey ground shadow. ONLY the chair: no people, no characters, no table, no scene, no text, no glow, no bloom, no blur. ';
const SHOTS7 = [
  ['s5a', 'Colours: cream-white body and a pale lavender big seat cushion. '],
  ['s5b', 'Colours: cream-white body with pale blue accents, a cream seat cushion, and a few small star charms hanging from the two tips on thin strings. '],
  ['s5c', 'Colours: cream-gold body with soft pink accents and a soft pink seat cushion. '],
].map(([id, c]) => [id, BIG + c + BIG_RULES]);

// ROUND=8: six clearly different concepts (tilted / hammock / bed), NO reference images, random seeds.
const COM = 'A giant, soft, plush, fluffy (mokomoko fuwafuwa) stuffed-toy-like pastel crescent-moon-shaped piece of furniture for ONE person, cute and mystical, made of puffy quilted pillow-like fabric with soft pillowy edges and visible soft creases, hand-painted watercolour and flat look with a thin warm brown ink outline, a few tiny flat stars and small flat charms. Single full front three-quarter view. NO face on the moon. ';
const COM_RULES = 'Isolated on a plain flat light cream-white background so it can be cut out, only a soft flat grey ground shadow. ONLY the furniture: no people, no characters, no table, no scene, no text, no glow, no bloom, no blur. ';
const TILT = 'It is a plush crescent moon TILTED BACK about 35 degrees like a reclining lounge chair, the open curve facing up and forward as a cosy leaning-back seat, the body made of puffy quilted pillow material. ';
const HAM = 'It is a crescent-shaped HAMMOCK slung between two soft posts made of small plush clouds (or held by soft ropes at both tips), the padded body sags softly in the middle like a real hammock, plush padded. ';
const BED = 'It is a crescent-moon-shaped DAYBED / BED: a wide low crescent mattress with a big plush pillow and a quilted blanket draped over it, and a rounded fluffy headboard in the shape of a crescent moon. ';
const SHOTS8 = [
  ['t1', TILT + 'Colours: cream and pale lavender. '], ['t2', TILT + 'Colours: cream and pale blue. '],
  ['h1', HAM + 'Colours: pale lavender and cream. '], ['h2', HAM + 'Colours: pale pink and cream. '],
  ['b1', BED + 'Colours: cream and pale blue. '], ['b2', BED + 'Colours: cream and pink. '],
].map(([id, v]) => [id, v + COM + COM_RULES]);

// ROUND=9: smooth firm cream outer shell (ref 1 = round5/s5a) + deep quilted fluffy lavender-cream inner seat (ref 2 = round6/t1); LARGE reclined lounger. Output sofa/round7.
const MIX = 'Draw ONE large piece of crescent-moon furniture. Combine the two reference pictures: the OUTER body is a smooth, firm, NOT puffy cream-white crescent shell exactly like the FIRST reference picture (with the small hanging crescent and star charms); the INNER seat is deep, quilted, pillowy, fluffy lavender-and-cream upholstery with puffy channels exactly like the SECOND reference picture. It must read as a LARGE sofa / lounger for lying back and looking diagonally UP: two-person length, deep and wide, the seat strongly reclined about 45 to 60 degrees back with the head end higher, NOT a small upright chair. Scale cues: one small plush cushion and one tiny round side stool with a small box on it next to it. Hand-painted watercolour and flat look with a thin warm brown ink outline, tiny flat white brush-dab sparkles. NO face on the moon. ';
const MIX_RULES = 'Isolated on a plain flat light cream-white background so it can be cut out, only a soft flat grey ground shadow. No people, no characters, no scene, no text, no glow, no bloom, no blur. ';
const SHOTS9 = [
  ['m1', 'Variant 1: the crescent shell tilted back as a lounger, side-front three-quarter view. '],
  ['m2', 'Variant 2: the same, but the quilted seat is more hammock-like, sagging softly and suspended inside the smooth shell. Side-front three-quarter view. '],
  ['m3', 'Variant 3: a wider daybed-like version where the smooth crescent shell is a crescent headboard and back wrapping around the wide quilted seat. Side-front three-quarter view. '],
].map(([id, v]) => [id, MIX + v + MIX_RULES]);

// ROUND=10: Nano Banana 2 (google:4@3, repo cost table: ~10.9 yen/img), words only, random seeds, 1344x768. Output sofa/round8.
const BED10 = 'A large crescent-moon-shaped BED-SOFA for TWO people to lie on side by side, stretched out, with heads and shoulders raised so that they look diagonally UP at about 45 degrees (not 90 degrees sideways, not upright like a chair). It is a wide, deep, long daybed-sofa, about 2.5 metres long and 1.8 metres deep, shaped like a thick crescent moon lying on its back like a cradle or a boat: the sofa body is the crescent, the sloped back is the thick inner wall of the crescent rising at about 45 degrees at the head end, the foot end low. The outer shell is smooth, firm, cream-white (NOT puffy outside) with a few small hanging flat star and crescent charms. The inside lying surface is a deep quilted, puffy, fluffy plush lavender-and-cream mattress with two big plush pillows at the head end and a soft folded blanket. Mystical, cute, hand-painted watercolour and flat look like a storybook, thin warm brown ink outline, a few tiny flat white brush-dab sparkles. NO plinth, no base. A tiny round side stool with a small box on it stands next to it for scale. ';
const BED10_RULES = 'NO people drawn. Isolated on a plain flat light cream-white background so it can be cut out, only a soft flat grey ground shadow. No glow, no bloom, no blur, no text, no face on the moon. ';
const SHOTS10 = [
  ['n1', 'Pattern 1: the crescent cradle-boat daybed seen from the side-front three-quarter view. '],
  ['n2', 'Pattern 2: a more hammock-like, softly sagging mattress suspended in a wide smooth crescent frame, three-quarter view. '],
  ['n3', 'Pattern 3: a bed-like design with a crescent headboard that wraps around, the mattress in front; a high three-quarter view from above so the lying surface and the slope are visible. '],
].map(([id, v]) => [id, BED10 + v + BED10_RULES]);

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

// ROUND=10 (multi-model): the same 3 patterns on 3 Runware models, 1024x1024, words only, random seeds. Output <OUT>/<short>/.
if (R10) {
  const MODELS = [
    { short: 'nano-banana-2', id: 'google:4@3', est: 12, extra: {} },
    { short: 'seedream-5-pro', id: 'bytedance:seedream@5.0-pro', est: 9, extra: {} },
    { short: 'gpt-image-2-5', id: 'openai:gpt-image@2.5-sunburst', est: 12, extra: { settings: { quality: 'high' } } },
  ];
  const costs = [];
  for (const m of MODELS) {
    mkdirSync(`${OUT}/${m.short}`, { recursive: true });
    let est = m.est;
    for (const [id, scene] of SHOTS10) {
      if (spent + est > CAP) { log(`${m.short}/${id}: skipped, cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)})`); continue; }
      try {
        const taskUUID = randomUUID();
        const j = await api([{ taskType: 'imageInference', taskUUID, model: m.id, positivePrompt: scene, width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, ...m.extra }]);
        let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
        if (!d) d = await waitFor(taskUUID);
        const yen = (d.cost ?? est / YEN) * YEN; spent += yen; est = Math.max(est, yen);
        const buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
        let q = 82, out;
        do { out = await sharp(buf).resize(1024, 1024, { fit: 'inside' }).webp({ quality: q }).toBuffer(); q -= 8; } while (out.length > 290_000 && q > 30);
        writeFileSync(`${OUT}/${m.short}/${id}.webp`, out);
        costs.push({ model: m.short, id: m.id, pic: id, yen: +yen.toFixed(2) });
        log(`${m.short}/${id}: ok ¥${yen.toFixed(2)} (total ¥${spent.toFixed(1)})`);
      } catch (e) { log(`${m.short}/${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 900)}`); }
    }
  }
  const T = 384, rows = [];
  for (const [r, m] of MODELS.entries()) {
    const mine = SHOTS10.map(([id]) => `${OUT}/${m.short}/${id}.webp`).filter((f) => existsSync(f));
    if (!mine.length) continue;
    const ts = await Promise.all(mine.map(async (f, k) => ({ input: await sharp(f).resize(T, T, { fit: 'cover' }).toBuffer(), left: k * T, top: 0 })));
    await sharp({ create: { width: T * 3, height: T, channels: 3, background: '#fff' } }).composite(ts).webp({ quality: 80 }).toFile(`${OUT}/${m.short}/sheet.webp`);
    rows.push({ input: await sharp(`${OUT}/${m.short}/sheet.webp`).toBuffer(), left: 0, top: r * T });
  }
  if (rows.length) await sharp({ create: { width: T * 3, height: T * MODELS.length, channels: 3, background: '#fff' } }).composite(rows).webp({ quality: 80 }).toFile(`${OUT}/sheet.webp`);
  writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +spent.toFixed(2), costs }, null, 1));
  log(`run done: ¥${spent.toFixed(1)}`);
  process.exit(0);
}

const done = [];
let ANCHOR = null;
const COLS = process.env.ROUND === '2' ? 3 : 3;
for (const [id, scene] of (process.env.ROUND === '10' ? [] : process.env.ROUND === '9' ? SHOTS9 : process.env.ROUND === '8' ? SHOTS8 : process.env.ROUND === '7' ? SHOTS7 : process.env.ROUND === '6' ? SHOTS6 : process.env.ROUND === '5' ? SHOTS5 : process.env.ROUND === '4' ? SHOTS4 : process.env.ROUND === '3' ? SHOTS3 : process.env.ROUND === '2' ? SHOTS2 : SHOTS)) {
  if (spent + EST > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}), stopping`); break; }
  try {
    let buf;
    if (DRY) buf = await sharp({ create: { width: W, height: H, channels: 3, background: '#445' } }).png().toBuffer();
    else {
      const taskUUID = randomUUID();
      const j = await api([{ taskType: 'imageInference', taskUUID, model: MODEL, positivePrompt: `${scene} ${STYLE}`, width: SQ ? 1024 : W, height: SQ ? 1024 : H, ...(SQ && process.env.ROUND !== '8' ? { seed: 20261220 } : {}), ...(ANCHOR ? { inputs: { referenceImages: [`data:image/jpeg;base64,${ANCHOR.toString('base64')}`] } } : {}), ...(REF9 ? { inputs: { referenceImages: REF9 } } : {}), ...(REF7 ? { inputs: { referenceImages: [REF7] } } : {}), ...(REFS ? { inputs: { referenceImages: REFS } } : {}), ...(REF ? { inputs: { referenceImages: [`data:image/webp;base64,${REF.toString('base64')}`] } } : {}), numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true }]);
      let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
      if (!d) d = await waitFor(taskUUID);
      const yen = (d.cost ?? EST / YEN) * YEN; spent += yen; if (R10) EST = Math.max(EST, yen);
      buf = Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
      log(`${id}: ok ¥${yen.toFixed(2)} (total ¥${spent.toFixed(1)})`);
    }
    if (process.env.ROUND === '6' && id === 's4_34') ANCHOR = await sharp(buf).resize(1024, 1024, { fit: 'inside' }).jpeg({ quality: 90 }).toBuffer();
    let q = 82, out;
    do { out = await sharp(buf).resize(SQ ? 1024 : W, SQ ? 1024 : H, { fit: 'inside' }).webp({ quality: q }).toBuffer(); q -= 8; } while (out.length > 290_000 && q > 30);
    writeFileSync(`${OUT}/${id}.webp`, out); done.push(id);
  } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 250)}`); }
}
if (false) {
  const tiles = await Promise.all(['n1', 'n2', 'n3'].map(async (i, k) => ({ input: await sharp(`${OUT}/${i}.webp`).resize(672, 384, { fit: 'cover' }).toBuffer(), left: (k % 2) * 672, top: Math.floor(k / 2) * 384 })));
  await sharp({ create: { width: 1344, height: 768, channels: 3, background: '#fff' } }).composite(tiles).webp({ quality: 80 }).toFile(`${OUT}/sheet.webp`);
} else if (process.env.ROUND === '9') {
  const tiles = await Promise.all(['m1', 'm2', 'm3'].map(async (i, k) => ({ input: await sharp(`${OUT}/${i}.webp`).resize(448, 448, { fit: 'cover' }).toBuffer(), left: k * 448, top: 0 })));
  await sharp({ create: { width: 1344, height: 448, channels: 3, background: '#fff' } }).composite(tiles).webp({ quality: 80 }).toFile(`${OUT}/sheet.webp`);
} else if (process.env.ROUND === '8') {
  const tiles = await Promise.all(['t1', 't2', 'h1', 'h2', 'b1', 'b2'].map(async (i, k) => ({ input: await sharp(`${OUT}/${i}.webp`).resize(448, 448, { fit: 'cover' }).toBuffer(), left: (k % 3) * 448, top: Math.floor(k / 3) * 448 })));
  await sharp({ create: { width: 1344, height: 896, channels: 3, background: '#fff' } }).composite(tiles).webp({ quality: 80 }).toFile(`${OUT}/sheet.webp`);
} else if (process.env.ROUND === '7') {
  const tiles = await Promise.all(['s5a', 's5b', 's5c'].map(async (i, k) => ({ input: await sharp(`${OUT}/${i}.webp`).resize(448, 448, { fit: 'cover' }).toBuffer(), left: k * 448, top: 0 })));
  await sharp({ create: { width: 1344, height: 448, channels: 3, background: '#fff' } }).composite(tiles).webp({ quality: 80 }).toFile(`${OUT}/sheet.webp`);
} else if (process.env.ROUND === '6') {
  const files = ['s4side', 's4front', 's4_34', 's4back'].map((i) => `${OUT}/${i}.webp`);
  const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(384, 384, { fit: 'cover' }).toBuffer(), left: i * 384, top: 0 })));
  await sharp({ create: { width: 1536, height: 384, channels: 3, background: '#fff' } }).composite(tiles).webp({ quality: 80 }).toFile(`${OUT}/sheet.webp`);
} else if (process.env.ROUND === '5') {
  const files = [`${OUT}/s3side.webp`, `${OUT}/s3front.webp`, 'design/concepts/moon/sofa/round2/s2back.webp', 'design/concepts/moon/sofa/round2/sofa3.webp'];
  const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(384, 384, { fit: 'cover' }).toBuffer(), left: i * 384, top: 0 })));
  await sharp({ create: { width: 1536, height: 384, channels: 3, background: '#fff' } }).composite(tiles).webp({ quality: 80 }).toFile(`${OUT}/sheet.webp`);
} else if (REF) { copyFileSync('design/concepts/moon/sofa/sofa3.webp', `${OUT}/sofa3.webp`); done.push('sofa3'); }
if (done.length && !['5', '6', '7', '8', '9', '10'].includes(process.env.ROUND)) {
  const tw = SQ ? 384 : 448, th = SQ ? 384 : 256;
  const tiles = await Promise.all(done.map(async (id, i) => ({ input: await sharp(`${OUT}/${id}.webp`).resize(tw, th, { fit: 'cover' }).toBuffer(), left: (i % (SQ ? 4 : 3)) * tw, top: Math.floor(i / (SQ ? 4 : 3)) * th })));
  await sharp({ create: { width: tw * (SQ ? 4 : 3), height: SQ ? th : th * 2, channels: 3, background: '#fff' } }).composite(tiles).webp({ quality: 80 }).toFile(`${OUT}/sheet.webp`);
}
writeFileSync(`${OUT}/spent.json`, JSON.stringify({ yen: +spent.toFixed(2), done }));
log(`run done: ¥${spent.toFixed(1)}`);
