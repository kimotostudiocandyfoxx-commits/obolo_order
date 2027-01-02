// Profile screen art concepts (fictional, concept only). Runware only; key from env RUNWARE_API_KEY (GitHub secret), never printed.
//   node scripts/profileart/make.mjs <out dir>   env: TASK=mirror|dir, MAX_YEN (hard cap), DRY=1 (no API calls, estimates only), M3D_TOOLS (sharp)
//   mirror: 5 round-mirror designs, openai:gpt-image@2.5-sunburst (high, 1024) + RemBG cut (runware:109@1)
//   dir:    3 style directions x 3 animals (cat, sheep, tiger), FLUX.2 klein 4B (runware:400@4)
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!KEY && !DRY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const OUT = process.argv[2];
const TASK = process.env.TASK || 'mirror';
mkdirSync(OUT, { recursive: true });
const CAP = Number(process.env.MAX_YEN || 40);
const YEN = 155;
let spent = 0;
const costs = [];
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };

const STYLE = 'Painted in the OBOLO storybook look: soft watercolour and gouache, flat colour shapes with dry-brush edges, thin warm brown ink outlines, gentle paper grain, soft cream and indigo palette, calm and gentle but not childish. ';
const HARD = 'NO glow, NO bloom, NO lens flare, NO blur, NO neon, no text, no letters, no people, no faces, no emoji, no watermark. ';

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
const run = async (task) => {
  const taskUUID = randomUUID();
  const j = await api([{ ...task, taskUUID, outputType: 'URL', outputFormat: 'PNG', includeCost: true }]);
  let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
  if (!d) d = await waitFor(taskUUID);
  const yen = (d.cost ?? 0) * YEN;
  return { d, yen, buf: Buffer.from(await (await fetch(d.imageURL, { signal: AbortSignal.timeout(120_000) })).arrayBuffer()) };
};
const uri = (b) => `data:image/jpeg;base64,${b.toString('base64')}`;

// contact sheet: items [{file, label}], cols; labels are plain ASCII drawn with SVG
const sheet = async (items, cols, T, outFile, bg) => {
  const rows = Math.ceil(items.length / cols), LH = 28;
  const comps = [];
  for (const [i, it] of items.entries()) {
    const x = (i % cols) * T, y = Math.floor(i / cols) * (T + LH);
    comps.push({ input: await sharp(it.file).resize(T, T, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer(), left: x, top: y });
    comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${LH}"><text x="8" y="19" font-family="DejaVu Sans, Arial, sans-serif" font-size="15" fill="#3b2f2a">${it.label}</text></svg>`), left: x, top: y + T });
  }
  await sharp({ create: { width: T * cols, height: (T + LH) * rows, channels: 3, background: bg } }).composite(comps).webp({ quality: 85 }).toFile(outFile);
};

if (TASK === 'gate') { await import('./gate.mjs'); process.exit(0); } // gate-front showpiece assets: scripts/profileart/gate.mjs + gate-jobs.json (ANIMALS = job ids)
if (TASK === 'saturn') { await import('./saturn.mjs'); process.exit(0); } // SATURN concept images (6): scripts/profileart/saturn.mjs + saturn-jobs.json (ANIMALS = job ids required, ledger spent-saturn.json, total cap 80, needs "approved": true)
if (TASK === 'venus') { await import('./venus.mjs'); process.exit(0); } // VENUS world concept images: scripts/profileart/venus.mjs + venus-jobs.json (ANIMALS = job ids required, ledger spent-venus.json, total cap 200, needs "approved": true)
if (TASK === 'pluto') { await import('./pluto.mjs'); process.exit(0); } // PLUTO concept images + Tripo: scripts/profileart/pluto.mjs + pluto-jobs.json (ANIMALS = job ids required, ledger spent-pluto.json, total cap 600, needs "approved": true, hold:true jobs only when named)
if (TASK === 'neptune') { await import('./neptune.mjs'); process.exit(0); } // NEPTUNE concept images + Tripo: scripts/profileart/neptune.mjs + neptune-jobs.json (ANIMALS = job ids required, ledger spent-neptune.json, total cap 600)
if (TASK === 'mars') { await import('./mars.mjs'); process.exit(0); } // MARS concept images: scripts/profileart/mars.mjs + mars-jobs.json (ANIMALS = job ids required)
if (TASK === 'mercury') { await import('./mercury.mjs'); process.exit(0); } // MERCURY concept images: scripts/profileart/mercury.mjs + mercury-jobs.json (ANIMALS = job ids required)
if (TASK === 'uranus') { await import('./uranus.mjs'); process.exit(0); } // URANUS concept images: scripts/profileart/uranus.mjs + uranus-jobs.json (ANIMALS = job ids required)
if (TASK === 'a3d') { await import('./a3d.mjs'); process.exit(0); } // Phase C animal 3D: scripts/profileart/a3d.mjs + a3d-jobs.json (ANIMALS = job ids, ledger spent-a3d.json, total cap 800)
if (TASK === 'h3d') { await import('./h3d.mjs'); process.exit(0); } // HUMAN 3D spike: scripts/profileart/h3d.mjs + h3d-jobs.json (ANIMALS = job ids required, ledger spent-h3d.json, hard cap 150, needs "approved": true)
if (TASK === 'human') { await import('./human.mjs'); process.exit(0); } // EXPERIMENT profile look on synthetic people: scripts/profileart/human.mjs + human-jobs.json (ANIMALS = job ids, STAGE=1|2|3, ledger spent-human.json, needs "approved": true)
if (TASK === 'hparts') { await import('./hparts.mjs'); process.exit(0); } // E1 human PARTS maker experiment: scripts/profileart/hparts.mjs + hparts-jobs.json (ANIMALS = job ids required, ledger spent-hparts.json, total cap 100, needs "approved": true)

if (TASK === 'mirror') {
  const EST = 8.6; // yen per mirror: GPT image high 1024 about 8.3 + RemBG cut about 0.1-0.3 (earlier runs)
  const BASE = 'A single cute floating ROUND MAGIC MIRROR drawn as a flat game-asset illustration, front view, facing the viewer, centred, with a small margin. The glass area is a large clean round EMPTY flat surface in uniform pale pearl-lilac (one flat colour, with only one small diagonal white highlight stroke), clearly empty, it shows NO reflection, NO face, NO scene, NO pattern, because a live camera picture will be placed there later. The glass takes about 70 percent of the diameter. The rim has a faint holographic edge made of thin flat pastel iridescent bands (pale pink, pale blue, pale mint, lilac) and ONE tiny four-point flat white sparkle star near the rim. No stand, no base, no table, no hands, nothing it rests on: it floats. Secret-society storybook feel, cosy and gentle, like a cute item from a space-themed life sim, not childish. Isolated on a plain flat pure white background with no shadow. ';
  const SHOTS = [
    ['mirror1', 'Design 1, a hand-mirror: a round frame in cream and pale gold with a gently scalloped petal edge and a short slim curved handle at the bottom, a small crescent-moon charm at the top of the frame. '],
    ['mirror2', 'Design 2, a free-floating magic mirror: a thick soft pale-lavender ring frame with a small crescent moon ornament at the top and tiny star studs around the ring, no handle. '],
    ['mirror3', 'Design 3, a cloud mirror: the frame is made of small puffy cream cloud shapes with indigo shading, circling the glass, no handle. '],
    ['mirror4', 'Design 4, a shell mirror: a round cream-gold frame with a small scallop shell ornament at the top (a secret-society summoning-pad motif), small indigo gem beads on the frame, no handle. '],
    ['mirror5', 'Design 5, a slim ring mirror: a thin elegant warm-gold ring with tiny moon-phase beads (new moon to full moon) placed around it, an extra thin holographic outer ring floating slightly apart from the frame, no handle. '],
  ];
  const tries = [];
  for (const [id, scene] of SHOTS) {
    if (spent + EST > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${EST}), stopping`); break; }
    if (DRY) { log(`${id}: DRY estimate ¥${EST}`); spent += EST; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: STYLE + BASE + scene + HARD, width: 1024, height: 1024, numberResults: 1, settings: { quality: 'high' } });
      spent += g.yen;
      const jpg = await sharp(g.buf).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer();
      let c;
      try { c = await run({ taskType: 'removeBackground', model: 'runware:109@1', inputImage: uri(jpg) }); spent += c.yen; }
      catch (e) { log(`${id}: cut error ${String(e).replace(KEY, '***').slice(0, 300)}`); c = null; }
      const final = c ? c.buf : g.buf;
      const out = await sharp(final).resize(1024, 1024, { fit: 'inside' }).webp({ quality: 88, alphaQuality: 95 }).toBuffer();
      writeFileSync(`${OUT}/${id}.webp`, out);
      tries.push({ file: `${OUT}/${id}.webp`, label: id });
      costs.push({ id, gen_yen: +g.yen.toFixed(3), cut_yen: +(c?.yen ?? 0).toFixed(3), kb: Math.round(out.length / 1024) });
      log(`${id}: ok gen ¥${g.yen.toFixed(2)} cut ¥${(c?.yen ?? 0).toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 400)}`); }
  }
  if (tries.length) await sheet(tries, 3, 400, `${OUT}/sheet-mirror.webp`, '#b9b2cf');
}

if (TASK === 'dir') {
  const EST = 0.4; // yen per image (FLUX.2 klein 4B, earlier lab runs 0.2-0.4)
  const ANIMALS = [
    ['cat', 'a cat with pointed triangular ears and small whiskers, soft cream and grey fur with gentle stripes'],
    ['sheep', 'a sheep with a fluffy curly cream wool body and two big curly horns curling around its ears, a small dark-brown face'],
    ['tiger', 'a tiger with orange fur, dark brown stripes, small round ears with cream inner ears and a cream muzzle'],
  ];
  const DIRS = [
    ['plush', 'A stuffed plush toy: soft velvety fabric with visible gentle seams and stitching, slightly squashed puffy shape, tiny embroidered black bead eyes and a small embroidered nose, a toy sitting on a shelf. '],
    ['felt', 'A soft felt craft figure: needle-felted wool, matte fuzzy felt texture with stitched details, simple rounded shapes, flat embroidered eyes, handmade and cosy. '],
    ['storybook', 'A painted storybook mascot: a round, simple, soft-shaded character illustration with big clear shapes, a gentle small smile, thin warm brown ink outline, gouache look, like a character from a picture book for grown-ups. '],
  ];
  const BASE = 'Front-facing bust portrait (head and shoulders) of the animal, centred, symmetrical, big readable animal ears, cute but not childish, soft cream and indigo palette, plain flat pale cream background, no text, no frame, no people. ';
  const items = [];
  for (const [d, dtxt] of DIRS) for (const [a, atxt] of ANIMALS) {
    const id = `${d}-${a}`;
    if (spent + EST > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}), stopping`); continue; }
    if (DRY) { log(`${id}: DRY estimate ¥${EST}`); spent += EST; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'runware:400@4', positivePrompt: `${dtxt}${BASE}The animal is ${atxt}. ${STYLE}`, width: 768, height: 768, numberResults: 1 });
      spent += g.yen;
      const out = await sharp(g.buf).resize(768, 768, { fit: 'inside' }).webp({ quality: 82 }).toBuffer();
      writeFileSync(`${OUT}/dir-${id}.webp`, out);
      items.push({ file: `${OUT}/dir-${id}.webp`, label: id });
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`${id}: ok ¥${g.yen.toFixed(3)} (total ¥${spent.toFixed(2)})`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 400)}`); }
  }
  if (items.length) await sheet(items, 3, 400, `${OUT}/sheet-directions.webp`, '#f1e8d6');
}

if (TASK === 'mirror2') {
  const EST = 8.6;
  const BASE = 'A single cute floating ROUND MAGIC MIRROR drawn as a flat game-asset illustration, front view, centred, with a small margin. The frame is a thick ring made of many soft, billowing, puffy cotton-cloud shapes (fluffy cumulus puffs of different sizes, overlapping, like whipped cream or cotton wool), very fluffy and fuzzy-soft, bubbly outer silhouette but the overall shape stays a neat ROUND circle. The clouds are tinted in a gentle pastel colour with soft shading in a slightly deeper shade of the same tint and a faint iridescent pearly sheen (pale pink, blue, mint highlights) on the puffs. The glass area is a large clean round EMPTY flat surface in one uniform pale pearl colour (a very light tint of the same hue) with only one small diagonal white highlight stroke: it shows NO reflection, NO face, NO scene, because a live camera picture will be placed there later. The glass takes about 60 percent of the diameter. One tiny four-point flat white sparkle star near the rim. No stand, no handle, no hands, nothing it rests on: it floats. Cosy gentle storybook feel like a cute item from a space-themed life sim, not childish. Isolated on a plain flat pure white background with no shadow. ';
  const SHOTS = [
    ['cloud1', 'Tint: soft lavender clouds, big puffs of two sizes, a few tiny stars between the puffs. '],
    ['cloud2', 'Tint: baby blue clouds, a smooth wavy cumulus rim with many medium puffs and tiny white star dots. '],
    ['cloud3', 'Tint: pale pink clouds, very big round fat puffs, only about ten puffs around the ring. '],
    ['cloud4', 'Tint: soft mint green clouds, small and many dense puffs like popcorn or cotton balls, a tiny crescent moon charm tucked in the top puffs. '],
    ['cloud5', 'Tint: warm pale peach clouds, mixed puffs with two small cloud wisps swirling at the sides, tiny gold star dots. '],
  ];
  const tries = [];
  for (const [id, scene] of SHOTS) {
    if (spent + EST > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${EST}), stopping`); break; }
    if (DRY) { log(`${id}: DRY estimate ¥${EST}`); spent += EST; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: STYLE + BASE + scene + HARD, width: 1024, height: 1024, numberResults: 1, settings: { quality: 'high' } });
      spent += g.yen;
      const jpg = await sharp(g.buf).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer();
      let c;
      try { c = await run({ taskType: 'removeBackground', model: 'runware:109@1', inputImage: uri(jpg) }); spent += c.yen; }
      catch (e) { log(`${id}: cut error ${String(e).replace(KEY, '***').slice(0, 300)}`); c = null; }
      const out = await sharp(c ? c.buf : g.buf).resize(1024, 1024, { fit: 'inside' }).webp({ quality: 88, alphaQuality: 95 }).toBuffer();
      writeFileSync(`${OUT}/${id}.webp`, out);
      tries.push({ file: `${OUT}/${id}.webp`, label: id });
      costs.push({ id, gen_yen: +g.yen.toFixed(3), cut_yen: +(c?.yen ?? 0).toFixed(3), kb: Math.round(out.length / 1024) });
      log(`${id}: ok gen ¥${g.yen.toFixed(2)} cut ¥${(c?.yen ?? 0).toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 400)}`); }
  }
  if (tries.length) await sheet(tries, 3, 400, `${OUT}/sheet-mirror2.webp`, '#b9b2cf');
}

if (TASK === 'dir2') {
  const EST = 0.4;
  const ANIMALS = [
    ['cat', 'a cat with a big round head, two pointed triangular ears with pink inside, tiny whiskers, soft grey tabby stripes on a cream face'],
    ['sheep', 'a sheep with a big round fluffy cream wool head, two big curly horns, a small round dark-brown face and floppy ears'],
    ['tiger', 'a tiger with a big round orange head, bold dark-brown stripes, small round ears with cream inside, a cream muzzle'],
  ];
  const DIRS = [
    ['superdeform', 'Super-deformed chibi mascot illustration: a huge round head bust (head about three times wider than the tiny body, or just the head with tiny paws), very simple shapes, BIG round shiny glossy eyes with white highlights, a tiny nose and tiny smile, THICK soft warm-brown outline, flat colour with soft cel shading, cute and clean, like a polished game mascot icon. Not a toy, not a photo, a 2D illustration. '],
    ['sticker', 'Cute flat sticker illustration: a simple round chibi animal head bust with big glossy eyes, thick smooth outline, flat colours with minimal shading, and a thick white sticker border outline around the whole figure with a faint drop shadow, die-cut sticker look, like a messenger-app sticker. Not a toy, not a photo, a 2D illustration. '],
    ['pastelbaby', 'Soft pastel illustrated storybook baby look: a very round, very deformed baby-proportion animal bust, big round head, tiny shiny dot eyes set low with rosy blushing cheeks, soft pastel colours, gentle airbrushed shading, thin soft brown line, dreamy gentle watercolour illustration, 2D, not a toy, not a photo. '],
  ];
  const BASE = 'Front-facing, centred, symmetrical, big readable animal ears, plain flat pale cream background, no text, no frame, no floor, no shelf, no people. ';
  const items = [];
  for (const [d, dtxt] of DIRS) for (const [a, atxt] of ANIMALS) {
    const id = `${d}-${a}`;
    if (spent + EST > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}), stopping`); continue; }
    if (DRY) { log(`${id}: DRY estimate ¥${EST}`); spent += EST; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'runware:400@4', positivePrompt: `${dtxt}${BASE}The animal is ${atxt}. Soft cream, indigo and warm pastel palette.`, width: 768, height: 768, numberResults: 1 });
      spent += g.yen;
      const out = await sharp(g.buf).resize(768, 768, { fit: 'inside' }).webp({ quality: 82 }).toBuffer();
      writeFileSync(`${OUT}/dir2-${id}.webp`, out);
      items.push({ file: `${OUT}/dir2-${id}.webp`, label: id });
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`${id}: ok ¥${g.yen.toFixed(3)} (total ¥${spent.toFixed(2)})`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 400)}`); }
  }
  if (items.length) await sheet(items, 3, 400, `${OUT}/sheet-directions2.webp`, '#f1e8d6');
}

if (TASK === 'bati') {
  const EST = 0.6; // klein 4B with one reference image, a bit above plain
  const { readFileSync } = await import('node:fs');
  const refBuf = await sharp(process.env.BATI_REF || 'apps/web/public/lab/moon/bati-original.webp').flatten({ background: '#ffffff' }).resize(768, 768, { fit: 'inside', background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer();
  const ANIMALS = [
    ['cat', 'a CAT: pointed triangular cat ears, a small cat nose and a little cat "w" muzzle, short whiskers; its colours (variant-specific)'],
    ['sheep', 'a SHEEP: two curly ram horns, floppy sheep ears, a tuft of curly cream wool on top of the head, a small sheep muzzle'],
    ['tiger', 'a TIGER: small round tiger ears, bold dark stripes on the forehead and cheeks, a cream tiger muzzle with a small nose'],
  ];
  const COLORS = { cat: 'cream and orange cat patches', sheep: 'soft cream wool', tiger: 'orange fur with dark brown stripes' };
  const DIRS = [
    ['morph', 'Draw the character from the reference picture (a plump round pink fluffy blob creature with big dark shiny eyes, rosy cheeks and a tiny mouth) changing its look into the animal: it KEEPS its own pink fluffy body, pink fluffy fur and pink cheeks and its big dark eyes, but its face and mouth become animal-like and it gets the animal\'s ears and markings, tinted pink. Only the face and head area changes. '],
    ['fur', 'Draw the character from the reference picture (a plump round fluffy blob creature with big dark shiny eyes and rosy cheeks) with the SAME fluffy round shape and the same eyes and cheeks, but its fur is now coloured in the strong natural colours and markings of the animal instead of pink, with the animal\'s ears and muzzle. '],
    ['hood', 'Draw the character from the reference picture (a plump round pink fluffy blob creature with big dark shiny eyes, rosy cheeks and a tiny mouth) with its own pink face fully visible, wearing a soft animal-costume hood (kigurumi style) on its head: a fluffy hood in the animal\'s colours with the animal\'s ears and small markings. '],
  ];
  const BASE = 'Cute, deformed, 2D illustration, thick soft outline, soft shading, same painted look as the reference, head and upper body only, front-facing, centred, plain flat pure white background, no text, no floor, no shadow. ';
  const items = [{ file: process.env.BATI_REF || 'apps/web/public/lab/moon/bati-original.webp', label: 'reference-bati' }];
  for (const [d, dtxt] of DIRS) for (const [a, atxt] of ANIMALS) {
    const id = `${d}-${a}`;
    if (spent + EST > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}), stopping`); continue; }
    if (DRY) { log(`${id}: DRY estimate ¥${EST}`); spent += EST; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'runware:400@4', positivePrompt: `${dtxt}The animal is ${atxt.replace('(variant-specific)', COLORS[a])}. ${BASE}`, width: 768, height: 768, numberResults: 1, inputs: { referenceImages: [uri(refBuf)] } });
      spent += g.yen;
      const out = await sharp(g.buf).resize(768, 768, { fit: 'inside' }).webp({ quality: 82 }).toBuffer();
      writeFileSync(`${OUT}/bati-${id}.webp`, out);
      items.push({ file: `${OUT}/bati-${id}.webp`, label: id });
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`${id}: ok ¥${g.yen.toFixed(3)} (total ¥${spent.toFixed(2)})`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
  if (items.length > 1) await sheet(items, 4, 360, `${OUT}/sheet-bati.webp`, '#ffffff');
}

// ---- animal mirrors: the approved cloud mirror (cloud1.webp) + that animal's ears, glass at ONE fixed circle for all ----
const G = { cx: 512, cy: 620, r: 225 };      // output glass circle (px, 1024 canvas), identical for every animal
const G0 = { cx: 513, cy: 502, r: 274 };     // glass circle measured in cloud1.webp
const MIRRORS = {
  dog: ['warm beige and peach', 'two big soft FLOPPY dog ears made of the same fluffy cloud puffs, hanging down at the upper left and upper right of the ring, one ear with a slightly darker caramel cloud patch'],
  cat: ['soft lilac and cream', 'two small POINTED triangular cat ears made of fluffy cloud puffs at the top left and top right, with pale pink inner ears'],
  bear: ['soft caramel brown and cream', 'two small ROUND bear ears made of fluffy cloud puffs at the top left and top right, with lighter inner circles'],
  rabbit: ['soft pink', 'two LONG upright rabbit ears made of fluffy cloud puffs standing up from the top of the ring, slightly leaning outward, with pale pink inner ears'],
  sheep: ['cream and white wool', 'the ring is extra woolly curly cream wool puffs, two small CURLY ram horns (soft pale tan, spiral) at the upper left and upper right, and two small floppy sheep ears under them'],
  wolf: ['soft blue-grey', 'two tall POINTED wolf ears made of fluffy cloud puffs at the top left and top right, with pale grey inner ears and a few darker grey cloud tufts at the ring sides'],
  panda: ['white and cream', 'two clearly separate, clearly visible ROUND panda ears sticking out above the ring at the top left and top right, each ear a distinct round cloud puff with a thin black outline and a pale grey-cream inner circle (no black fill), the ring itself white and cream. The whole mirror including the ears and the bottom of the ring must fit fully inside the picture with a margin'],
  deer: ['soft honey-tan and cream', 'two large soft LEAF-SHAPED fawn deer ears made of fluffy cloud puffs, each a wide rounded leaf pointing up and outward at the top left and top right (like the big soft ears of a fawn), honey-tan on the outside with pale pink inner ears and a cream fluffy rim, plus a few tiny cream spots on the cloud ring only. NO antlers, NO horns, NO third ear: exactly two ears. The whole mirror including the ears and the bottom of the ring must fit fully inside the picture with a margin'],
  tiger: ['soft orange and cream', 'two round tiger ears made of fluffy cloud puffs at the top left and top right with cream inner ears and a faint darker stripe, plus a few faint soft brown stripes on the cloud ring only'],
};
const mirrorRef = async () => { // cloud1 moved to the target layout, glass painted flat magenta
  const k = G.r / G0.r, W = Math.round(1024 * k);
  const small = await sharp('design/concepts/moon/profile-art/cloud1.webp').resize(W, W).toBuffer();
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><circle cx="${G.cx}" cy="${G.cy}" r="${G.r}" fill="#ff00ff"/></svg>`);
  return sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#ffffff' } })
    .composite([{ input: small, left: Math.round(G.cx - G0.cx * k), top: Math.round(G.cy - G0.cy * k) }, { input: svg }]).flatten({ background: '#fff' }).jpeg({ quality: 92 }).toBuffer();
};
const magentaCircle = async (buf) => { // fit the flat magenta glass in a generated picture
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let n = 0, sx = 0, sy = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) { const i = (y * info.width + x) * 3; if (data[i] > 150 && data[i + 2] > 130 && data[i + 1] < Math.min(data[i], data[i + 2]) - 50) { n++; sx += x; sy += y; } }
  return n < 20000 ? null : { cx: sx / n, cy: sy / n, r: Math.sqrt(n / Math.PI), n };
};
const placeMirror = async (rawBuf, cutBuf) => { // move+scale so the glass circle sits exactly at G, then paste cloud1's own glass disc (opaque, clean)
  const c = await magentaCircle(rawBuf);
  if (!c) return null;
  const k = G.r / c.r, W = Math.round(1024 * k);
  const big = await sharp(cutBuf).resize(W, W).png().toBuffer();
  const OFF = 1200;
  const canvas = await sharp({ create: { width: 1024 + 2 * OFF, height: 1024 + 2 * OFF, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: big, left: OFF + Math.round(G.cx - c.cx * k), top: OFF + Math.round(G.cy - c.cy * k) }]).png().toBuffer();
  const base = await sharp(canvas).extract({ left: OFF, top: OFF, width: 1024, height: 1024 }).png().toBuffer();
  const d = 2 * (G.r + 2);
  const disc = await sharp('design/concepts/moon/profile-art/cloud1.webp').extract({ left: Math.round(G0.cx - G0.r - 2), top: Math.round(G0.cy - G0.r - 2), width: 2 * (G0.r + 2), height: 2 * (G0.r + 2) }).resize(d, d).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${d}" height="${d}"><circle cx="${d / 2}" cy="${d / 2}" r="${d / 2 - 0.5}" fill="#fff"/></svg>`), blend: 'dest-in' }]).png().toBuffer();
  const out = await sharp(base).composite([{ input: disc, left: G.cx - G.r - 2, top: G.cy - G.r - 2 }]).webp({ quality: 88, alphaQuality: 95 }).toBuffer();
  return { out, fit: c };
};
const earsPrompt = (id) => {
  const [tint, ears] = MIRRORS[id];
  return `Draw EXACTLY the same round cloud-puff magic mirror as in the reference picture: the same ring of soft billowing fluffy cotton-cloud puffs, the same size, the same round shape and the same flat bright magenta (#FF00FF) circle in the middle at exactly the same position and size (keep the magenta circle perfectly flat, round and unchanged, nothing painted in it). Change only: the cloud puffs are tinted ${tint}, with soft shading and a faint pearly iridescent sheen, and it has ${ears}. The ears sit on the outside of the ring (above the ring), in the empty white space at the top, and are part of the mirror. Only the EARS (and horns for the sheep) are added: do NOT draw any animal face, head, eyes or body. Markings only on the clouds, nothing on the magenta circle. The cloud ring must touch the magenta circle all around with no gap and no empty band between them. A few tiny flat white sparkle stars on the puffs. Plain flat pure white background, no shadow, no text, no face, no people, no hands, no stand. ${STYLE}${HARD}`;
};

if (TASK === 'ears-prev') { // cheap preview of the idea with the reference-capable klein model
  const EST = 0.4, ref = await mirrorRef(), items = [{ file: 'design/concepts/moon/profile-art/cloud1.webp', label: 'cloud1-approved' }];
  for (const id of ['cat', 'sheep', 'tiger']) {
    if (spent + EST > CAP) { log(`${id}: cap would be exceeded, stopping`); break; }
    if (DRY) { log(`${id}: DRY estimate ¥${EST}`); spent += EST; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'runware:400@4', positivePrompt: earsPrompt(id), width: 1024, height: 1024, numberResults: 1, inputs: { referenceImages: [`data:image/jpeg;base64,${ref.toString('base64')}`] } });
      spent += g.yen;
      writeFileSync(`${OUT}/earsprev-${id}.webp`, await sharp(g.buf).resize(1024, 1024).webp({ quality: 82 }).toBuffer());
      items.push({ file: `${OUT}/earsprev-${id}.webp`, label: id });
      log(`${id}: ok ¥${g.yen.toFixed(3)} (total ¥${spent.toFixed(2)})`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
  if (items.length > 1) await sheet(items, 4, 360, `${OUT}/sheet-earsprev.webp`, '#ffffff');
}

if (TASK === 'ears') { // final 8 (env ANIMALS=dog,cat,... to run a subset, e.g. a re-roll of failures)
  let est = 9.6;
  const ref = await mirrorRef(), ids = (process.env.ANIMALS || Object.keys(MIRRORS).join(',')).split(',');
  if (DRY) { const t = await placeMirror(ref, await sharp('design/concepts/moon/profile-art/cloud1.webp').png().toBuffer()); if (t) writeFileSync(`${OUT}/place-selftest.webp`, t.out); log(`selftest glass fit ${JSON.stringify(t?.fit)}`); }
  for (const id of ids) {
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: earsPrompt(id), width: 1024, height: 1024, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [`data:image/jpeg;base64,${ref.toString('base64')}`] } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const jpg = await sharp(g.buf).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer();
      const c = await run({ taskType: 'removeBackground', model: 'runware:109@1', inputImage: uri(jpg) }); spent += c.yen;
      const placed = await placeMirror(g.buf, c.buf);
      if (!placed) { log(`${id}: FAIL no magenta glass found (gen ¥${g.yen.toFixed(2)} cut ¥${c.yen.toFixed(2)})`); continue; }
      writeFileSync(`${OUT}/mirror-ears-${id}.webp`, placed.out);
      costs.push({ id, gen_yen: +g.yen.toFixed(3), cut_yen: +c.yen.toFixed(3), glass_fit: placed.fit, kb: Math.round(placed.out.length / 1024) });
      log(`${id}: ok gen ¥${g.yen.toFixed(2)} cut ¥${c.yen.toFixed(2)} glass(raw) cx ${placed.fit.cx.toFixed(0)} cy ${placed.fit.cy.toFixed(0)} r ${placed.fit.r.toFixed(0)} (total ¥${spent.toFixed(1)}) ${Math.round(placed.out.length / 1024)} KB`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
  const { existsSync } = await import('node:fs');
  const items = Object.keys(MIRRORS).filter((id) => existsSync(`${OUT}/mirror-ears-${id}.webp`)).map((id) => ({ file: `${OUT}/mirror-ears-${id}.webp`, label: id }));
  if (items.length) await sheet(items, 4, 360, `${OUT}/sheet-mirror-ears.webp`, '#b9b2cf');
}
if (TASK === 'temple') { // Temple on Earth: 4 portrait background directions (GPT image high, 1024x1536), no cut
  const EST = 12; // yen per image, portrait high (estimate; real cost is logged)
  const BASE = 'A portrait-format background painting for a phone app screen, a calm scene with NO characters. The lower third of the picture is a quiet, simple, open and uncluttered area (floor, grass or water in soft flat colour) where buttons will be placed later. In the middle of the picture there is a clear, empty, flat spot for a small central altar-desk, left free. The mood is a secret society hideout: warm, cosy, gentle, a little mysterious, NOT scary, NOT religious (no crosses, no real religious symbols, no torii, no statues of people), young and soft. ';
  const SHOTS = [
    ['temple1', 'Scene: a small round moonlit shrine-like stone temple with a soft rounded roof and a few steps, standing on a green grassy hill on Earth at dusk. We look up from the ground: a huge pale Moon fills the upper part of the sky with tiny stars, a few small distant planets visible. Gentle fireflies as tiny flat dots. Pale grass path leads to the open flat stone area in the middle. '],
    ['temple2', 'Scene: a hidden underground library-hall of the secret society, tall shelves of books curving along the walls, many small paper lanterns floating in the air in warm cream and pale pink, and a large round window high on the back wall showing a night sky with small colourful planets. Warm wooden floor and a soft round rug in the lower area, a flat round table spot in the middle. '],
    ['temple3', 'Scene: a rooftop tea-house observatory of the secret society at night, a small wooden pavilion with a rounded roof and open sides, a brass telescope pointing at the starry sky and a big Moon, strings of small paper charms and paper lanterns hanging from the beams, a low wooden tea table spot in the middle, a wooden deck floor and soft rooftop tiles in the lower area. '],
    ['temple4', 'Scene: a cave temple, a smooth soft-rounded cave opening with pale stone arches and a few small hanging lanterns, in the middle a still pool of water that reflects small colourful planets and stars from an opening in the cave ceiling, a flat stone platform in the middle, calm shallow water and flat stones in the lower area. '],
  ];
  const tries = [];
  for (const [id, scene] of SHOTS) {
    if (spent + EST > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}), stopping`); break; }
    if (DRY) { log(`${id}: DRY estimate ¥${EST}`); spent += EST; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: STYLE + BASE + scene + HARD, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' } });
      spent += g.yen;
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'inside' }).webp({ quality: 86 }).toBuffer();
      writeFileSync(`${OUT}/${id}.webp`, out);
      tries.push({ file: `${OUT}/${id}.webp`, label: id });
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 400)}`); }
  }
}

if (TASK === 'hq') { // Temple on Earth HQ: 4 portrait paintings re-made from the owner's old dark designs (reference images used for LAYOUT only). env HQ_IDS=exterior,gate,hall,monban to re-roll a subset
  const EST = 7.5; // yen per image, GPT image high portrait with reference (earlier temple run about 6.6)
  const { readFileSync } = await import('node:fs');
  const R = (f) => `data:image/jpeg;base64,${readFileSync(`scripts/profileart/ref-hq/${f}`).toString('base64')}`;
  const BASE = 'A portrait-format storybook background painting for a phone app screen. The reference image is ONLY a layout guide for the composition: repaint everything completely in a totally different mood. Ignore its black and gold colours, its darkness, glow, neon, metal and gothic look. The new painting is bright, daytime, soft, kind and cute, in cream, lavender, mint, soft pink, pale sky blue and a little pale gold, a calm and gentle fairy-tale world for young women and children, NOT dark, NOT gold-black, no glow, no bloom, no lens flare, no neon, no glossy mirror reflections, no crowds, no text. All key elements stay inside the middle 70 percent of the width. The lower third of the picture stays a quiet, simple, open area in soft flat colour where buttons will be placed later. ';
  const SHOTS = {
    exterior: { ref: 'aerial.jpg', scene: 'Scene (keep the reference layout): high three-quarter view of the secret society headquarters of Obolo Order standing ALONE in the middle of a vast endless green meadow under a soft pale blue sky with a few fluffy cream clouds. A huge rounded glass-crystal dome with pale lavender and mint glass panes and thin cream ribs is the main building. Around the dome a ring of tall slim friendly pastel towers with rounded pointed tops in cream, pink and lavender. At the BACK, on top of the dome area on a low round cream platform, stands a cute rounded pastel rocket (cream body, soft pink nose cone and fins, mint window) with a thin soft pale-gold ring standing behind it like a halo. In front of the dome is a small arched entrance gate with a tiny ringed-planet emblem, and a gentle path of pale stepping stones winds through the grass from the bottom of the picture up to the gate. Wildflowers and soft grass all around, distant low hills at the horizon. The lower third is just grass and the beginning of the path, empty. ' },
    gate: { ref: 'gate.jpg', scene: 'Scene (keep the reference layout): the view from the pale stone path in the grass looking straight at the entrance gate of the headquarters. A big friendly arch gate in cream stone with soft pastel trim and a small ringed-planet emblem at the top, on both sides tall slim towers with rounded tops in cream, pink and lavender softened into friendly shapes, flowering vines on them. Through the arch we see the rounded pastel glass dome glimmering in the distance. The path of pale stones leads from the bottom to the gate through a vast green meadow with wildflowers, soft sky with fluffy clouds. The upper part of the sky is clear and empty (a title will be placed there). The lower third is just grass and the path, empty. ' },
    hall: { ref: 'hall.jpg', scene: 'Scene (keep the reference layout): the interior of the crystal-dome headquarters seen from its entrance, symmetrical. A grand central hall with tall soft round pillars in cream and lavender, a high ceiling made of pale glass crystal panes letting in soft daylight, small paper-like lanterns in pale pink and cream along the sides, a soft round halo-ring emblem on the far wall. At the FAR END of the hall, on a low round cream platform with a few wide steps, stands a cute rounded pastel rocket (cream body, soft pink nose cone and fins, mint window), the centre of the picture. The floor is pale cream and lavender stone tiles, matte with only very soft faint reflections, no mirror glare. A low flat spot in the middle for a small desk is left free. The lower third is the plain pale floor, empty. ' },
    monban: { ref: 'monban.jpg', scene: 'Scene (keep the reference pose and framing): a cute gentle gatekeeper named Monban stands centred, facing us, in the hall of the headquarters (cream pillars, soft glass ceiling, soft halo ring behind him). He is SHORT and ROUND in the cute chibi proportions of a picture book, a plump little figure wearing a big soft hooded cloak in lavender with a cream trim, the hood is deep and the inside is a soft shadow in a deeper lavender with NO face, NO mouth, NO nose, only ONE single big friendly round eye emblem (a gentle cream and pale gold eye shape) on the hood. Small round mitten hands peek out of the wide sleeves. A small ringed-planet badge on the chest. Friendly and kind, not scary. The floor is pale and matte. The lower third is an empty plain pale floor where a dialogue box will be placed. ' },
  };
  const ids = (process.env.HQ_IDS || Object.keys(SHOTS).join(',')).split(',');
  const tries = [];
  for (const id of ids) {
    const sh = SHOTS[id]; if (!sh) { log(`${id}: unknown`); continue; }
    if (spent + EST > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}), stopping`); break; }
    if (DRY) { log(`${id}: DRY estimate ¥${EST}`); spent += EST; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: STYLE.replace('soft cream and indigo palette', 'soft pastel palette of cream, lavender, mint, pink and pale sky blue') + BASE + sh.scene + HARD.replace('no people, ', 'no crowds, ').replace('no faces, ', ''), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [R(sh.ref)] } });
      spent += g.yen;
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'inside' }).webp({ quality: 86 }).toBuffer();
      writeFileSync(`${OUT}/hq-${id}${process.env.HQ_SUFFIX || ''}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`hq-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`hq-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 400)}`); }
  }
}


// ---- animal-robe: 6 animal characters in the hooded society robe, full body 1024x1536 (env ANIMALS=fox,cat,.. for a re-roll subset) ----
if (TASK === 'animal') {
  const { readFileSync } = await import('node:fs');
  let est = 7.7;
  const R = 'scripts/profileart/refs/';
  const refIdea = readFileSync(R + 'ref-moon-fox.jpg'), refStyle = readFileSync(R + 'ref-member-chibi.jpg');
  const ROBE = 'The hooded robe is cut exactly like the one in the SECOND picture: a soft knee-length hooded robe open at the front with the hood resting down behind the head, wide short sleeves, a band of cream lattice-patterned trim along the hood edge, the front opening, the cuffs and the hem, a small round BLUE gem clasp at the collar with TWO short blue tassels hanging from it, and under it dark soft trousers and small brown boots (the boots fit the animal feet). ';
  const ANIMALS = {
    fox: ['a small WHITE FOX (a real animal, with a full white furry fox face, a pointed muzzle, a small black nose, tall pointed ears with sky-blue insides) with a big FLUFFY TAIL made of several fluffy white tails fanning out behind it (a nine-tail look) with soft orange-tipped ends, two small blue swirl markings on its cheeks and a small three-leaf blue mark on its forehead; this is the wise guide and keeper of the society', 'soft CORAL (warm salmon-red) with cream trim', 'It stands calmly and kindly, a small relaxed paw raised a little in greeting.'],
    cat: ['a CAT (a real animal with a full furry cat face, small pink nose, a little w-shaped muzzle, short whiskers, pointed triangular ears) with soft cream fur and grey-lavender tabby stripes on the head, and a long slim striped tail curling up behind it; a small round tabby mark on its forehead', 'soft LAVENDER (pale purple) with cream trim', 'It stands neatly with its paws together in front.'],
    rabbit: ['a WHITE RABBIT (a real animal with a full furry rabbit face, a tiny pink nose, a split upper lip, two very long upright ears with soft pink insides, one ear gently bent at the tip) with a small round fluffy cotton-ball tail peeking out behind; two small pink blush markings on its cheeks', 'soft SAKURA PINK with cream trim', 'It stands shyly with both paws held near its chest.'],
    bear: ['a BEAR CUB (a real animal with a full furry round bear face, a short rounded muzzle, a big dark nose, small round ears) with soft warm honey-brown fur and a cream muzzle patch, a tiny round tail; a small cream patch mark on its chest peeking from the robe', 'soft TAMAGO YELLOW (warm egg-yolk pastel yellow) with cream trim', 'It stands sturdily and cheerfully with a small paw waving.'],
    wolf: ['a WOLF PUP (a real animal with a full furry wolf face, a pointed grey muzzle, a black nose, tall pointed ears with pale insides, a fluffy white chest ruff) with soft blue-grey fur and pale cream face markings, and a fluffy bushy grey tail with a pale tip hanging behind; a small pale crescent mark on its forehead', 'soft SKY BLUE with cream trim', 'It stands bravely with its chest out and its paws at its sides.'],
    sheep: ['a SHEEP (a real animal with a soft cream-white woolly body, a small dark-brown-grey sheep face with a gentle muzzle, floppy sheep ears, and soft curly wool tufts on its head and cheeks and around the cuffs and hem peeking out) with two small curly pale-tan horns, and a small woolly tail; two soft pink blush spots on its cheeks', 'soft MINT GREEN with cream trim', 'It stands gently with its small hooves/paws together.'],
  };
  const prompt = (id) => {
    const [body, robe, pose] = ANIMALS[id];
    return `Draw ONE full-body character: ${body}. It is a real animal being standing upright on two legs, chibi proportions (about 3.5 heads tall: a big round head, a small body, short legs), with small hands/paws; it is NOT a human and NOT a person in a costume with animal ears, the whole head and body are the animal. ` +
      `The FIRST reference picture gives only the IDEA: a small standing white fox-like animal in a hooded robe with a blue gem clasp with tassels, round black sunglasses and blue swirl face markings: keep those ideas, but do NOT copy its dark black-ink manga look, its pose or the dark Moon background. ` +
      `The SECOND reference picture gives the PAINTING TOUCH and the robe cut: soft storybook gouache with flat colour shapes, dry-brush edges, gentle paper grain, a thin warm brown ink outline, a gentle pastel-and-cream palette, cute, kind and calm. ` +
      `It wears round dark sunglasses with a thin gold rim fully covering both eyes (the animal's own ears, muzzle and face markings stay visible around them). ` +
      `${ROBE}The robe colour is ${robe}. ${pose} Strictly front-facing, standing upright, the whole figure from the ears to the boots and the tail fits inside the picture with a small margin. ` +
      `Plain flat soft cream background (one flat warm cream colour, easy to cut out), no ground, no shadow, no props. NO glow, NO bloom, NO lens flare, NO blur, NO neon, no text, no letters, no emoji, no watermark, no humans, never a photograph or a 3D render. `;
  };
  const ids = (process.env.ANIMALS || Object.keys(ANIMALS).join(',')).split(',');
  for (const id of ids) {
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(id), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [uri(refIdea), uri(refStyle)] } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/animal-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
  if (DRY) writeFileSync(`${OUT}/prompt-fox.txt`, prompt('fox'));
}
// ---- hood: the same 6 animal characters with the HOOD UP (ears out through ear openings); refs = the existing animal image (identity) + the owner's moon fox (hood-up idea) ----
if (TASK === 'hood') {
  const { readFileSync } = await import('node:fs');
  let est = 8.9;
  const R = 'scripts/profileart/refs/';
  const refIdea = readFileSync(R + 'ref-moon-fox.jpg');
  const EARS = {
    fox: ['white fox', 'the two tall pointed white ears with sky-blue insides stand out through two ear openings in the hood', 'Keep its blue cheek swirls and the three-leaf blue forehead mark clearly visible on the face under the hood edge, and its big fluffy nine-tail fan with orange tips fully visible behind it with a clear margin on both sides of the picture. A small relaxed paw raised a little in greeting.'],
    cat: ['cat', 'the two pointed triangular ears with pink insides stand out through two ear openings in the hood', 'Keep its grey-lavender tabby stripes and the round tabby forehead mark clearly visible, and its long striped tail curling up behind it fully visible. Paws together in front.'],
    rabbit: ['white rabbit', 'the two VERY LONG upright pink-inside ears (one gently bent at the tip) stand tall out through two ear openings in the hood, fully inside the picture with a generous empty margin above the ear tips (leave at least 6 percent of the picture height free above them, so the figure is a little smaller than usual)', 'Keep its pink blush cheek marks clearly visible and the round fluffy cotton-ball tail peeking out behind. Both paws held near its chest.'],
    bear: ['bear cub', 'the two small round ears stand out through two ear openings in the hood', 'Keep its cream muzzle patch and a clear cream patch on its forehead and chest visible, and its tiny round tail visible behind. A small paw waving.'],
    wolf: ['wolf pup', 'the two tall pointed ears with pale insides stand out through two ear openings in the hood', 'Keep its pale crescent forehead mark and the pale cream face markings clearly visible, the fluffy white chest ruff, and its fluffy bushy grey tail with a pale tip hanging behind fully visible. Chest out, paws at its sides.'],
    sheep: ['sheep', 'the soft curly wool tuft is visible at the front edge of the hood around the face, the two small curly pale-tan horns come out through two openings in the hood, and the floppy ears hang out at the sides of the hood', 'Keep its two soft pink cheek blush spots clearly visible and its small woolly tail visible behind. Hooves together.'],
  };
  const prompt = (id) => {
    const [name, ears, extra] = EARS[id];
    return `Redraw the character from the FIRST reference picture (a ${name} in a hooded robe with round dark sunglasses) as the very same character, but now wearing the robe's HOOD UP: the hood is pulled over its head like a cowl, framing the face, with ${ears}. ` +
      `Keep EXACTLY the same animal design, the same fur colours and markings, the same sunglasses (round, dark, thin gold rim), the same robe colour and cream lattice trim, the same blue gem clasp with two blue tassels, the same dark trousers and brown boots, the same tail, the same soft storybook gouache painting touch with a thin warm brown outline and gentle pastel-and-cream palette, smooth and painterly, not a matte felt look. ` +
      `The SECOND reference picture only shows the idea of the hood pulled up over the head with the ears coming out of it: do NOT copy its dark black-ink manga look, its pose or the dark Moon background. ` +
      `The whole face stays fully visible and cute (muzzle, nose, cheek markings, sunglasses), the hood just frames it, with no dark shadow over the face. ${extra} ` +
      `Strictly front-facing, standing upright, full body from the ears to the boots and the tail inside the picture with a comfortable margin on every side. ` +
      `Plain flat soft cream background (one flat warm cream colour), no ground, no shadow, no props. NO glow, NO bloom, NO lens flare, NO blur, NO neon, no text, no letters, no emoji, no watermark, no humans, never a photograph or a 3D render. `;
  };
  const ids = (process.env.ANIMALS || Object.keys(EARS).join(',')).split(',');
  for (const id of ids) {
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const refId = readFileSync(R + `animal-${id}.jpg`);
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(id), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [uri(refId), uri(refIdea)] } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/hood-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`hood-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`hood-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
  if (DRY) writeFileSync(`${OUT}/prompt-hood-fox.txt`, prompt('fox'));
}
// ---- foxvar: 4 "more lovable" proportion/style directions for the white fox (hood DOWN). refs = existing animal-fox (identity) + owner's moon fox (idea only). workflow input animals=A,B for a subset (re-roll) ----
if (TASK === 'foxvar') {
  const { readFileSync } = await import('node:fs');
  let est = 9.6;
  const R = 'scripts/profileart/refs/';
  const refId = readFileSync(R + 'animal-fox.jpg'), refIdea = readFileSync(R + 'ref-moon-fox.jpg');
  const V = {
    A: 'DIRECTION A "balanced chibi": about 3 heads tall. The head is SMALLER than in the first picture (clearly less than a third of the whole height) and the body is NOTICEABLY BIGGER and fuller: a soft rounded torso inside the roomy robe, slender legs mostly hidden by the robe hem with only the small boots peeking out, small paws peeking out of the wide sleeves. A natural relaxed standing pose with a slight head tilt to one side, both paws resting softly in front. The tail fan stays big and fluffy behind. Keep the cream lattice trim, but make the robe a little simpler. ',
    B: 'DIRECTION B "mochi mascot": a very round, soft, bean-like body, only about 1.7 heads tall: the head and the body merge into one plump mochi-like shape. The robe is a soft round cocoon around the body with the hem pooling on the ground and hiding the legs, only two tiny round paws at the sleeve ends and two tiny round feet peeking out. Puffy fluffy cheeks. A HUGE fluffy tail fan behind it, bigger than the body. Extra simple shapes, few folds, minimal trim detail. Sitting-standing stable pose, facing us, a gentle small smile. ',
    C: 'DIRECTION C "simple sticker": about 2.2 heads tall, REDUCED DETAIL like a sticker or emblem: a simple robe with only one band of cream lattice trim along the hem and the front opening (no cuff or hood detail clutter), very few folds, FLAT gouache colour areas with almost no texture, and a THICK, slightly wobbly, hand-brushed WARM BROWN outline drawn around the WHOLE figure (the whole silhouette including the tails, like a die-cut sticker outline), with a thinner brown line inside. Bold simple readable silhouette that still reads at thumbnail size. Fluffy tails drawn as a few clean big shapes. Calm front-facing pose, one small paw raised a little. ',
    D: 'DIRECTION D "expressive happy pose": about 2.5 heads tall with a smaller head and a bigger soft body than the first picture. A clearly charming ACTION: one paw waves high and happily, the fluffy tail curls round and around its feet at the front, the mouth is open in a small happy "ah" (tiny pink tongue visible), the two ears tilt to one side, the head tilts, soft pink blush on the cheeks, the body leans a little. Its round sunglasses stay on (the emotion is carried by mouth, ears, tail, posture and cheeks). Cheerful and kind, not noisy. ',
  };
  const prompt = (id) => `Redraw the white fox character from the FIRST reference picture as the very same character (same identity: white fox, round dark sunglasses with thin gold rim, blue gem clasp with two blue tassels, blue swirl marks on the cheeks, small three-leaf blue forehead mark, big pointed ears with sky-blue insides, big fluffy white tail fan with orange tips, coral-red hooded robe with cream lattice trim, hood DOWN behind the head), but with new LOVABLE proportions so that everybody finds it adorable. ${V[id]}` +
    `The SECOND reference picture only shows the idea of a small face on a larger robed body: do NOT copy its dark black-ink manga look, its pose or the dark Moon background. ` +
    `Keep the face markings clear and readable. Soft storybook gouache with a gentle pastel-and-cream palette, smooth and painterly (not matte felt), kind and calm. ` +
    `Strictly front-facing (a slight head tilt is allowed), full body from the ears to the feet and the whole tail fan inside the picture with a comfortable margin on every side. ` +
    `Plain flat soft cream background (one flat warm cream colour), no ground, no shadow, no props. NO glow, NO bloom, NO lens flare, NO blur, NO neon, no text, no letters, no emoji, no watermark, no humans, never a photograph or a 3D render. `;
  const ids = (process.env.ANIMALS || Object.keys(V).join(',')).split(',');
  for (const id of ids) {
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; writeFileSync(`${OUT}/prompt-foxvar-${id}.txt`, prompt(id)); continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(id), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [uri(refId), uri(refIdea)] } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/foxvar-${id}${process.env.VAR_SUFFIX || ''}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`foxvar-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`foxvar-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}
// ---- final: B2 final robed animals (8 profile animals + white fox keeper), hood DOWN. refs = [identity (existing animal image, if any), fox B (style/body), fox D (expression)]. env ANIMALS=dog,cat,.. for a re-roll subset ----
if (TASK === 'final') {
  const { readFileSync, existsSync } = await import('node:fs');
  let est = 9.8;
  const R = 'scripts/profileart/refs/';
  const refB = readFileSync(R + 'ref-foxB.jpg'), refD = readFileSync(R + 'ref-foxD.jpg');
  const A = {
    dog: ['a DOG PUP (a real animal with a full furry dog face, a SHORT rounded snout, a big shiny black nose, soft FLOPPY ears that hang down at the sides of the head) with warm brown fur, a cream muzzle, cream chest and cream paws, and a short fluffy tail with a CURL that wags up behind it', 'soft WAKABA (fresh yellow-green)', 'The floppy brown ears and the curled tail are its signature; a pink tongue peeks out of its small happy open mouth.'],
    cat: ['a CAT (a real animal with a full furry cat face, small pink nose, a little w-shaped muzzle, a few whisker dots on the muzzle plus short whiskers, two POINTED triangular ears with pink insides) with soft cream fur and grey-lavender tabby stripes on the head, a small round tabby mark on the forehead, and a long slim STRIPED tail curling up behind it', 'soft LAVENDER (pale purple)', 'Pointed ears, whisker dots and the striped tail are its signature.'],
    bear: ['a BEAR CUB (a real animal with a full furry round bear face, a short rounded cream muzzle, a big dark nose, two small ROUND ears) with warm honey-brown fur, a big ROUND plump belly under the robe, a cream chest patch, and a tiny round stub tail', 'soft TAMAGO YELLOW (warm egg-yolk pastel yellow)', 'Round ears, round belly and warm brown fur are its signature.'],
    rabbit: ['a WHITE RABBIT (a real animal with a full furry rabbit face, a tiny pink nose, two VERY LONG upright ears with soft PINK insides, one ear gently bent at the tip) with two soft pink blush marks on its cheeks and a big puffy round COTTON-BALL tail; the ears are fully inside the picture with at least 6 percent of the picture height of empty margin above the ear tips (so the whole figure is drawn a little smaller)', 'soft SAKURA PINK', 'Long upright ears and the cotton tail are its signature.'],
    sheep: ['a SHEEP (a real animal with a small dark-brown-grey sheep face with a gentle muzzle and floppy ears, and a thick fluffy CLOUD-WOOL fringe around the face like a woolly hood edge and wool tufts peeking out of the cuffs and hem) with two small CURLY pale-tan horns and a round puffy wool tail; two soft pink blush spots on its cheeks', 'soft MINT GREEN', 'The cloud wool and the curly horns are its signature.'],
    wolf: ['a WOLF PUP (a real animal with a full furry wolf face, a short grey muzzle, a black nose, two tall POINTED ears with pale insides, a fluffy white chest ruff) with soft blue-grey fur and pale cream face markings, a clear pale CRESCENT MOON mark on its forehead, and a big BUSHY grey tail with a pale tip', 'soft SKY BLUE', 'The crescent forehead mark and the bushy tail are its signature.'],
    panda: ['a GIANT PANDA CUB (a real animal with a full furry round panda face, a short white muzzle, a small black nose, two small round BLACK ears) with white fur and a plump white round belly, and BLACK eye-patch shapes drawn around the round sunglasses (the black patches frame the sunglasses so they merge with them), black arms/paws, and a tiny white stub tail', 'soft CORAL (warm salmon-red)', 'Black ears, black eye patches around the sunglasses and the round belly are its signature.'],
    tiger: ['a TIGER CUB (a real animal with a full furry tiger face, a short pale muzzle with a pink-orange nose, two small ROUND ears with pale insides) with warm orange fur, bold dark brown STRIPES on the forehead, cheeks and arms, a cream chest and muzzle, and a thick orange STRIPED tail with a dark tip', 'soft FUJI (wisteria, soft blue-violet)', 'Orange fur with clear stripes, small round ears and the striped tail are its signature.'],
    fox: ['a small WHITE FOX (a real animal with a full white furry fox face, a pointed muzzle, a small black nose, tall pointed ears with sky-blue insides), the wise guide and keeper of the society, with a nine-tail fan of soft white tails with orange tips, BUT SMALLER than in the style picture so it fits the frame with a clear margin on both sides; two small blue swirl markings on its cheeks and a small three-leaf blue mark on its forehead', 'soft CORAL (warm salmon-red)', 'The blue swirls, blue ear insides and the orange-tipped tails are its signature.'],
  };
  const hasId = (id) => existsSync(R + `animal-${id}.jpg`);
  const prompt = (id) => {
    const [body, robe, sig] = A[id], idn = hasId(id);
    const n = idn ? ['FIRST', 'SECOND', 'THIRD'] : [null, 'FIRST', 'SECOND'];
    return `Draw ONE full-body FINAL character illustration: ${body}. ` +
      (idn ? `The FIRST reference picture is the IDENTITY of this very character (same animal, fur colours and markings, same round sunglasses): keep that identity exactly, but redraw it in the new mascot proportions. ` : `No identity reference exists for this animal: design it from the description. `) +
      `The ${n[1]} reference picture (the white fox) is the STYLE AND BODY SHAPE to copy exactly: a very round, soft, bean-like MOCHI body about 1.8 heads tall, the head and the body merging into one plump shape, the robe like a soft COCOON around the body with the hem pooling on the ground and hiding the legs, only tiny round paws at the sleeve ends and tiny feet peeking out, puffy cheeks, and its thin slightly wobbly warm BROWN brush outline around the shapes (NOT a white sticker halo, no thick outline); simple robe trim with only a few lattice lines; the same painting touch (soft storybook gouache, pastel and cream, smooth and painterly). Do NOT copy its fox features, its tails or its coral colour. ` +
      `The ${n[2]} reference picture (a waving fox) only gives the CHARM: a small happy open mouth, the ears tilted a little, the head gently tilted, and one tiny paw waving (or a gentle head tilt); soft pink blush; do NOT copy its fox, tails or pose exactly. ` +
      `${sig} It wears round dark sunglasses with a thin gold rim covering both eyes. The robe colour is ${robe} with cream trim, the same robe construction for every animal, hood DOWN behind the head, a small round BLUE gem clasp at the collar with TWO short blue tassels. ` +
      `Strictly front-facing, the whole figure from the ear tips to the feet and the whole tail inside the picture with a comfortable margin on every side (the tail must not crowd the frame). It must read instantly as a ${id === 'fox' ? 'fox' : id} even at thumbnail size. ` +
      `Plain flat soft cream background (one flat warm cream colour), no ground, no shadow, no props. NO glow, NO bloom, NO lens flare, NO blur, NO neon, no text, no letters, no emoji, no watermark, no humans, never a photograph or a 3D render. `;
  };
  const ids = (process.env.ANIMALS || Object.keys(A).join(',')).split(',');
  for (const id of ids) {
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    const refs = [...(hasId(id) ? [uri(readFileSync(R + `animal-${id}.jpg`))] : []), uri(refB), uri(refD)];
    if (DRY) { log(`${id}: DRY estimate ¥${est} (${refs.length} refs)`); spent += est; writeFileSync(`${OUT}/prompt-final-${id}.txt`, prompt(id)); continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(id), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/final-${id}${process.env.VAR_SUFFIX || ''}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`final-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`final-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}
// ---- final: B2 final robed animals (8 profile animals + white fox keeper), hood DOWN. refs = [identity (existing animal image, if any), fox B (style/body), fox D (expression)]. env ANIMALS=dog,cat,.. for a re-roll subset ----
if (TASK === 'finalac') {
  const { readFileSync, existsSync } = await import('node:fs');
  let est = 8.0;
  const R = 'scripts/profileart/refs/';
  const refAC = readFileSync(R + 'ref-foxAC.jpg');
  const A = {
    dog: ['a DOG PUP (a real animal with a full furry dog face, a SHORT rounded snout, a big shiny black nose, soft FLOPPY ears that hang down at the sides of the head) with warm brown fur, a cream muzzle, cream chest and cream paws, and a short fluffy tail with a CURL that wags up behind it', 'soft WAKABA (fresh yellow-green)', 'The floppy brown ears and the curled tail are its signature; a pink tongue peeks out of its small happy open mouth.'],
    cat: ['a CAT (a real animal with a full furry cat face, small pink nose, a little w-shaped muzzle, a few whisker dots on the muzzle plus short whiskers, two POINTED triangular ears with pink insides) with soft cream fur and grey-lavender tabby stripes on the head, a small round tabby mark on the forehead, and a long slim STRIPED tail curling up behind it', 'soft LAVENDER (pale purple)', 'Pointed ears, whisker dots and the striped tail are its signature.'],
    bear: ['a BEAR CUB (a real animal with a full furry round bear face, a short rounded cream muzzle, a big dark nose, two small ROUND ears) with warm honey-brown fur, a big ROUND plump belly under the robe, a cream chest patch, and a tiny round stub tail', 'soft TAMAGO YELLOW (warm egg-yolk pastel yellow)', 'Round ears, round belly and warm brown fur are its signature.'],
    rabbit: ['a WHITE RABBIT (a real animal with a full furry rabbit face, a tiny pink nose, two VERY LONG upright ears with soft PINK insides, one ear gently bent at the tip) with two soft pink blush marks on its cheeks and a big puffy round COTTON-BALL tail; the ears are fully inside the picture with at least 6 percent of the picture height of empty margin above the ear tips (so the whole figure is drawn a little smaller)', 'soft SAKURA PINK', 'Long upright ears and the cotton tail are its signature.'],
    sheep: ['a SHEEP (a real animal with a small dark-brown-grey sheep face with a gentle muzzle and floppy ears, and a thick fluffy CLOUD-WOOL fringe around the face like a woolly hood edge and wool tufts peeking out of the cuffs and hem) with two small CURLY pale-tan horns and a round puffy wool tail; two soft pink blush spots on its cheeks', 'soft MINT GREEN', 'The cloud wool and the curly horns are its signature.'],
    wolf: ['a WOLF PUP (a real animal with a full furry wolf face, a short grey muzzle, a black nose, two tall POINTED ears with pale insides, a fluffy white chest ruff) with soft blue-grey fur and pale cream face markings, a clear pale CRESCENT MOON mark on its forehead, and a big BUSHY grey tail with a pale tip', 'soft SKY BLUE', 'The crescent forehead mark and the bushy tail are its signature.'],
    panda: ['a GIANT PANDA CUB (a real animal with a full furry round panda face, a short white muzzle, a small black nose, two small round BLACK ears) with white fur and a plump white round belly, and BLACK eye-patch shapes drawn around the round sunglasses (the black patches frame the sunglasses so they merge with them), black arms/paws, and a tiny white stub tail', 'soft CORAL (warm salmon-red)', 'Black ears, black eye patches around the sunglasses and the round belly are its signature.'],
    tiger: ['a TIGER CUB (a real animal with a full furry tiger face, a short pale muzzle with a pink-orange nose, two small ROUND ears with pale insides) with warm orange fur, bold dark brown STRIPES on the forehead, cheeks and arms, a cream chest and muzzle, and a thick orange STRIPED tail with a dark tip', 'soft FUJI (wisteria, soft blue-violet)', 'Orange fur with clear stripes, small round ears and the striped tail are its signature.'],
    fox: ['a small WHITE FOX (a real animal with a full white furry fox face, a pointed muzzle, a small black nose, tall pointed ears with sky-blue insides), the wise guide and keeper of the society, with a nine-tail fan of soft white tails with orange tips, BUT SMALLER than in the style picture so it fits the frame with a clear margin on both sides; two small blue swirl markings on its cheeks and a small three-leaf blue mark on its forehead', 'soft CORAL (warm salmon-red)', 'The blue swirls, blue ear insides and the orange-tipped tails are its signature.'],
  };
  const hasId = (id) => existsSync(R + `animal-${id}.jpg`);
  const prompt = (id) => {
    const [body, robe, sig] = A[id], idn = hasId(id);
    const sty = idn ? 'SECOND' : 'FIRST';
    return `Draw ONE full-body FINAL character illustration: ${body}. ` +
      (idn ? `The FIRST reference picture is the IDENTITY of this very character (same animal, fur colours and markings, same round sunglasses): keep that identity exactly (keep everything the owner liked), but redraw it with the new proportions and finish below. ` : `No identity reference exists for this animal: design it from the description. `) +
      `The ${sty} reference picture shows TWO versions of a white fox side by side (left A, right C). Combine them as the STYLE AND PROPORTIONS to copy: from the LEFT one, the balanced chibi proportions of about 3 heads tall, a head that is SMALLER than usual (clearly less than a third of the whole height) on a noticeably BIGGER, fuller body inside a ROOMY robe, legs mostly hidden by the robe hem with only small boots/feet peeking out, small paws peeking out of the wide sleeves and resting together in front, a slight gentle head tilt; from the RIGHT one, the SIMPLE STICKER finish: reduced detail, only ONE band of cream lattice trim along the hem and the front opening (no cuff or hood detail clutter), very few folds, FLAT gouache colour areas with almost no texture, and a thick, slightly wobbly, hand-brushed WARM BROWN outline around the WHOLE figure (silhouette including ears and tail) with a thinner brown line inside. IMPORTANT: NO white halo or white inner border around the figure, the brown line sits directly against the plain cream background. Do NOT copy its fox features, its tails or its coral colour. ` +
      `${sig} It wears round dark sunglasses with a thin gold rim covering both eyes. The robe colour is ${robe} with cream trim, the same robe construction for every animal, hood DOWN behind the head, a small round BLUE gem clasp at the collar with TWO short blue tassels. ` +
      `Strictly front-facing, the whole figure from the ear tips to the feet and the whole tail inside the picture with a comfortable margin on every side (the tail must not crowd the frame). Bold simple silhouette, it must read instantly as a ${id} even at thumbnail size. Soft storybook gouache, pastel and cream. ` +
      `Plain flat soft cream background (one flat warm cream colour), no ground, no shadow, no props. NO glow, NO bloom, NO lens flare, NO blur, NO neon, no text, no letters, no emoji, no watermark, no humans, never a photograph or a 3D render. `;
  };
  const ids = (process.env.ANIMALS || Object.keys(A).join(',')).split(',');
  for (const id of ids) {
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    const refs = [...(hasId(id) ? [uri(readFileSync(R + `animal-${id}.jpg`))] : []), uri(refAC)];
    if (DRY) { log(`${id}: DRY estimate ¥${est} (${refs.length} refs)`); spent += est; writeFileSync(`${OUT}/prompt-finalac-${id}.txt`, prompt(id)); continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(id), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/finalac-${id}${process.env.VAR_SUFFIX || ''}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`finalac-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`finalac-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- FAMILY: the owner's wolf + sheep touch for every animal (refs: wolf + sheep [+ old identity image]) ----
if (TASK === 'family') {
  const { readFileSync, existsSync } = await import('node:fs');
  let est = 9.7;
  const R = 'scripts/profileart/refs/';
  const D = {
    dog: ['a DOG PUP (a real animal with a full furry dog face, a SHORT rounded snout, a big shiny black nose, soft FLOPPY ears hanging down at the sides of the head) with warm brown fur, a cream muzzle, cream chest and cream paws, and a short fluffy tail with a CURL that wags up behind it; its small happy mouth shows a tiny pink tongue', 'soft yellow-green (fresh young-leaf yellow-green, clearly yellower than the sheep\'s mint green)', null],
    bear: ['a BEAR CUB (a real animal with a full furry round bear face, a short rounded cream muzzle, a big dark nose, two small ROUND ears) with warm honey-brown fur, a big ROUND plump belly visible under the open robe, a cream chest patch, and a tiny round stub tail', 'soft TAMAGO YELLOW (warm egg-yolk pastel yellow)', 'animal-bear.jpg'],
    panda: ['a GIANT PANDA CUB (a real animal with a full furry round panda face, a short white muzzle, a small black nose, two small round BLACK ears) with white fur and a plump white round belly, BLACK eye-patch shapes drawn around the round sunglasses so the patches frame and merge with them, black arms and black paws, and a tiny white stub tail', 'soft CORAL (warm salmon-red)', null],
    tiger: ['a TIGER CUB (a real animal with a full furry tiger face, a short pale muzzle with a pink-orange nose, two small ROUND ears with pale insides) with warm orange fur, bold dark brown STRIPES on the forehead, cheeks and arms, a cream chest and muzzle, and a thick orange STRIPED tail with a dark tip', 'soft FUJI (wisteria, soft blue-violet)', null],
    fox: ['a small WHITE FOX (a real animal with a full white furry fox face, a pointed muzzle, a small black nose, tall pointed ears with sky-blue insides), the wise guide of the society, with a fan of FIVE fluffy white tails with orange tips whose total width is NO WIDER than the body plus robe (the tail fan must stay compact and close behind the body, never spread wide); two small blue swirl markings on its cheeks and a small three-leaf blue mark on its forehead', 'soft SAKURA PINK', 'animal-fox.jpg'],
    cat1: ['a CAT (a real animal with a full furry cat face, a small pink nose, a little w-shaped muzzle, a few whisker dots and short whiskers) with soft cream fur and grey-lavender tabby stripes and a small round tabby mark on the forehead and a slim striped tail. FACE SHAPE "ROUNDER": a rounder, wider face with full wide cheeks and fluffy cheek fur, a SHORTER muzzle, the eye area (sunglasses) balanced and centred in the face, and the two pointed ears set a LITTLE LOWER and WIDER apart on the head, with pink insides; a soft rounded head outline', 'soft LAVENDER (pale purple)', 'animal-cat.jpg'],
    cat2: ['a CAT (a real animal with a full furry cat face, a small pink nose, a little w-shaped muzzle, a few whisker dots and short whiskers) with soft cream fur and grey-lavender tabby stripes. FACE SHAPE "LONGER, DISTINCTIVE SILHOUETTE": a slender, slightly longer and narrower face with a delicate chin, two tall sharply POINTED ears set high with pink insides, and a TALL, long slim striped tail standing up high behind it in a graceful S-curve, rising above shoulder height; the silhouette must be clearly different from the wolf and the sheep', 'soft LAVENDER (pale purple)', 'animal-cat.jpg'],
    rabbit1: ['a WHITE RABBIT (a real animal with a full furry rabbit face, a tiny pink nose) with two soft pink blush marks on the cheeks and a puffy cotton-ball tail. FACE SHAPE "ROUNDER": a rounder, wider face with full wide cheeks, a SHORTER muzzle, the eye area (sunglasses) balanced in the face, and the two ears of MEDIUM length with pink insides set a LITTLE LOWER and WIDER apart on the head, one ear gently drooping at the tip; a soft rounded head outline', 'soft SAKURA PINK', 'animal-rabbit.jpg'],
    rabbit2: ['a WHITE RABBIT (a real animal with a full furry rabbit face, a tiny pink nose) with two soft pink blush marks on the cheeks. FACE SHAPE "LONGER, DISTINCTIVE SILHOUETTE": a slightly longer, slimmer face with two VERY LONG upright ears with clear soft PINK insides (ears about as long as the head is tall, one tip gently bent), fully inside the picture with a margin above the ear tips (draw the whole figure a little smaller), and a clearly visible round COTTON-BALL tail sticking out behind the robe on the side; the silhouette must be clearly different from the wolf and the sheep', 'soft SAKURA PINK', 'animal-rabbit.jpg'],
  };
  const prompt = (id) => {
    const [body, robe, idRef] = D[id];
    return `Draw ONE full-body FINAL character illustration, front-facing: ${body}. ` +
      `STYLE REFERENCES: the first TWO reference pictures are the owner's approved WOLF and SHEEP. Copy their drawing touch EXACTLY, as if the new character were a third member of the same family drawn by the same hand on the same day: the soft felt-like fur rendering with many fine hand-drawn pencil and gouache fur strokes, the delicate fine brown pencil outline, the gentle old-storybook look, the same paper grain, the same soft warm lighting, the same cream background colour. The same proportions: about 3.3 heads tall, standing straight, head not oversized, arms hanging relaxed at the sides (or paws together in front like the sheep), small friendly closed smile. The same costume construction: round gold-rimmed black sunglasses (same size and style as theirs), an open hooded robe in ONE soft colour (${robe}) with the hood DOWN behind the neck and a cream diamond-lattice trim along hem, sleeve cuffs, front opening and hood edge, a round blue gem clasp at the collar with two blue tassels hanging down the chest, dark charcoal-grey felt trousers, and brown leather boots with the same shape as theirs. Do NOT copy the wolf's or sheep's own animal features, colours or tail. ` +
      (idRef ? `The THIRD reference picture is the identity of this very animal (keep its markings and colours), but redraw it fully in the wolf and sheep touch and proportions. ` : `No identity reference exists for this animal: design it from the description. `) +
      `Whole figure from ear tips to boots and the whole tail inside the picture with a comfortable margin on every side. Plain flat soft cream background (same colour as the references), no ground, no shadow, no props, NO glow, NO bloom, NO blur, no text, no letters, no watermark, never a photograph, never a 3D render, not flat vector art. `;
  };
  const ids = (process.env.ANIMALS || Object.keys(D).join(',')).split(',');
  for (const id of ids) {
    if (!D[id]) { log(`family-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    const refs = [uri(readFileSync(R + 'animal-wolf.jpg')), uri(readFileSync(R + 'animal-sheep.jpg')), ...(D[id][2] && existsSync(R + D[id][2]) ? [uri(readFileSync(R + D[id][2]))] : [])];
    writeFileSync(`${OUT}/prompt-family-${id}.txt`, prompt(id));
    if (DRY) { log(`${id}: DRY estimate ¥${est} (${refs.length} refs)`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(id), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/family-${id}${process.env.VAR_SUFFIX || ''}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`family-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`family-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- FAMILY2: bear puffier face (B1-B3) + dog with the profile dog ears (D1, D2). refs: wolf, sheep, own family image, + puffy (cat1|rabbit1 heads) or dogears (profile figure ears) ----
if (TASK === 'family2') {
  const { readFileSync } = await import('node:fs');
  let est = 10.6;
  const R = 'scripts/profileart/refs/';
  const PUFF = 'FACE SHAPE "PUFFY ROUND" exactly like the cat and rabbit in the LAST reference picture (their cheeks are full and fluffy): a rounder, wider head with FULL WIDE PUFFY CHEEKS with fluffy cheek fur, a SHORT rounded muzzle, a soft ROUND forehead, a gently rounded head outline, two soft pink blush spots on the cheeks, and two SMALL ROUND ears set LOW and WIDE apart on the sides of the head (not tall on top). Cute and soft, a little baby-like, not a long or pointy bear face. ';
  const BEAR = 'a BEAR CUB (a real animal with a full furry bear face, a big dark nose, a cream muzzle) with warm honey-brown fur, a cream chest patch, a tiny round stub tail and a soft plump belly under the open robe. ';
  const EARS = 'EARS (must match the FOURTH reference picture exactly, which shows the dog ears of our members\' profile figures): two floppy felt-like ears in WARM CINNAMON BROWN with fine fur strokes and a slightly darker brown rim, SHORT-TO-MEDIUM length (about as long as the distance from forehead to the sunglasses, NOT long shaggy ears), each ear with a smooth rounded-oval tip, attached HIGH on the upper side corners of the head, FOLDED at the base so a small patch of soft PINK inner ear shows at the fold, then tilting outward about 30 degrees and hanging down BESIDE the head (they do not reach below the cheeks), symmetrical, left and right the same. No cream or spotted ears, no long shaggy hanging ears. ';
  const DOG = 'a DOG PUP (a real animal with a full furry dog face, a SHORT rounded snout, a big shiny black nose) with warm brown fur, a cream muzzle, cream chest and cream paws and a short fluffy tail with a CURL that wags up behind it; its small happy mouth shows a tiny pink tongue. ';
  const V = {
    B1: [BEAR + PUFF, 'soft TAMAGO YELLOW (warm egg-yolk pastel yellow)', 'bear'],
    B2: [BEAR + PUFF + 'BODY: a slightly rounder, plumper chubby body and belly (still about 3.8 heads tall, the robe a little roomier and rounder). ', 'soft TAMAGO YELLOW (warm egg-yolk pastel yellow)', 'bear'],
    B3: [BEAR + 'FACE SHAPE "EXTRA PUFFY CHEEKS": the same puffy round face as the cat and rabbit in the LAST reference picture, but with even LARGER, fuller cheeks that bulge out sideways (cheek fur tufts at the sides), a clearly SMALLER and SHORTER muzzle and nose, a very round soft forehead, soft pink blush on the cheeks, and two SMALL ROUND ears set LOW and WIDE apart. ', 'soft TAMAGO YELLOW (warm egg-yolk pastel yellow)', 'bear'],
    D1: [DOG + 'Keep the same face, muzzle and colouring as the dog in the THIRD reference picture, but replace its ears completely. ' + EARS, 'soft yellow-green (fresh young-leaf yellow-green, clearly yellower than the sheep\'s mint green)', 'dog'],
    D2: [DOG + 'Same face colouring as the dog in the THIRD reference picture, but with a slightly ROUNDER, wider face like the cat: full wide cheeks, a SHORTER muzzle, a soft round forehead. Replace its ears completely. ' + EARS, 'soft yellow-green (fresh young-leaf yellow-green, clearly yellower than the sheep\'s mint green)', 'dog'],
  };
  const prompt = (id) => {
    const [body, robe, kind] = V[id];
    return `Draw ONE full-body FINAL character illustration, front-facing, hood down: ${body}` +
      `STYLE REFERENCES: the first TWO reference pictures are the owner's approved WOLF and SHEEP in the new PROPORTION T1. Copy their drawing touch EXACTLY, as if the new character were a third member of the same family drawn by the same hand on the same day: the soft felt-like fur rendering with many fine hand-drawn pencil and gouache fur strokes, the delicate fine brown pencil outline, the gentle old-storybook look, the same paper grain, the same soft warm lighting, the same cream background colour. The same proportions as these two pictures: about 3.8 heads tall (the head slightly smaller relative to the body, a slightly longer torso and legs than a chibi), standing straight, arms hanging relaxed at the sides, small friendly closed smile. The same costume construction: round gold-rimmed black sunglasses (same size and style as theirs), an open hooded robe in ONE soft colour (${robe}) with the hood DOWN behind the neck and a cream diamond-lattice trim along hem, sleeve cuffs, front opening and hood edge, a round blue gem clasp at the collar with two blue tassels hanging down the chest, dark charcoal-grey felt trousers, and brown leather boots with the same shape as theirs. Do NOT copy the wolf's or sheep's own animal features, colours or tail. ` +
      `The THIRD reference picture is the earlier version of this very ${kind} in this same touch (keep its colours, robe, costume and overall look; change ONLY what is described above and use the 3.8-head proportions of the first two pictures instead of this picture's shorter proportions). ` +
      (kind === 'dog' ? `The FOURTH reference picture shows only the ears to copy (from a profile figure). Do not copy the child's head, hair or face from it. ` : `The LAST reference picture shows the cat and rabbit faces to copy the puffy cheek and round head shape from (not their ears, colours or markings). `) +
      `Whole figure from ear tips to boots and the whole tail inside the picture with a comfortable margin on every side. Plain flat soft cream background (same colour as the references), no ground, no shadow, no props, NO glow, NO bloom, NO blur, no text, no letters, no watermark, never a photograph, never a 3D render, not flat vector art. `;
  };
  const ids = (process.env.ANIMALS || Object.keys(V).join(',')).split(',');
  for (const id of ids) {
    if (!V[id]) { log(`family2-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    const kind = V[id][2];
    const refs = [uri(readFileSync(R + 'family2-wolf-T1.jpg')), uri(readFileSync(R + 'family2-sheep-T1.jpg')), uri(readFileSync(R + `family2-${kind}.jpg`)), uri(readFileSync(R + (kind === 'dog' ? 'family2-dogears.jpg' : 'family2-puffy.jpg')))];
    writeFileSync(`${OUT}/prompt-family2-${id}.txt`, prompt(id));
    if (DRY) { log(`${id}: DRY estimate ¥${est} (${refs.length} refs)`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(id), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/family2-${id}${process.env.VAR_SUFFIX || ''}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`family2-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`family2-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- T1: the remaining animals (cat, rabbit, panda, tiger, fox) at proportion T1 (~3.8 heads) in the wolf/sheep touch. refs: wolf T1, sheep T1, bear B2, dog D2 (family + touch), + the animal's own family image (identity) [+ the owner's fox reference]. env ANIMALS = subset e.g. cat1,rabbit1,panda ----
if (TASK === 't1') {
  const { readFileSync } = await import('node:fs');
  let est = 13.7;
  const R = 'scripts/profileart/refs/';
  const D = {
    cat1: ['a CAT (a real animal with a full furry cat face, a small pink nose, a little w-shaped muzzle, a few whisker dots and short whiskers) with soft cream fur and grey-lavender tabby stripes, a small round tabby mark on the forehead and a slim striped tail visible beside the robe. FACE SHAPE "ROUNDER": a puffy, rounder, wider face with full wide cheeks and fluffy cheek fur, a SHORT muzzle, the sunglasses centred in the face, and two POINTED upright ears with pink insides set a LITTLE LOWER and WIDER apart on the head, a soft rounded head outline. ', 'soft LAVENDER (pale purple)', 'fam-cat1.jpg'],
    cat2: ['a CAT (a real animal with a full furry cat face, a small pink nose, a little w-shaped muzzle, a few whisker dots and short whiskers) with soft cream fur and grey-lavender tabby stripes. FACE SHAPE "SLENDER, DISTINCTIVE SILHOUETTE": a slender, slightly longer and narrower face with a delicate chin, two TALL sharply POINTED upright ears set high with pink insides, and a TALL, long slim striped tail rising high behind it in a graceful S-curve above shoulder height, fully visible; the silhouette is clearly different from the wolf and the sheep. ', 'soft LAVENDER (pale purple)', 'fam-cat2.jpg'],
    rabbit1: ['a WHITE RABBIT (a real animal with a full furry rabbit face, a tiny pink nose) with two soft pink blush marks on the cheeks and a puffy round cotton-ball tail visible behind the robe. FACE SHAPE "ROUNDER": a rounder, wider head with full wide cheeks, a SHORT muzzle, and two ears of MEDIUM length with pink insides set LOWER and WIDER apart on the head, upright, one ear tip gently drooping; a soft rounded head outline. ', 'soft SAKURA PINK (pale cherry-blossom pink)', 'fam-rabbit1.jpg'],
    rabbit2: ['a WHITE RABBIT (a real animal with a full furry rabbit face, a tiny pink nose) with two soft pink blush marks on the cheeks. FACE SHAPE "SLENDER, DISTINCTIVE SILHOUETTE": a slightly longer, slimmer face with two VERY LONG upright ears with clear soft PINK insides (about as long as the head is tall, one tip gently bent), the WHOLE ears fully inside the picture with a clear empty margin of at least 5 percent of the picture height above the ear tips (so draw the whole figure a little smaller if needed), and a clearly visible round COTTON-BALL tail sticking out behind the robe at the side. The arms and paws HANG NATURALLY at the sides of the body, relaxed, exactly like the wolf in the first reference picture; the paws are NOT held together in front of the chest. ', 'soft SAKURA PINK (pale cherry-blossom pink)', 'fam-rabbit2.jpg'],
    panda: ['a GIANT PANDA CUB (a real animal with a full furry round panda face, a short white muzzle, a small black nose, a plump ROUND body and belly under the robe) with white fur and a PUFFY ROUND head, not flatter or wider than the wolf\'s head. EARS: two small ROUND ears in soft CREAM-WHITE with a black patch at the inner part and a black edge, set on the upper sides of the head. Large BLACK eye patches around the round sunglasses so the patches frame and merge with the sunglasses; black arms and black paws; a small round white PUFF of a tail clearly visible behind the robe. ', 'soft CORAL (warm salmon-red)', 'fam-panda.jpg'],
    tiger: ['a TIGER CUB (a real animal with a full furry tiger face, a short pale muzzle with a pink-orange nose) with warm ORANGE fur and bold dark brown STRIPES on the forehead, cheeks and arms, a cream chest and muzzle. EARS: two SMALL ROUND ears, orange with a darker brown rim and a few small dark stripe marks on the ear backs and tops, cream inside. A thick orange STRIPED tail with dark stripes and a dark tip fully visible beside the robe. ', 'soft FUJI (wisteria, soft blue-violet)', 'fam-tiger.jpg'],
    fox: ['a small WHITE FOX (a real animal with a full white furry fox face, a pointed muzzle, a small black nose), the wise guide of the society. Tall pointed ears with SKY-BLUE insides. Two small BLUE SWIRL (spiral) markings on the cheeks beside the muzzle and a small blue three-leaf mark on the forehead, exactly like the LAST reference picture (the owner\'s fox design; copy ONLY its face markings, blue ear insides and the shape of its white tails, not its dark environment, red robe, pose or paws). A fan of AT MOST FIVE fluffy white tails whose tips are only SOFTLY tinted pale orange (a gentle peach-apricot tint, NOT saturated orange), the whole tail fan staying COMPACT and close behind the body: its total width must be NO WIDER than the body plus robe, never spread wide. ', 'a deeper CORAL-ROSE (soft rose-pink with a warm coral tone, clearly deeper and warmer than a pale sakura pink)', 'fam-fox.jpg'],
  };
  const prompt = (id) => {
    const [body, robe] = D[id];
    return `Draw ONE full-body FINAL character illustration, front-facing, hood down: ${body}` +
      `STYLE AND FAMILY REFERENCES: the first FOUR reference pictures are the approved members of the same family: the WOLF, the SHEEP, the BEAR and the DOG, all in the same touch and the same PROPORTION. Copy their drawing touch EXACTLY, as if the new character were another member of the same family drawn by the same hand on the same day: the soft felt-like fur rendering with many fine hand-drawn pencil and gouache fur strokes, the delicate fine brown pencil outline, the gentle old-storybook look, the same paper grain, the same soft warm lighting, the same cream background colour. The same proportions as these four pictures: about 3.8 heads tall (the head slightly smaller relative to the body, a slightly longer torso and legs than a chibi), standing straight, small friendly closed smile; arms hanging relaxed at the sides unless described otherwise. The same costume construction: round gold-rimmed black sunglasses (same size and style as theirs), an open hooded robe in ONE soft colour (${robe}) with the hood DOWN behind the neck and a cream diamond-lattice trim along hem, sleeve cuffs, front opening and hood edge, a round blue gem clasp at the collar with two blue tassels hanging down the chest, dark charcoal-grey felt trousers, and brown leather boots with the same shape as theirs. Do NOT copy the other animals' own features, colours, ears or tails. ` +
      `The FIFTH reference picture is the identity of this very animal in an earlier shorter-proportioned version (keep its species look, markings and colours), but redraw it fully in the touch and the 3.8-head proportion of the first four pictures. ` +
      (id === 'fox' ? `The LAST (sixth) reference picture is the owner's fox design to copy the face markings, blue ear insides and white tails from. ` : '') +
      `Whole figure from ear tips to boots and the whole tail inside the picture with a comfortable margin on every side. Plain flat soft cream background (same colour as the references), no ground, no shadow, no props, NO glow, NO bloom, NO blur, no text, no letters, no watermark, never a photograph, never a 3D render, not flat vector art. `;
  };
  const ids = (process.env.ANIMALS || 'cat1,rabbit1,panda,tiger,fox,cat2,rabbit2').split(',');
  for (const id of ids) {
    if (!D[id]) { log(`t1-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    const refs = ['family2-wolf-T1.jpg', 'family2-sheep-T1.jpg', 't1-bear.jpg', 't1-dog.jpg', D[id][2], ...(id === 'fox' ? ['ref-owner-fox.jpg'] : [])].map((f) => uri(readFileSync(R + f)));
    writeFileSync(`${OUT}/prompt-t1-${id}.txt`, prompt(id));
    if (DRY) { log(`${id}: DRY estimate ¥${est} (${refs.length} refs)`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(id), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/t1-${id}${process.env.VAR_SUFFIX || ''}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`t1-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`t1-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- TALLER: wolf + sheep re-proportioned to a higher head-count (T1 3.8 / T2 4.3 / T3 4.8 heads), reference = the approved animal (identity + touch). env ANIMALS = subset e.g. wolf-T2 ----
if (TASK === 'taller') {
  const { readFileSync } = await import('node:fs');
  let est = 9.7;
  const A = {
    wolf: 'the blue-grey WOLF pup with its crescent moon mark on the forehead, cream cheeks and muzzle, black nose, tall pointed ears, and its big fluffy blue-grey tail with a cream tip',
    sheep: 'the cream SHEEP with its fluffy curly cloud-wool on the head and chest, the dark brown face with rosy cheeks, the two curly golden horns, the drooping brown ears with pink insides, and its small fluffy wool tail',
  };
  const T = {
    T1: ['about 3.8 heads tall', 'a little taller than the reference (which is about 3.3 heads): the head is slightly smaller relative to the body, the torso and legs a touch longer'],
    T2: ['about 4.3 heads tall', 'clearly taller and more grown-up than the reference (which is about 3.3 heads): a noticeably smaller head relative to the body, a longer torso, longer legs, a longer robe and longer sleeves'],
    T3: ['about 4.8 heads tall', 'much taller and more grown-up than the reference (which is about 3.3 heads), like a young adult storybook character: a small head relative to a long body, long legs, a long robe down to the knees and long sleeves, an elegant slim standing figure, but still cute, kind and soft'],
  };
  const prompt = (a, t) => `Draw ONE full-body FINAL character illustration, front-facing, standing straight with the hood DOWN: this is EXACTLY the same character as in the reference picture, ${A[a]}. Keep the face, the round gold-rimmed black sunglasses, the markings, the fur or wool, the drawing touch (soft felt-like fur with many fine hand-drawn pencil and gouache strokes, delicate fine brown pencil outline, old storybook look, paper grain, soft warm light), the colours and the costume design EXACTLY as in the reference: the open hooded robe in the same colour with the cream diamond-lattice trim, the round blue gem clasp with two blue tassels, dark charcoal felt trousers and brown leather boots, the same arm pose. ONLY THE PROPORTION CHANGES: the figure is now ${T[t][0]}, ${T[t][1]}. The head gets smaller relative to the body; the robe length, the trousers, the boots and the sleeves grow in proportion with the body; the tail stays in proportion with the body. Still cute, kind and soft storybook, not realistic, not scary, not a photograph, not a 3D render, not flat vector art. Whole figure from the tips of the ears or horns to the boots and the whole tail inside the picture with a comfortable margin on every side. Plain flat soft cream background (same colour as the reference), no ground, no shadow, no props, NO glow, NO bloom, NO blur, no text, no letters, no watermark. `;
  const ids = (process.env.ANIMALS || Object.keys(A).flatMap((a) => Object.keys(T).map((t) => `${a}-${t}`)).join(',')).split(',');
  for (const id of ids) {
    const [a, t] = id.split('-');
    if (!A[a] || !T[t]) { log(`taller-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    writeFileSync(`${OUT}/prompt-taller-${id}.txt`, prompt(a, t));
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const ref = readFileSync(`scripts/profileart/refs/animal-${a}.jpg`);
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(a, t), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [uri(ref)] } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/taller-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`taller-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`taller-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- MONBAN (hooded gatekeeper) proportion proposals + turnaround, reference = scripts/profileart/monban-ref.webp (cropped from the approved HQ art) ----
const MB_ID = 'A cute gentle hooded gatekeeper character in a soft lavender and cream robe, designed as a concept sheet for later 3D modelling. IDENTITY (keep exactly as in the reference picture): a deep hood with a dark plum-purple interior showing NO face, only ONE friendly golden eye emblem (an eye inside a small gold ornament, with a tiny pearl pupil) in the darkness; the hood has a cream border with thin gold leaf trim; small dark plum paws peek out of wide bell sleeves with cream cuffs decorated with gold laurel-leaf trim; a small ringed-planet pendant (blue planet with a gold ring) at the chest hanging from two tiny gold knobs at the collar; a vertical lavender banner panel with small gold stars running down the front of the cream robe; small gold tassels at the hem. ';
const MB_STYLE = 'Soft storybook gouache and watercolour look with thin warm brown outlines, pastel colours, matte, gentle paper grain. ';
const MB_BASE = 'FULL BODY, centred, perfectly symmetrical straight-on orthographic-style view, standing, arms relaxed, whole figure fully visible head to hem with a margin, on a plain flat warm cream background (#f3ead8), no floor, no cast shadow, no scenery, NO glow, NO bloom, no text, no letters. Draw only the single character (ignore the temple background of the reference). ';
const MB_P = {
  P1: ['P1 about 2 heads tall', 'PROPORTION: exactly like the reference: very short, round and cocoon-like, about 2 heads tall, a big hood on a rounded bell-shaped body, no visible neck, the robe sweeping down to the ground. '],
  P2: ['P2 about 2.6 heads tall', 'PROPORTION: slightly taller than the reference, about 2.6 heads tall: a little more neck and shoulder visible under the hood, sleeves a bit longer, the robe skirt slightly longer and gently flaring toward the hem, and the hood a bit smaller relative to the body. Still cute and gentle. '],
  P3: ['P3 about 3.2 heads tall', 'PROPORTION: taller and graceful, about 3.2 heads tall: clear shoulders and a slim torso, long sleeves, a long flowing flared robe, a smaller hood in proportion to the body, and two small dark plum rounded boots peeking out under the hem. Still cute, friendly and NOT scary. '],
  P4: ['P4 2.6 heads + accessories', 'PROPORTION: about 2.6 heads tall (slightly taller than the reference, a little neck and shoulder, sleeves a bit longer, robe skirt slightly flaring, hood slightly smaller relative to the body). ASYMMETRIC ACCESSORIES: the character\'s right hand (on the left of the picture) holds a small cream-and-gold lantern with a soft pale-yellow flame (no glow) hanging from a short gold hook, while the other paw rests in its sleeve; plus a short lavender cape over one shoulder fastened by a small round gold clasp at the collar. '],
};
if (TASK === 'monban') { // 4 front proposals, GPT image high 1024x1536 with the reference image
  let est = 9.6;
  const ref = await sharp('scripts/profileart/monban-ref.webp').flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer();
  const items = [];
  for (const [id, [label, ptxt]] of Object.entries(MB_P)) {
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: `${MB_ID}${ptxt}${MB_BASE}${MB_STYLE}`, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [uri(ref)] } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'inside' }).webp({ quality: 88 }).toBuffer();
      writeFileSync(`${OUT}/monban-${id}.webp`, out);
      items.push({ file: `${OUT}/monban-${id}.webp`, label });
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

if (TASK === 'monban-turn') { // side + back view of the chosen proportion (env ANIMALS = chosen id, e.g. P2); reference = that front image
  let est = 9.6;
  const pick = (process.env.ANIMALS || 'P2').trim(), ptxt = MB_P[pick]?.[1];
  if (!ptxt) throw new Error(`unknown proportion ${pick}`);
  const ref = await sharp(DRY ? 'scripts/profileart/monban-ref.webp' : `design/concepts/moon/profile-art/monban-${pick}.webp`).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer();
  const VIEWS = [
    ['side', 'VIEW: a pure SIDE view (profile, character facing to the picture\'s left), a turnaround reference. The hood is seen from the side as a deep rounded cowl with the dark plum opening and the golden eye emblem just visible at the opening edge; sleeves hang at the side, the planet pendant is barely visible at the chest, the robe hem flares. '],
    ['back', 'VIEW: a pure BACK view (seen from behind, turnaround reference): the closed back of the hood (cream border with gold trim, NO opening seen, no eye), the back of the lavender robe with a plain vertical lavender panel with a few small gold stars down the centre back, wide sleeves hanging at the sides, tassels at the hem. '],
  ];
  const SAME = 'This is the SAME character as in the reference picture (the front view), drawn at EXACTLY the same scale, same height, same proportions, same pose, same colours and same trim, as one view of a character turnaround sheet. ';
  for (const [id, vtxt] of VIEWS) {
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: `${SAME}${MB_ID}${ptxt}${vtxt}${MB_BASE}${MB_STYLE}`, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [uri(ref)] } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'inside' }).webp({ quality: 88 }).toBuffer();
      writeFileSync(`${OUT}/monban-${pick}-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`${pick}-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

if (TASK === 'monban-thick') { // P2 side (and optionally back) re-made with a THICKER body; env ANIMALS = 'side' | 'back' | 'side,back'. refs: P2 front (identity) + old side (pose) [+ new side for back]
  const TAG = process.env.THICK_TAG || 'thick2';
  let est = 10;
  const PR = 'design/concepts/moon/profile-art';
  const rd = async (f) => sharp(f).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer();
  const front = await rd(DRY ? 'scripts/profileart/monban-ref.webp' : `${PR}/monban-P2.webp`);
  const oldSide = await rd(DRY ? 'scripts/profileart/monban-ref.webp' : `${PR}/${TAG === 'thick2' ? 'monban-P2-side-thick1' : 'monban-P2-side'}.webp`);
  const THICK = 'BODY VOLUME (IMPORTANT, this is the whole point of this picture): the body must be a little THICKER from front to back than a slim cut-out' + (TAG === 'thick2' ? ' but SLIMMER than the second reference, which is too fat: reduce its body depth by about 20 percent, and make it a true orthographic profile (hood opening and eye facing exactly left, not turned toward the camera)' : '') + '. The front-to-back depth of the robe (measured at the widest point of the whole figure, including the flared hem) is about 80 percent of the front view width, and the torso/chest depth is about 60 percent of the front torso width: a soft, rounded, plump cocoon-like robe volume, like a rounded egg or a bell, NOT a slim flat cut-out. The hood is a little deeper front to back, the shoulders and chest are rounded and full, the sleeves are full and puffy, and the skirt is fuller and bulges gently at the front and the back before flaring at the hem. The silhouette from the side is a big soft rounded shape. ';
  const SAME = 'This is the SAME character as in the first reference picture (the front view): EXACTLY the same height, same scale, same colours, same trim and same pose. The second reference picture is a previous side view, use it only for the pose, the camera angle and the facing direction (character facing to the picture\'s left), but draw the body much THICKER as described. ';
  const VIEWS = {
    side: ['side', 'VIEW: a pure SIDE view (profile, character facing to the picture\'s left), a turnaround reference. The hood is a deep rounded cowl with the dark plum opening and the golden eye emblem just visible at the opening edge; sleeves hang at the side, full and puffy; the planet pendant is visible at the chest, the banner panel runs down the front, the robe hem flares. '],
    back: ['back', 'VIEW: a pure BACK view (seen from behind, turnaround reference): the closed back of the hood (cream border with gold trim, NO opening seen, no eye), the back of the lavender robe with a plain vertical lavender panel with a few small gold stars down the centre back, wide full sleeves hanging at the sides, tassels at the hem. Same width and height as the front view. '],
  };
  const ids = (process.env.ANIMALS || 'side').split(',').map((x) => x.trim());
  let newSide = null;
  for (const id of ids) {
    const [, vtxt] = VIEWS[id] || [];
    if (!vtxt) { log(`unknown view ${id}`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const refs = [uri(front), uri(oldSide)];
      if (id === 'back') { try { refs[1] = uri(await rd(`${PR}/monban-P2-side-${TAG}.webp`)); } catch { /* no new side yet */ } }
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: `${SAME}${MB_ID}${MB_P.P2[1]}${THICK}${vtxt}${MB_BASE}${MB_STYLE}`, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'inside' }).webp({ quality: 88 }).toBuffer();
      writeFileSync(`${OUT}/monban-P2-${id}-${TAG}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`P2-${id}-${TAG}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

if (TASK === 'monban-side2') { // TRUE orthographic side view of P2, 4 strategies; env ANIMALS = 'S1,S2,S3,S4' (subset to re-roll). refs: P2 front + P2 back [+ silhouette guide for S4]
  let est = 10.8;
  const PR = 'design/concepts/moon/profile-art';
  const rd = async (f) => sharp(f).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer();
  const front = await rd(DRY ? 'scripts/profileart/monban-ref.webp' : `${PR}/monban-P2.webp`);
  const back = await rd(DRY ? 'scripts/profileart/monban-ref.webp' : `${PR}/monban-P2-back.webp`);
  const guide = await rd('scripts/profileart/monban-side-guide.webp');
  const VOL = 'BODY VOLUME: the front-to-back depth of the whole figure (widest at the hem and the sleeves) is about 62 percent of the front view width (clearly narrower than the front view, a modest natural depth, NOT bloated and NOT fat), a soft bell / cocoon shape: the hood is a deep rounded cowl seen from the side, the chest is rounded, the skirt flares in a soft bell from the waist to the hem like a gentle cone, slightly fuller at the back than at the front. The figure is a true flat orthographic projection: no perspective, no three-quarter turn, the shoulders are NOT turned toward the camera. ';
  const PROF = (dir) => `VIEW: an exact orthographic SIDE PROFILE, the camera is placed exactly 90 degrees to the ${dir === 'left' ? 'right' : 'left'} of the front view, so the whole character faces to the ${dir.toUpperCase()} side of the picture and we see only the ${dir === 'left' ? 'left' : 'right'}-hand-side silhouette of the figure (a turnaround side view). The hood is seen as a deep cowl in profile: its open front edge is a cream curved rim on the ${dir} side, the dark plum interior is only a narrow crescent just behind that rim, and the golden eye emblem is NOT visible from the side (at most a hint of the gold ornament at the rim). Exactly ONE wide bell sleeve is seen in profile in the middle of the body, hanging down with its cream cuff and gold laurel trim, with the dark plum paw peeking out of the sleeve end toward the front. The front panel of the robe (cream with the lavender banner with gold stars) is seen only edge-on as a THIN vertical strip along the front edge of the body on the ${dir} side, with the small gold tassel at the hem; the planet pendant is barely visible as a tiny bit at the chest edge. The back of the body is the plain lavender robe with the closed rounded back of the hood. `;
  const SAME = 'This is the SAME character as in the reference pictures (the first is the FRONT view, the second is the BACK view of the same turnaround sheet): EXACTLY the same height, scale, line weight and line style, colours, trim, gouache and watercolour style as the front and back views. ';
  const GUIDE = 'The third reference picture is a plain silhouette GUIDE (a simple flat shape, not a style reference): follow its outline for the side silhouette (the hood, the bell body, the sleeve position, the thin front strip, the skirt flare and its front-to-back depth) but paint the character in the style, colours and trim of the front and back views, do NOT copy the flat guide colours, no guide lines in the result. ';
  const TS = {
    S1: { size: [1024, 1536], refs: [front, back], text: `${SAME}${MB_ID}${MB_P.P2[1]}${VOL}${PROF('left')}${MB_BASE}${MB_STYLE}` },
    S2: { size: [1024, 1536], refs: [front, back], text: `${SAME}${MB_ID}${MB_P.P2[1]}${VOL}${PROF('right')}${MB_BASE}${MB_STYLE}` },
    S3: { size: [1536, 1024], refs: [front, back], text: `${SAME}A character TURNAROUND SHEET in ONE landscape image: three full-body views of the same character side by side, all exactly the same height and the same scale, standing on the same invisible ground line, evenly spaced, on a plain flat warm cream background (#f3ead8): LEFT = the front view (as in the first reference), CENTRE = an exact orthographic SIDE PROFILE facing LEFT, RIGHT = the back view (as in the second reference). ${MB_ID}${MB_P.P2[1]}${VOL}${PROF('left').replace('VIEW:', 'THE CENTRE VIEW:')}Each figure is fully visible head to hem with a margin, no floor, no cast shadow, no scenery, NO glow, no text, no letters, no labels. ${MB_STYLE}` },
    S4: { size: [1024, 1536], refs: [front, back, guide], text: `${SAME}${GUIDE}${MB_ID}${MB_P.P2[1]}${VOL}${PROF('left')}${MB_BASE}${MB_STYLE}` },
  };
  const ids = (process.env.ANIMALS || 'S1,S2,S3,S4').split(',').map((x) => x.trim());
  for (const id of ids) {
    const t = TS[id];
    if (!t) { log(`unknown ${id}`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    if (DRY) { log(`${id}: DRY estimate ¥${est} (${t.refs.length} refs, ${t.size.join('x')}, prompt ${t.text.length} chars)`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: t.text, width: t.size[0], height: t.size[1], numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: t.refs.map(uri) } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(t.size[0], t.size[1], { fit: 'inside' }).webp({ quality: 88 }).toBuffer();
      writeFileSync(`${OUT}/monban-P2-side2-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`P2-side2-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}


if (TASK === 'monban-float') { // MONBAN FLOATING: shorter hem, hovering. FL1 = no feet, FL2 = boots only. For each id: FRONT (refs P2 front + S3 side) then SIDE (refs new front + S3 side). env ANIMALS = 'FL1,FL2' (subset to re-roll)
  let est = 10.8;
  const PR = 'design/concepts/moon/profile-art';
  const rd = async (f) => sharp(f).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer();
  const front0 = await rd(DRY ? 'scripts/profileart/monban-ref.webp' : `${PR}/monban-P2.webp`);
  const side0 = await rd('scripts/profileart/refs/monban-S3-side.webp');
  const SAMEF = 'The FIRST reference picture is the approved FRONT view of this character (identity, colours, trim, style, proportion) and the SECOND reference is its approved true SIDE view (silhouette, depth); keep the SAME character, the SAME 2.6-head proportion, the SAME hood, face-emblem, sleeves, pendant, banner, tassels, colours, line weight and gouache style, and the same overall figure height. ';
  const HEM = 'CHANGE: the long skirt-like robe hem is now MUCH SHORTER, ending about at knee height of the former robe (the figure loses roughly the lower 22 percent of its robe length), as a soft, gently flared BELL hem with its cream border band, a few small gold tassels at the hem, the hem fluttering very slightly as if lifted by a faint breeze. The whole figure FLOATS in the air: it hovers above the ground by about half of its body width, as a gentle floating spirit. Because the figure is lifted, the total height from the top of the hood to the ground stays about the same as before (hem gap included). ';
  const SHADOW = 'On the ground below the figure there is ONE soft flat pale grey-lavender elliptical contact shadow (watercolour wash, no glow) that shows the figure hovers; the ground is otherwise just the plain cream background with no floor line. ';
  const FEET = {
    FL1: 'NO LEGS and NO FEET AT ALL: nothing is visible below the hem, only empty air between the hem and the shadow; a floating spirit that has no lower body. ',
    FL2: 'BOOTS ONLY: exactly two small brown leather boots (round toe, slightly chunky, simple straps or plain, a warm brown with a thin darker outline, the same kind of boots a cute animal character wears) float just BELOW the hem, side by side, with NO LEGS, NO ankles and NO socks visible: there is empty air between the hem and the boots and the boots seem to hover by themselves under the robe. Under the boots there is the soft contact shadow on the ground. '
  };
  const VIEWF = 'FULL BODY, centred, straight-on FRONT view, perfectly symmetrical, arms relaxed, whole figure fully visible from the hood top to the shadow with a margin, plain flat warm cream background (#f3ead8), no scenery, NO glow, NO bloom, no text, no letters. ';
  const VIEWS = 'an exact orthographic SIDE PROFILE of the same floating figure facing LEFT, the same view, scale, depth (about 66 percent of the front width), hood-as-deep-cowl, single sleeve with paw, thin edge-on front banner strip with tassel, as in the SECOND reference; true flat orthographic projection, no three-quarter turn; FULL BODY with the same height, same scale and the same hover gap as the front view, plain flat warm cream background (#f3ead8), the contact shadow is a flat ellipse seen from the side as a thin low oval, no scenery, NO glow, no text. ';
  const ids = (process.env.ANIMALS || 'FL1,FL2').split(',').map((x) => x.trim());
  for (const id of ids) {
    if (!FEET[id]) { log(`unknown ${id}`); continue; }
    let front = null;
    for (const view of ['front', 'side']) {
      if (spent + est > CAP) { log(`${id}-${view}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); break; }
      const refs = view === 'front' ? [front0, side0] : [front || front0, side0];
      const text = view === 'front'
        ? `${MB_ID}${MB_P.P2[1]}${SAMEF}${HEM}${FEET[id]}${SHADOW}${VIEWF}${MB_STYLE}`
        : `${MB_ID}${MB_P.P2[1]}The FIRST reference picture is the NEW floating FRONT view of this character (shortened hem, hovering); the SECOND reference is the OLD standing side profile (use only its side silhouette style, depth and hood shape, NOT its long hem and NOT its ground contact). Draw ${VIEWS}${HEM}${FEET[id]}${SHADOW}${MB_STYLE}`;
      if (DRY) { log(`${id}-${view}: DRY estimate ¥${est} (${refs.length} refs, 1024x1536, prompt ${text.length} chars)`); spent += est; continue; }
      try {
        const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: text, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs.map(uri) } });
        spent += g.yen; est = Math.max(est, g.yen + 0.2);
        const out = await sharp(g.buf).resize(1024, 1536, { fit: 'inside' }).webp({ quality: 88 }).toBuffer();
        writeFileSync(`${OUT}/monban-float-${id}-${view}.webp`, out);
        if (view === 'front') front = await rd(out);
        costs.push({ id: `${id}-${view}`, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
        log(`float-${id}-${view}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
      } catch (e) { log(`${id}-${view}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
    }
  }
}


if (TASK === 'monban-fl3') { // FL1 floating MONBAN: ONE 3-view turnaround sheet (front, side, back), no shadow, for the 3D build. env ANIMALS = attempt tags 'A1,A2' (A2 = stricter wording); refs: FL1 front + FL1 side + P2 back
  let est = 10.8;
  const PR = 'design/concepts/moon/profile-art';
  const rd = async (f) => sharp(f).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer();
  const refs = [await rd(DRY ? 'scripts/profileart/monban-ref.webp' : `${PR}/monban-float-FL1-front.webp`), await rd(DRY ? 'scripts/profileart/monban-ref.webp' : `${PR}/monban-float-FL1-side.webp`), await rd(DRY ? 'scripts/profileart/monban-ref.webp' : `${PR}/monban-P2-back.webp`)];
  const SAMEFL = 'The FIRST reference picture is the approved FRONT view of this FLOATING character, the SECOND is its approved SIDE view, the THIRD is the BACK view of the older standing version (use the third only for how the back looks: closed hood with trim, plain lavender panel with gold stars down the centre back, wide sleeves; but draw it with the SHORT floating hem of the first two). Keep EXACTLY the same character, colours, trim, line weight and gouache style, the same short softly flared bell hem, the same hood, eye emblem, sleeves with paws, banner, pendant, tassels. ';
  const SHEET = 'A character TURNAROUND SHEET in ONE landscape image: three full-body views of the same floating figure side by side, all EXACTLY the same height and the same scale, at the same height above the ground, evenly spaced, on a plain flat warm cream background (#f3ead8): LEFT = the front view (as in the first reference), CENTRE = an exact orthographic SIDE PROFILE facing LEFT (as in the second reference, depth about 66 percent of the front width, hood a deep cowl in profile, one sleeve with a paw, a thin edge-on front banner strip, pendant at the chest edge), RIGHT = the BACK view (closed hood, back of the robe with the lavender star panel, no eye). ';
  const FLOAT = 'The figure hovers, it has NO LEGS and NO FEET and nothing at all below the hem. IMPORTANT for 3D modelling: draw NO ground shadow, NO floor line, NO contact shadow, NO ground at all, only the plain cream background under the hovering figure. All gold tassels hang from the hem or sleeves and END at or above the lower hem edge line: none hangs below the hem, none is detached. The hem is a clean closed bell with an even edge. ';
  const STRICT = 'Make the three views as identical in height as possible (the hood tops on one line and the hem edges on one line), flat orthographic, no perspective, no three-quarter turns. ';
  const T = { A1: `${SAMEFL}${SHEET}${FLOAT}${MB_ID}${MB_STYLE}`, A2: `${SAMEFL}${SHEET}${FLOAT}${STRICT}${MB_ID}${MB_STYLE}`, A3: `${SAMEFL}${SHEET}${FLOAT}${STRICT}No text, no labels, no guide lines. ${MB_ID}${MB_STYLE}` };
  for (const id of (process.env.ANIMALS || 'A1').split(',').map((x) => x.trim())) {
    if (!T[id]) { log(`unknown ${id}`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    if (DRY) { log(`${id}: DRY estimate ¥${est} (3 refs, 1536x1024, prompt ${T[id].length} chars)`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: T[id], width: 1536, height: 1024, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs.map(uri) } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1536, 1024, { fit: 'inside' }).webp({ quality: 88 }).toBuffer();
      writeFileSync(`${OUT}/monban-float-FL1-sheet-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`float-FL1-sheet-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- SWIRL: TEST, every animal gets the fox's blue cheek spirals. ref 1 = the animal itself (edit target), ref 2 = fox face crop (swirl style only). env ANIMALS = subset e.g. wolf,cat,tiger ; ids wolf,sheep,dog,bear,cat,rabbit,panda,tiger ----
if (TASK === 'swirl') {
  const { readFileSync } = await import('node:fs');
  let est = 14.3;
  const R = 'scripts/profileart/refs/';
  const N = {
    wolf: 'On the wolf the swirls sit on the cream cheek fur.',
    sheep: 'On the sheep the swirls sit on the rosy brown cheeks; make them a LITTLE lighter-edged blue so they stay visible on the dark brown face.',
    dog: 'On the dog the swirls sit on the cheeks.',
    bear: 'On the bear the swirls sit on the cheeks; if the fur there is dark, paint them in the same blue with a thin light cream outline so they stay clearly visible.',
    cat: 'On the cat the swirls sit on the fluffy cream cheeks, between the tabby stripes and the whiskers.',
    rabbit: 'On the rabbit the swirls sit on the cheeks, on or right beside the pink blush marks.',
    panda: 'On the panda the swirls sit on the WHITE cheek fur below the black eye patches, outside the muzzle, never on the black patches.',
    tiger: 'On the tiger the swirls sit on the pale cream cheek patch below the sunglasses (not on the orange stripes); add a thin light cream outline to each swirl so it stays clearly visible next to the dark stripes.',
  };
  const prompt = (id) => `EDIT the FIRST reference picture: keep EVERYTHING exactly the same (same character, same identity, same face, same markings and stripes, same proportions, same pose, same robe, same colours, same boots, same tail, same drawing touch, same cream background, same position and size in the picture, same sunglasses). The ONLY change: add ONE small BLUE SPIRAL SWIRL painted on EACH cheek, a mirror pair, exactly like the two cheek swirls of the fox in the SECOND reference picture (copy only the style of those swirls: a simple round spiral of about two turns, drawn with a soft slightly hand-painted brush stroke, the same cobalt blue as the round blue gem clasp of the robe, small, about as wide as one third of a sunglasses lens). Place each swirl on the cheek below and slightly outside the sunglasses, beside the muzzle, symmetrical left and right. ${N[id]} Do NOT add a mark on the forehead, do NOT paint anything else, do NOT change or redraw anything else; the second picture is a fox and only its swirl style is to be copied, nothing of its body, colours or costume. No glow, no blur, no text. `;
  const ids = (process.env.ANIMALS || 'wolf,cat,tiger,sheep,dog,bear,rabbit,panda').split(',');
  for (const id of ids) {
    if (!N[id]) { log(`swirl-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    const refs = [`swirl-${id}.jpg`, 'swirl-foxface.jpg'].map((f) => uri(readFileSync(R + f)));
    writeFileSync(`${OUT}/prompt-swirl-${id}.txt`, prompt(id));
    if (DRY) { log(`${id}: DRY estimate ¥${est} (${refs.length} refs)`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(id), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/swirl-${id}${process.env.VAR_SUFFIX || ''}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`swirl-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`swirl-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- MF: subtle male-ish (M) / female-ish (F) variants of an approved animal. ref = the approved neutral base image (only reference). env ANIMALS = subset e.g. cat-M,cat-F ----
if (TASK === 'mf') {
  const { readFileSync } = await import('node:fs');
  let est = 14.2;
  const R = 'scripts/profileart/refs/';
  const A = { cat: 'the lavender-robed tabby CAT', wolf: 'the blue-grey WOLF pup with its crescent moon mark', bear: 'the BEAR' };
  const ANIMAL_CUE = {
    cat: { M: 'the tabby stripes and the forehead mark a little bolder and darker, the two pointed ears a little larger', F: 'the tabby stripes a little softer and lighter, the cheek fur a touch longer and fluffier' },
    wolf: { M: 'the moon mark and the grey fur shading a little bolder, the two pointed ears a little larger, a slightly fuller cheek-fur ruff', F: 'the fur a touch longer and fluffier, the cream cheek fur softer and fuller' },
    bear: { M: 'the two round ears a little larger and the brow and muzzle shading a touch bolder', F: 'the two round ears a little smaller and rounder, the fur a touch fluffier' },
  };
  const CUE = {
    M: (a) => `MALE-ISH, but only VERY SLIGHTLY (about 10 percent, nobody should call it a "boy version" at first glance): the shoulders and chest a LITTLE broader and the neck a little sturdier; a slightly squarer, sturdier jaw and a slightly fuller cheek-fur ruff; ${ANIMAL_CUE[a].M}; the robe hem a little SHORTER and straighter (hanging straight down, no flare) with a plainer, slightly narrower lattice trim; no accessory, no charm.`,
    F: (a) => `FEMALE-ISH, but only VERY SLIGHTLY (about 10 percent, nobody should call it a "girl version" at first glance, not a princess, no heavy make-up, no bow on the head): slightly softer, rounder, fuller cheeks and a slightly smaller, shorter muzzle; ${ANIMAL_CUE[a].F}; short soft little eyelash-like curved marks at the outer corners beside the sunglasses (small, fine, delicate, only 2 or 3 short strokes per side); a hint more pink blush on the cheeks; the robe hem a little LONGER and slightly more FLARED, a gentle A-line; and ONE tiny charm only: a small cream-and-pink flower (or tiny ribbon) tucked beside the blue gem clasp at the collar.`,
  };
  const prompt = (a, s) => `EDIT the reference picture: it shows ${A[a]} in a hooded robe with sunglasses. Keep EVERYTHING exactly the same: the same character and identity, the same face and markings, the same colours, the same proportion (about 3.8 heads tall), the same standing pose, the same arm position, the same round gold-rimmed black sunglasses, the same robe colour, the same cream diamond-lattice trim, the same blue gem clasp and two blue tassels, the same dark trousers, the same brown boots, the same tail, the same hood-down construction, the same drawing touch (soft felt-like fur with fine hand-drawn pencil and gouache strokes, delicate brown pencil outline, old storybook look, paper grain), the same plain cream background and the same position and size in the picture. CHANGE ONLY these SUBTLE cues: ${CUE[s](a)} The difference to the reference must be SMALL and gentle: put it side by side and it is clearly the same character, only a slightly ${s === 'M' ? 'sturdier, more mature' : 'softer, more delicate'} version. Do not change anything else. Whole figure inside the picture with the same margin. NO glow, NO bloom, NO blur, no text, no letters, no watermark, never a photograph, never a 3D render, not flat vector art. `;
  const ids = (process.env.ANIMALS || 'cat-M,cat-F,wolf-M,wolf-F,bear-M,bear-F').split(',');
  for (const id of ids) {
    const [a, s] = id.split('-');
    if (!A[a] || !CUE[s]) { log(`mf-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    const refs = [uri(readFileSync(R + `mf-base-${a}.jpg`))];
    writeFileSync(`${OUT}/prompt-mf-${id}.txt`, prompt(a, s));
    if (DRY) { log(`${id}: DRY estimate ¥${est} (${refs.length} refs)`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(a, s), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/mf-${id}${process.env.VAR_SUFFIX || ''}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`mf-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`mf-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- MARKS: per-animal signature marks in colours that suit the animal (owner: blue swirl unnatural). refs: original approved image (+ fox face crop for the swirl style on wolf/bear/dog). env ANIMALS = subset, ids wolf,bear,dog,cat,rabbit,panda,tiger,sheep,sheep2,tiger2 ----
if (TASK === 'marks') {
  const { readFileSync } = await import('node:fs');
  let est = 9.6;
  const R = 'scripts/profileart/refs/';
  const SW = 'a small simple spiral of about two turns, drawn with a soft slightly hand-painted brush stroke, small (about one third of a sunglasses lens wide), NOT saturated, blending into the fur like gouache, ';
  const M = {
    wolf: [`Add ONE small SPIRAL SWIRL on EACH cheek (a mirror pair), in a soft PALE SILVER-WHITE with a hint of moon blue-grey (slightly lighter than the surrounding fur so it shows on the cream cheeks, with a faint thin slate-grey edge), ${SW}placed on the cheek below and slightly outside the sunglasses. The swirl style is like the cheek swirls of the fox in the SECOND reference picture, but NOT blue and NOT saturated. No other new mark. `, true],
    bear: [`Add ONE small SPIRAL SWIRL on EACH cheek (a mirror pair), in a warm GOLDEN-TAN / honey cream (lighter than the brown fur, with a faint thin darker chestnut edge), ${SW}placed on the cheek below and slightly outside the sunglasses. The swirl style is like the cheek swirls of the fox in the SECOND reference picture, but NOT blue and NOT saturated. No other new mark. `, true],
    dog: [`Add ONE small SPIRAL SWIRL on EACH cheek (a mirror pair), in a soft CREAM-CARAMEL colour (a warm light caramel that shows against the fur, with a faint thin darker brown edge), ${SW}placed on the cheek below and slightly outside the sunglasses. The swirl style is like the cheek swirls of the fox in the SECOND reference picture, but NOT blue and NOT saturated. No other new mark. `, true],
    cat: ['Add a few small SOFT GREY-LAVENDER tabby marks on the forehead arranged as a small tabby "M" cluster with a TINY CRESCENT MOON in the middle (the same grey-lavender as its stripes, a little deeper), and 3 tiny whisker-dot freckles on each cheek in dark grey-brown beside the muzzle. NO swirls, nothing blue. '],
    rabbit: ['Add a small soft PINK four-petal CLOVER (or heart-shaped petal) mark on the forehead in a gentle sakura pink, and a few TINY pink dots (2 or 3) on each cheek next to its existing pink blush marks. NO swirls, nothing blue. '],
    panda: ['Add a small pair of dark GREEN BAMBOO LEAVES (two slim leaves forming a small V) on the white forehead in a muted deep bamboo green, and 2 or 3 tiny soft grey dots on each white cheek below the black eye patches. NO swirls, nothing blue. '],
    tiger: ['Add a small crown-like cluster of 3 short bold-soft DARK BROWN stripe marks on the forehead (a little neater than the existing forehead stripes, like a small crown), and 2 short soft dark brown stripe marks on each cheek in the same brown as its stripes. NO swirls, nothing blue, no letters or kanji. '],
    sheep: ['Add a tiny curled-wool SPIRAL in warm ROSE (soft dusty rose pink, small, hand-painted) on the forehead on the cream wool just above the sunglasses, and two or three tiny rosy-pink dots on each cheek (on the dark brown face, soft rose colour so they show). NO blue. '],
    sheep2: ['Add a small soft CLOUD-shaped mark (a tiny puffy cloud of three bumps) in warm ROSE-PINK on the forehead on the cream wool just above the sunglasses, and a soft rosy blush patch on each cheek (a lighter rose pink that shows against the dark brown face). NO blue. '],
    tiger2: ['Add on each cheek a small soft cream-white whisker-spot cluster edged with a thin dark brown line (three tiny dots) and a single small dark brown FLAME-like stripe mark in the centre of the forehead, in the same brown as its stripes. NO swirls, nothing blue, no letters or kanji. '],
  };
  const base = (id) => id.replace(/2$/, '');
  const prompt = (id) => `EDIT the FIRST reference picture: keep EVERYTHING exactly the same (same character, identity, face, existing markings and stripes, proportions, pose, robe, colours, blue clasp and tassels, boots, tail, drawing touch, cream background, position and size in the picture, same sunglasses). The ONLY change is a small new face mark, hand-painted in the same soft storybook gouache touch, small, tasteful, in colours that belong to this animal, never overlapping the sunglasses: ${M[id][0]}Do NOT change or redraw anything else. ${M[id][1] ? 'The second picture is a fox: copy ONLY the swirl shape and painted style from its cheeks, never its colours, body or costume. ' : ''}No glow, no blur, no text. `;
  const ids = (process.env.ANIMALS || 'wolf,cat,tiger,bear,dog,rabbit,panda,sheep').split(',');
  for (const id of ids) {
    if (!M[id]) { log(`marks-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    const refs = [`swirl-${base(id)}.jpg`, ...(M[id][1] ? ['swirl-foxface.jpg'] : [])].map((f) => uri(readFileSync(R + f)));
    writeFileSync(`${OUT}/prompt-marks-${id}.txt`, prompt(id));
    if (DRY) { log(`${id}: DRY estimate ¥${est} (${refs.length} refs)`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(id), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/marks-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`marks-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`marks-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- GIRLS: cute-for-girls edits (cat, rabbit, sheep, panda a/b/c) + 3 new girl-friendly animals (squirrel, deer, koala). env ANIMALS = subset ----
if (TASK === 'girls') {
  const { readFileSync } = await import('node:fs');
  let est = 9.6;
  const R = 'scripts/profileart/refs/';
  const KEEP = 'keep EVERYTHING else exactly the same (same character, identity, proportions, pose, arms, robe colour and trim, blue gem clasp and tassels, trousers, boots, tail, sunglasses, drawing touch, cream background, position and size in the picture). ';
  const EDIT = (what) => `EDIT the FIRST reference picture: ${KEEP}Make only these changes, soft, hand-painted in the same storybook gouache touch, cute and tasteful, never overlapping or changing the sunglasses: ${what} Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  const LASH = 'a few (2 or 3) short, fine, gently curved eyelash strokes at the OUTER top corner of each sunglasses lens on both sides, in dark brown, delicate';
  const E = {
    cat: [['girls-cat.jpg'], EDIT(`this cat already has gentle lashes, a faint blush and a tiny flower at the clasp: keep those. Remove the three tiny whisker-dot freckles on each cheek beside the muzzle (the whiskers themselves stay). Do not add any forehead mark. Make the cheek blush a LITTLE warmer, a soft rosy-red glow on each cheek, slightly stronger than now but still gentle. Optionally, ONLY if it looks cute, a tiny soft grey-lavender crescent moon on the forehead; otherwise nothing there.`)],
    rabbit: [['girls-rabbit.jpg'], EDIT(`remove the two small brown eyebrow dashes above the sunglasses completely (clean fur there, no eyebrows, no marks on the forehead). Keep the two soft round pink cheek blushes but make them a little warmer, a soft rosy-red, with NOTHING around them (no dots, no spots). Add ${LASH}. No forehead mark of any kind.`)],
    sheep: [['girls-sheep.jpg'], EDIT(`keep the tiny rose wool curl on the forehead exactly. Remove ALL the small dots / spots on the cheeks. Keep or add only one soft round, smooth rose blush on each dark cheek, as a soft blended patch with NO spots or dots inside or around it. Nothing else changes.`)],
    'panda-a': [['girls-panda.jpg'], EDIT(`REDESIGN the panda face to look much cuter to girls, keeping the same family construction: a rounder, softer, fluffier head with fuller round cheeks and a fluffy cheek ruff; SMALLER, softer black eye patches that wrap gently around the sunglasses (rounded, slightly tilted, with soft fuzzy edges, much less black than now); the inside of both round ears soft PINK (with the black ear outer); a soft pink blush on each white cheek; a small, shorter muzzle with a tiny black nose; ${LASH}; remove the green bamboo leaves on the forehead and the grey cheek dots, nothing on the forehead. The body, robe, hands and boots stay.`)],
    'panda-b': [['girls-panda.jpg'], EDIT(`REDESIGN the panda face to look much cuter to girls: a very round, plush, chubby face, big full rounded cheeks, a tiny short muzzle; the black eye patches become small, soft, round dark-grey smudges that sit only around the sunglasses like soft rings (light, fuzzy), the ears round with soft pink insides; a gentle rosy blush on both cheeks; ${LASH}; and ONE tiny charm: a small green BAMBOO-LEAF pair tucked beside the blue gem clasp at the collar (small, delicate). No marks on the forehead, no cheek dots. Body, robe, hands, boots stay.`)],
    'panda-c': [['girls-panda.jpg'], EDIT(`REDESIGN the panda face to look much cuter to girls: a fluffy, cloud-like, extra-soft head with a big fluffy cheek ruff on both sides, round soft cheeks; the eye patches become soft warm dark-brown-grey patches (not harsh black) shaped like gentle teardrops around the sunglasses, fading softly at the edges; a heart-shaped tiny pink-black nose; pink inner ears; a faint pink blush; ${LASH}; plus a tiny green bamboo leaf pair tucked behind one ear at the side of the head like a hair accessory (small). Nothing on the forehead. Body, robe, hands, boots stay.`)],
  };
  const NEWA = {
    squirrel: 'a SQUIRREL (a real animal with a full furry squirrel face, a small pink nose, soft rounded cheeks) in warm RED-BROWN fur with a cream muzzle, chest and belly, TWO pointed upright ears each topped with a tuft of long dark brown fur (classic squirrel ear tufts) with soft pink insides, and a BIG fluffy curled bushy tail, as tall as the body, curling up behind the robe and clearly visible beside it. Robe colour: soft BUTTER-CREAM yellow-gold (a warm pale yellow, clearly different from the references). ',
    deer: 'a FAWN (a baby deer, a real animal with a full furry deer face, a small dark nose, soft rounded cheeks) in warm CARAMEL-TAWNY fur with a cream muzzle and chest, a few soft CREAM-WHITE SPOTS on the forehead and cheeks, two LARGE leaf-shaped ears pointing out to the sides, with soft pink insides and a cream rim, two tiny antler NUBS between the ears (very small, soft), and a short small cream-white tail tip visible behind the robe. Robe colour: soft SAGE-MINT green with a hint of blue (distinct from the references). ',
    koala: 'a KOALA (a real animal with a full furry koala face, a big rounded dark-grey nose, soft round cheeks) in soft SILVER-GREY fur with a cream belly, and two HUGE ROUND very FLUFFY ears set high on the sides of the head, covered with long cream-white tufted fur (white fur fringe on the rim, soft grey-pink insides), no visible tail. Robe colour: soft PEACH-APRICOT (distinct from the references). ',
  };
  const newPrompt = (id) => `Draw ONE full-body FINAL character illustration, front-facing, hood down: ${NEWA[id]}CUTE-FOR-GIRLS CUES: a soft rosy blush on both cheeks, a gentle round friendly look, and a few (2 or 3) short fine curved eyelash strokes at the outer top corner of each sunglasses lens. REFERENCES: the pictures are the approved members of the same family (the WOLF, the SHEEP, the CAT with gentle lashes). Copy their drawing touch EXACTLY as if drawn by the same hand on the same day: soft felt-like fur with many fine hand-drawn pencil and gouache fur strokes, delicate fine brown pencil outline, old-storybook look, paper grain, soft warm lighting, the same cream background. The same proportion as them: about 3.8 heads tall, standing straight, small friendly closed smile, arms hanging relaxed at the sides. The same costume construction: round gold-rimmed black sunglasses (same size and style), an open hooded robe in ONE soft colour with the hood DOWN behind the neck and a cream diamond-lattice trim along hem, sleeve cuffs, front opening and hood edge, a round blue gem clasp at the collar with two blue tassels hanging down the chest, dark charcoal-grey felt trousers, brown leather boots of the same shape. Do NOT copy the other animals' own features, colours, ears or tails. Whole figure from ear tips to boots and the whole tail inside the picture with a comfortable margin. Plain flat soft cream background, no ground, no shadow, no props, NO glow, NO bloom, NO blur, no text, no watermark, never a photograph, never a 3D render, not flat vector art. `;
  const ids = (process.env.ANIMALS || 'cat,rabbit,sheep,panda-a,panda-b,panda-c,squirrel,deer,koala').split(',');
  for (const id of ids) {
    if (!E[id] && !NEWA[id]) { log(`girls-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    const files = E[id] ? E[id][0] : ['family2-wolf-T1.jpg', 'family2-sheep-T1.jpg', 'girls-cat.jpg'];
    const pr = E[id] ? E[id][1] : newPrompt(id);
    const refs = files.map((f) => uri(readFileSync(R + f)));
    writeFileSync(`${OUT}/prompt-girls-${id}.txt`, pr);
    if (DRY) { log(`${id}: DRY estimate ¥${est} (${refs.length} refs)`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: pr, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/girls-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`girls-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`girls-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- CLASP: soft clasp colours on the final set (pale pink-pearl gem, pale-gold setting, cream/pale-gold tassels); cat also loses the brow-like marks. env ANIMALS = subset (wolf,rabbit tests first) ----
if (TASK === 'clasp') {
  const { readFileSync } = await import('node:fs');
  let est = 9.6;
  const R = 'scripts/profileart/refs/';
  const ids = (process.env.ANIMALS || 'wolf,rabbit,bear,dog,cat,sheep,tiger,deer,fox').split(',');
  const prompt = (id) => `EDIT the reference picture: keep EVERYTHING exactly the same (same character, identity, face and all markings${id === 'fox' ? ' including its blue cheek swirls, blue forehead leaf mark and blue ear insides' : ''}, proportions, pose, robe colour and trim, trousers, boots, tail, sunglasses, drawing touch, cream background, position and size in the picture). The ONLY change is the colour of the chest clasp and its cords: the round BLUE gem at the collar becomes a soft PALE PINK PEARL gem (a gentle pearly blush pink with a small white highlight, still clearly visible against the robe) in a thin PALE-GOLD setting; the small beads on the cords become cream and pale gold, and the two hanging BLUE TASSELS become CREAM / PALE-GOLD tassels (soft cream with pale gold threads). Same size, shape and position as before. There must be NO blue left on the clasp, cords or tassels. ${id === 'cat' ? 'Keep the tiny pink-and-cream flower next to the clasp. ALSO remove the brow-like marks: the short slanted tabby stripe marks right above each sunglasses lens and the small crescent mark on the forehead, so the fur above the sunglasses is clean (the tabby stripes on the sides of the head and the cheeks, the lashes and the rosy cheeks stay). ' : ''}Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  for (const id of ids) {
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    const refs = [uri(readFileSync(`${R}final-${id}.jpg`))];
    writeFileSync(`${OUT}/prompt-clasp-${id}.txt`, prompt(id));
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(id), width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/clasp-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`clasp-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`clasp-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- ROBE: recolour the robe body to the member colour assigned to the animal (edit on the latest clasp picture). env ANIMALS = subset ----
if (TASK === 'robe') {
  const { readFileSync } = await import('node:fs');
  let est = 9.0;
  const R = 'scripts/profileart/refs/';
  const C = {
    dog: ['WAKABA (a soft olive-sage yellow-green)', '#BCCC8B'],
    sheep: ['CORAL (a soft light apricot orange)', '#EFAF76'],
    deer: ['MINT (a soft fresh turquoise-mint)', '#6BC7C4'],
    tiger: ['SORA (a soft pale sky blue)', '#ADD8EF'],
  };
  const FOX = {
    'fox-a': 'a ROUNDER, puffier face: wider fuller cheeks with fluffy cheek fur, a SHORTER muzzle, a rounder forehead and a rounder soft head outline (like a plump round cat or rabbit face)',
    'fox-b': 'a clearly MUCH ROUNDER, chubby, plush face: very full wide round cheeks with fluffy cheek ruff, a very short small muzzle, a round dome forehead and a nearly circular head outline (the roundest, cutest version)',
  };
  const foxPrompt = (id) => `EDIT the reference picture (the white nine-tail fox): keep EVERYTHING else exactly the same (same character, the two blue spiral swirls on the cheeks, the blue three-leaf mark on the forehead, the blue ear insides, the tall pointed ears exactly as they are, the fan of fluffy white tails with pale orange tips exactly as they are, sunglasses, proportions, pose, trousers, boots, drawing touch, cream background, position and size, the cream diamond-lattice trim, the pale pink-pearl clasp gem in pale gold with cream and pale-gold cords and tassels). Two changes only: (1) the FACE becomes ${FOX[id]}; the swirls and the leaf mark move with the face and stay the same size, ears and tails do not change. (2) The robe body colour (coat fabric, sleeves, hood lining) becomes a clearly RED-leaning soft vermilion red (about #E0604F, warm and gentle, a pastel storybook red, definitely not coral-rose or salmon pink), keeping the felt-like texture and shading; the trim stays cream. Do NOT change anything else. NO glow, NO blur, no text, no watermark. `;
  const prompt = (id) => `EDIT the reference picture: keep EVERYTHING exactly the same (same character, identity, face and markings, proportions, pose, sunglasses, trousers, boots, tail, drawing touch, cream background, position and size in the picture, the cream diamond-lattice trim, the pale pink-pearl clasp gem with its pale-gold setting, the cream and pale-gold cords and tassels). The ONLY change: the main BODY COLOUR of the hooded robe (the coat fabric, the sleeves and the hood lining) becomes ${C[id][0]}, about ${C[id][1]} at mid-tone, soft and gentle (keep the felt-like texture and the shading of the fabric, only the hue changes). The cream trim must stay cream (with a very faint tint of the new colour at most). Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  const ids = (process.env.ANIMALS || 'dog,sheep,deer,tiger').split(',');
  for (const id of ids) {
    if (!C[id] && !FOX[id]) { log(`robe-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded (spent ¥${spent.toFixed(1)}, est ¥${est.toFixed(1)}), stopping`); continue; }
    const refs = [uri(readFileSync(`${R}robe-${id.replace(/-[ab]$/, '')}.jpg`))];
    const PR = FOX[id] ? foxPrompt(id) : prompt(id); writeFileSync(`${OUT}/prompt-robe-${id}.txt`, PR);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: PR, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/robe-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`robe-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`robe-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- NN: fox without forehead mark; rabbit and bear without nose + rounder mochi-like face outline. env ANIMALS = subset (fox,rabbit,bear) ----
if (TASK === 'nn') {
  const { readFileSync } = await import('node:fs');
  let est = 9.0;
  const R = 'scripts/profileart/refs/';
  const KEEP = 'keep EVERYTHING else exactly the same (same character, identity, proportions, pose, arms, robe colour and trim, clasp gem, cords and tassels, trousers, boots, tail, ears, sunglasses and lashes if any, drawing touch, cream background, position and size in the picture). ';
  const P = {
    fox: `EDIT the reference picture: ${KEEP}The ONLY change: remove the small blue three-leaf mark on the forehead completely (clean white fur there). Keep the blue cheek swirls, the blue ear insides, the nose and the round face exactly as they are. `,
    rabbit: `EDIT the reference picture: ${KEEP}Changes only on the FACE: remove the nose and its muzzle details ENTIRELY (no nose dot, no philtrum line, no muzzle shape; only the sunglasses, the rosy cheek blushes and the small curved smile remain), and make the face outline a smooth ROUND, mochi-like head and cheek contour (slightly wider, fuller cheeks, no pointed muzzle outline). The ears stay exactly as they are. `,
    bear: `EDIT the reference picture: ${KEEP}Changes only on the FACE: remove the nose and the cream muzzle patch ENTIRELY (no nose dot, no philtrum line, no muzzle shape; only the sunglasses, the cheek colour and the small curved smile remain, on plain fur), and make the face outline a smooth ROUND, mochi-like head and cheek contour (slightly wider, fuller cheeks, no muzzle bulge). The round ears stay exactly as they are, and the cheek swirls stay. `,
  };
  const ids = (process.env.ANIMALS || 'fox,rabbit,bear').split(',');
  for (const id of ids) {
    if (!P[id]) { log(`nn-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded, stopping`); continue; }
    const pr = P[id] + 'Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. ';
    const refs = [uri(readFileSync(`${R}nn-${id}.jpg`))];
    writeFileSync(`${OUT}/prompt-nn-${id}.txt`, pr);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: pr, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/nn-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`nn-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`nn-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- ROUND: even rounder heads for the no-nose rabbit and the fox (2 variants each). env ANIMALS = subset (rabbit-a,rabbit-b,fox-a,fox-b) ----
if (TASK === 'round') {
  const { readFileSync } = await import('node:fs');
  let est = 9.0;
  const R = 'scripts/profileart/refs/';
  const KEEP = 'keep EVERYTHING else exactly the same (same character, identity, ears exactly as they are, sunglasses and lashes, blush, smile, markings, proportions of the body, pose, arms, robe colour and trim, clasp, cords, tassels, trousers, boots, tail or tails exactly as they are and not wider, drawing touch, cream background, position and size). ';
  const LV = { a: 'a clearly ROUNDER head: a smooth, round, mochi-like head and cheek contour with fuller wider cheeks', b: 'a NEARLY CIRCULAR head, like a soft round mochi rice cake or a plush ball: a very smooth round contour, very full wide cheeks that bulge softly, a round dome forehead, the head a little wider than now (but still clearly a head on a normal neck-less small body, natural and cute, not a perfect ball)' };
  const P = {
    rabbit: (k) => `EDIT the reference picture: ${KEEP}The ONLY change is the shape of the face and head outline: ${LV[k]}; no nose and no muzzle protrusion (keep it noseless: only sunglasses, lashes, blush and small smile on plain white fur); the ears keep their size and are set on the rounder skull. `,
    fox: (k) => `EDIT the reference picture: ${KEEP}The ONLY change is the shape of the face and head outline: ${LV[k]}; the muzzle even shorter and smaller with the same small black nose; the two blue cheek swirls stay at the same size on the fuller cheeks, the blue ear insides stay, there is NO forehead mark. `,
  };
  const ids = (process.env.ANIMALS || 'rabbit-a,rabbit-b,fox-a,fox-b').split(',');
  for (const id of ids) {
    const [an, k] = id.split('-');
    if (!P[an] || !LV[k]) { log(`round-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded, stopping`); continue; }
    const pr = P[an](k) + 'Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. ';
    const refs = [uri(readFileSync(`${R}round-${an}.jpg`))];
    writeFileSync(`${OUT}/prompt-round-${id}.txt`, pr);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: pr, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/round-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`round-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`round-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- BROW: bear (original face) without eyebrow marks. env VAR_SUFFIX for a 2nd try ----
if (TASK === 'brow') {
  const { readFileSync } = await import('node:fs');
  const pr = 'EDIT the reference picture: keep EVERYTHING exactly the same (same bear, same nose and cream muzzle, same cheek swirls, same face and head outline, ears, sunglasses, smile, proportions, pose, robe, clasp, cords, tassels, trousers, boots, tail, drawing touch, cream background, position and size). The ONLY change: remove the eyebrows completely, that is the small darker fur marks, dashes or brow lines on the fur above the sunglasses lenses, so the brown fur above the sunglasses is a clean, even fur texture with no brow marks. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. ';
  const est = 9.0;
  if (spent + est > CAP) log(`cap would be exceeded`);
  else {
    writeFileSync(`${OUT}/prompt-brow-bear.txt`, pr);
    if (DRY) { log(`bear: DRY estimate ¥${est}`); spent += est; }
    else try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: pr, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [uri(readFileSync('scripts/profileart/refs/brow-bear.jpg'))] } });
      spent += g.yen;
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/brow-bear${process.env.VAR_SUFFIX || ''}.webp`, out);
      costs.push({ id: 'bear', yen: +g.yen.toFixed(3) });
      log(`brow-bear: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`brow-bear: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- R4: fox smaller perfectly round head + forehead mark (X1, X2); deer/cat/sheep with the noseless rabbit-style round face. env ANIMALS = subset (fox-1,fox-2,deer,cat,sheep) ----
if (TASK === 'r4') {
  const { readFileSync } = await import('node:fs');
  let est = 9.0;
  const R = 'scripts/profileart/refs/';
  const KEEP = 'keep EVERYTHING else exactly the same (same character, identity, ears exactly as they are, sunglasses, markings, body, pose, arms, robe colour and trim, clasp, cords, tassels, trousers, boots, tails or tail exactly as they are and no wider, drawing touch, cream background, position and size). ';
  const NN = (extra) => `EDIT the reference picture: ${KEEP}The ONLY change is the face: remove the nose and ALL muzzle details completely (no nose dot, no philtrum line, no muzzle shape or muzzle patch, no whisker dots), so the face is only the sunglasses, the blush and the small curved smile on plain fur, and make the head and cheek outline a smooth ROUND, mochi-like contour with slightly fuller cheeks (no muzzle protrusion), like a soft plush rabbit face. ${extra}`;
  const FOXB = 'the two blue cheek swirls (same size, on the fuller cheeks), the blue three-leaf mark on the forehead (same blue, small, centred between the ears, it must be clearly visible), the blue ear insides, the small black nose and tiny smile';
  const P = {
    'fox-1': `EDIT the reference picture (the white fox): keep EVERYTHING else exactly the same (ears exactly as they are, sunglasses, body, pose, arms, red robe, pearl clasp, cords and tassels, trousers, boots, the fan of white tails exactly as they are and no wider than the body with the robe, drawing touch, cream background). The ONLY change is the HEAD: make it SMALLER, about 85 percent of its current size (the head width roughly the same as the body-with-robe shoulder width, a little less), with a PERFECT CIRCLE outline: a round, near-circular head like a ball of white fluff, very full round cheeks, a tiny short muzzle, the ears set on top of the circle at the same size as now. Keep ${FOXB}. `,
    'fox-2': `EDIT the reference picture (the white fox): keep EVERYTHING else exactly the same (ears exactly as they are, sunglasses, body, pose, arms, red robe, pearl clasp, cords and tassels, trousers, boots, the fan of white tails exactly as they are and no wider than the body with the robe, drawing touch, cream background). The ONLY change is the HEAD: make it clearly SMALLER, about 75 percent of its current size (the head width clearly narrower than the shoulder width of the body with the robe), with a PERFECT CIRCLE outline like a ball of white fluff, extremely full round cheeks, a tiny short muzzle, the sunglasses scaled with the head, the ears set on the circle at their current size (so they look big and tall relative to the small round head). Keep ${FOXB}. `,
    deer: NN('The large leaf-shaped ears, the tiny antler nubs and the cream spots on forehead and cheeks stay exactly as they are; the blush stays. '),
    cat: NN('The pointed ears, the lashes at the sunglasses corners, the rosy cheeks, the tabby stripes and the tiny flower at the clasp stay; no brow marks, no forehead marks; remove the whiskers drawn at the muzzle only if they come from the muzzle (keep long fine whiskers at the cheeks). '),
    sheep: NN('The curly cloud wool, the two golden horns, the drooping ears, the rose forehead curl and the rosy cheek blushes stay; no spots on the cheeks. '),
  };
  const ids = (process.env.ANIMALS || 'fox-1,fox-2,deer,cat,sheep').split(',');
  for (const id of ids) {
    if (!P[id]) { log(`r4-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded, stopping`); continue; }
    const pr = P[id] + 'Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. ';
    const refs = [uri(readFileSync(`${R}r4-${id.replace(/-\d$/, '')}.jpg`))];
    writeFileSync(`${OUT}/prompt-r4-${id}.txt`, pr);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: pr, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/r4-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`r4-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`r4-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- NN5: wolf, fox (X1), tiger, dog with the noseless round rabbit-style face. env ANIMALS = subset ----
if (TASK === 'nn5') {
  const { readFileSync } = await import('node:fs');
  let est = 9.0;
  const R = 'scripts/profileart/refs/';
  const KEEP = 'keep EVERYTHING else exactly the same (same character, identity, ears exactly as they are, sunglasses, all markings, body, pose, arms, robe colour and trim, clasp, cords, tassels, trousers, boots, tail or tails exactly as they are, drawing touch, cream background, position and size). ';
  const NN = (extra) => `EDIT the reference picture: ${KEEP}The ONLY change is the face: remove the nose and ALL muzzle details completely (no nose, no philtrum line, no muzzle shape or muzzle patch, no whisker dots, no tongue), so the face is only the sunglasses, the blush or cheek markings and a small curved smile on plain fur, and make the head and cheek outline a smooth ROUND, mochi-like contour with slightly fuller cheeks and NO muzzle protrusion (the snout is flattened away into the round face), like a soft plush rabbit face. The animal must still read through its ears, fur colour and markings. ${extra}`;
  const P = {
    wolf: NN('The silver cheek swirls and the white crescent moon on the forehead stay exactly. '),
    fox: NN('The blue cheek swirls, the blue three-leaf mark on the forehead and the blue ear insides stay exactly; the head keeps its current smaller round size. '),
    tiger: NN('The bold stripes on the forehead and cheeks and the round ears stay exactly. '),
    dog: NN('The cream-caramel cheek swirls, the floppy ears and the cream blaze on the forehead stay exactly. '),
  };
  const ids = (process.env.ANIMALS || 'wolf,fox,tiger,dog').split(',');
  for (const id of ids) {
    if (!P[id]) { log(`nn5-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap ¥${CAP} would be exceeded, stopping`); continue; }
    const pr = P[id] + 'Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. ';
    const refs = [uri(readFileSync(`${R}nn5-${id}.jpg`))];
    writeFileSync(`${OUT}/prompt-nn5-${id}.txt`, pr);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: pr, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/nn5-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`nn5-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`nn5-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- W: rabbit and cat with the omega-shaped mouth (owner reference crop = 2nd picture). env ANIMALS = subset ----
if (TASK === 'w') {
  const { readFileSync } = await import('node:fs');
  let est = 9.0;
  const R = 'scripts/profileart/refs/';
  const pr = 'EDIT the FIRST reference picture: keep EVERYTHING exactly the same (same character, identity, face outline, ears, sunglasses, lashes, blush, markings, body, pose, robe, clasp and flower if any, cords, tassels, trousers, boots, tail, drawing touch, cream background, position and size) and keep it noseless. The ONLY change: replace the small curved smile by a small omega-shaped "ω" mouth like the one in the SECOND reference picture: two soft round bumps meeting at a small central point, drawn with a single thin line in dark warm brown, with the two outer ends turning up very slightly, the same small size as the current smile (at most 20 percent wider), centred under the sunglasses. Copy ONLY the mouth shape from the second picture (nothing else of it: not its pink colour, eyes or face). No nose above the mouth. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. ';
  const ids = (process.env.ANIMALS || 'rabbit,cat').split(',');
  for (const id of ids) {
    if (!['rabbit', 'cat'].includes(id)) { log(`w-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap would be exceeded`); continue; }
    const refs = [`w-${id}.jpg`, 'w-mouth.jpg'].map((x) => uri(readFileSync(R + x)));
    writeFileSync(`${OUT}/prompt-w-${id}.txt`, pr);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: pr, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/w-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`w-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`w-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- U7: unify the family: every animal gets the rabbit's round mochi face outline and the omega mouth (no nose). refs: [own image, rabbit w-rabbit]. env ANIMALS = subset ----
if (TASK === 'u7') {
  const { readFileSync } = await import('node:fs');
  let est = 9.2;
  const R = 'scripts/profileart/refs/';
  const X = {
    cat: 'The cat keeps its pointed ears, tabby stripes, lashes, rosy cheeks, tiny clasp flower and its whiskers if they fit; only the head and cheek OUTLINE changes to match the rabbit exactly in shape (the cat head is slightly different from the rabbit now: make the head contour, cheek width and chin line the same as the rabbit).',
    dog: 'The dog keeps its floppy ears, brown and cream coat, cream blaze and the cream-caramel cheek swirls, and its curled tail; remove any snout, nose, tongue and muzzle shape.',
    bear: 'The bear keeps its round ears, brown fur and the honey cheek swirls; REMOVE the nose and the cream muzzle patch completely, the lower face is plain brown fur like the rabbit has plain white fur.',
    sheep: 'The sheep keeps its curly cloud-wool hood, golden curly horns, drooping ears, rose forehead curl and rosy cheek blush (no spots); the dark face gets the rabbit-like round contour inside the wool.',
    wolf: 'The wolf keeps its tall pointed ears, blue-grey fur, cream cheeks, the silver cheek swirls, the white crescent moon on the forehead and its bushy tail; remove the snout completely so the face is round like the rabbit.',
    tiger: 'The tiger keeps its orange fur, the bold stripes on forehead and cheeks, the round ears with cream insides and its striped tail; remove the snout and the pale muzzle shape so the face is round like the rabbit.',
    deer: 'The fawn keeps its large leaf-shaped ears, the tiny antler nubs, the cream spots on forehead and cheeks, the blush and the lashes; remove the snout so the face is round like the rabbit.',
    fox: 'The fox keeps its tall pointed ears with blue insides, the two blue cheek swirls, the blue three-leaf mark on the forehead, its small round head size and the fan of white tails (no wider than the body with the robe); remove the snout completely.',
  };
  const pr = (id) => `EDIT the FIRST reference picture (the character to edit): keep EVERYTHING exactly the same (identity, ears, sunglasses, markings, fur colours, body, pose, robe colour and trim, pale pearl clasp, cords, tassels, trousers, boots, tail, drawing touch, cream background, position and size). The ONLY changes are on the FACE, copied from the SECOND reference picture (a white rabbit): (1) the head and face OUTLINE becomes the same smooth, round, fluffy, mochi-like contour as the rabbit's, with full round cheeks and NO muzzle protrusion; (2) the mouth becomes the same small omega-shaped "ω" mouth as the rabbit's, same size, thin line in warm dark brown, centred under the sunglasses; (3) NO nose, no philtrum line, no muzzle shape, no whisker dots. Copy ONLY that face outline and mouth from the rabbit, never its colours, ears, body or costume. ${X[id]} Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  const ids = (process.env.ANIMALS || 'cat,wolf,dog,bear,sheep,tiger,deer,fox').split(',');
  for (const id of ids) {
    if (!X[id]) { log(`u7-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap would be exceeded`); continue; }
    const p = pr(id);
    const refs = [`u7-${id}.jpg`, 'u7-rabbit.jpg'].map((x) => uri(readFileSync(R + x)));
    writeFileSync(`${OUT}/prompt-u7-${id}.txt`, p);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/u7-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`u7-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`u7-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- WSIZE: rabbit omega mouth in 3 sizes (M1 1.4x, M2 1.8x, M3 2.3x). refs: [w-rabbit, mouth crop]. env ANIMALS = subset (M1,M2,M3) ----
if (TASK === 'wsize') {
  const { readFileSync } = await import('node:fs');
  let est = 9.2;
  const R = 'scripts/profileart/refs/';
  const Z = { M1: ['about 1.4 times wider than the current mouth', 'keep the same shape'], M2: ['about 1.8 times wider than the current mouth (clearly larger)', 'add very small upturned end flicks at both outer ends like in the second reference'], M3: ['about 2.3 times wider than the current mouth (large, about one third of the face width)', 'add small upturned end flicks at both outer ends like in the second reference'] };
  const pr = (k) => `EDIT the FIRST reference picture: keep EVERYTHING exactly the same (same rabbit, face outline, ears, sunglasses, lashes, blush, body, robe, clasp, cords, tassels, trousers, boots, tail, drawing touch, cream background, position and size) and keep it noseless. The ONLY change: make the small omega-shaped "ω" mouth BIGGER, ${Z[k][0]}, still centred under the sunglasses (it may sit slightly lower between the cheeks), keeping the same thin warm dark brown line, the two soft round bumps and the small central point; ${Z[k][1]}. The second reference picture only shows the mouth shape style (copy only the mouth shape, nothing else of it). No nose. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  const ids = (process.env.ANIMALS || 'M1,M2,M3').split(',');
  for (const id of ids) {
    if (!Z[id]) { log(`wsize-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap would be exceeded`); continue; }
    const p = pr(id);
    const refs = ['w-rabbit.jpg', 'w-mouth.jpg'].map((x) => uri(readFileSync(R + x)));
    writeFileSync(`${OUT}/prompt-wsize-${id}.txt`, p);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/wsize-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`wsize-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`wsize-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- WS: rabbit omega mouth slightly larger (S11 = 1.1x, S12 = 1.2x). refs: [w-rabbit]. env ANIMALS = subset ----
if (TASK === 'ws') {
  const { readFileSync } = await import('node:fs');
  let est = 9.2;
  const Z = { S11: 'about 1.1 times the current width (10 percent wider)', S12: 'about 1.2 times the current width (20 percent wider)' };
  const pr = (k) => `EDIT the reference picture: keep EVERYTHING exactly the same (same rabbit, face outline, ears, sunglasses, lashes, blush, body, robe, clasp, cords, tassels, trousers, boots, tail, drawing touch, cream background, position and size) and keep it noseless. The ONLY change: make the small omega-shaped "ω" mouth slightly BIGGER, ${Z[k]}, with exactly the same shape (two soft round bumps meeting at a small central point), the same thin warm dark brown line weight, the same position centred under the sunglasses, and no extra end flicks beyond what it has now. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  const ids = (process.env.ANIMALS || 'S11,S12').split(',');
  for (const id of ids) {
    if (!Z[id]) { log(`ws-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap would be exceeded`); continue; }
    const p = pr(id);
    const refs = [uri(readFileSync('scripts/profileart/refs/w-rabbit.jpg'))];
    writeFileSync(`${OUT}/prompt-ws-${id}.txt`, p);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/ws-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`ws-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`ws-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- S8: family final: rabbit face outline + omega mouth (current size) + white sneakers with robe-colour accents. cat/wolf/dog/rabbit: boots->sneakers edit only (bases already unified); others: unify + sneakers. env ANIMALS = subset ----
if (TASK === 's8') {
  const { readFileSync } = await import('node:fs');
  let est = 10.6;
  const R = 'scripts/profileart/refs/';
  const ACC = { cat: 'soft lavender-violet', wolf: 'soft blue', dog: 'soft sage-olive green', rabbit: 'soft sakura pink', bear: 'soft egg-yellow', sheep: 'soft apricot orange', tiger: 'pale sky blue', deer: 'soft mint turquoise', fox: 'soft vermilion red' };
  const SN = (id) => `Replace the brown leather boots by small clean SNEAKERS: white canvas sneakers with a rounded toe, a thin soft white-cream sole with a ${ACC[id]} thin trim line along the sole and a ${ACC[id]} stripe on the side, ${ACC[id]} laces (or a small bow) and a ${ACC[id]} heel tab, clean pastel storybook look, same size and scale and same position as the boots they replace (small, not chunky), the dark trousers unchanged and ending at the same place. NO brown boots anywhere. `;
  const FACE = {
    cat: '', dog: '', wolf: '', rabbit: '',
    bear: 'The bear keeps its round ears, brown fur and the honey cheek swirls; REMOVE the nose and the cream muzzle patch completely (plain brown fur below the sunglasses). ',
    sheep: 'The sheep keeps its curly cloud-wool hood, golden curly horns, drooping ears, rose forehead curl and rosy cheek blush; the dark face gets the rabbit-like round contour inside the wool. ',
    tiger: 'The tiger keeps its orange fur, the bold stripes, the round ears with cream insides and its striped tail; remove the snout and the pale muzzle shape. ',
    deer: 'The fawn keeps its large leaf-shaped ears, the tiny antler nubs, the cream spots, the blush and the lashes; remove the snout. ',
    fox: 'The fox keeps its tall pointed ears with blue insides, the two blue cheek swirls, the blue three-leaf mark on the forehead, its small round head and the fan of white tails (no wider than the body with the robe); remove the snout. ',
  };
  const UNIFY = new Set(['bear', 'sheep', 'tiger', 'deer', 'fox']);
  const KEEP = 'keep EVERYTHING exactly the same (identity, face, ears, sunglasses, markings, fur colours, body, pose, robe colour and trim, pale pearl clasp, cords, tassels, trousers, tail, drawing touch, cream background, position and size). ';
  const pr = (id) => UNIFY.has(id)
    ? `EDIT the FIRST reference picture (the character to edit): ${KEEP}Changes: (A) FACE, copied from the SECOND reference picture (a white rabbit): (1) the head and face OUTLINE becomes the same smooth, round, fluffy, mochi-like contour as the rabbit's, with full round cheeks and NO muzzle protrusion; (2) the mouth becomes the same small omega-shaped "ω" mouth as the rabbit's, same size, thin warm dark brown line, centred under the sunglasses; (3) NO nose, no philtrum line, no muzzle shape. Copy ONLY that outline and mouth from the rabbit, never its colours, ears, body or costume. ${FACE[id]}(B) SHOES: ${SN(id)}Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `
    : `EDIT the reference picture: ${KEEP}The ONLY change is the SHOES: ${SN(id)}The face, the omega mouth and everything else stay exactly as they are. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  const ids = (process.env.ANIMALS || 'cat,wolf,dog,rabbit,bear,sheep,tiger,deer,fox').split(',');
  for (const id of ids) {
    if (!ACC[id]) { log(`s8-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap would be exceeded`); continue; }
    const p = pr(id);
    const own = ['cat', 'wolf', 'dog'].includes(id) ? `s8-${id}.jpg` : `u7-${id}.jpg`;
    const refs = (UNIFY.has(id) ? [own, 'u7-rabbit.jpg'] : [own]).map((x) => uri(readFileSync(R + x)));
    writeFileSync(`${OUT}/prompt-s8-${id}.txt`, p);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/s8-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`s8-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`s8-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- B8: white BOOTS with robe-colour accents (edit of the sneaker image; refs b8-<id>.jpg). env ANIMALS = subset ----
if (TASK === 'b8') {
  const { readFileSync } = await import('node:fs');
  let est = 9.0;
  const R = 'scripts/profileart/refs/';
  const ACC = { cat: 'soft lavender-violet', wolf: 'soft blue', dog: 'soft sage-olive green', rabbit: 'soft sakura pink', bear: 'soft egg-yellow', sheep: 'soft apricot orange', tiger: 'pale sky blue', deer: 'soft mint turquoise', fox: 'soft vermilion red' };
  const pr = (id) => `EDIT the reference picture: keep EVERYTHING exactly the same (identity, face, ears, sunglasses, markings, body, pose, robe, clasp, cords, tassels, trousers, tail, drawing touch, cream background, position and size). The ONLY change is the SHOES: replace the sneakers by ankle BOOTS with the same chunky rounded boot shape and size as classic storybook leather boots (shaft up to the ankle, rounded toe, small sole), but coloured WHITE (soft white leather-like with gentle shading) with ${ACC[id]} accents: a ${ACC[id]} cuff band around the top of the boot, ${ACC[id]} laces, and a thin ${ACC[id]} line along the sole. The dark trousers stay unchanged and end where they ended. NO brown anywhere on the shoes, no sneakers. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  const ids = (process.env.ANIMALS || 'cat,wolf,dog').split(',');
  for (const id of ids) {
    if (!ACC[id]) { log(`b8-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap would be exceeded`); continue; }
    const p = pr(id);
    const refs = [uri(readFileSync(`${R}b8-${id}.jpg`))];
    writeFileSync(`${OUT}/prompt-b8-${id}.txt`, p);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/b8-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`b8-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`b8-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- F9: family final: rabbit outline + omega mouth + no brows + WHITE BOOTS (original size and shape) with robe-colour accents. cat/wolf/dog from u7 bases (f9-*.jpg), rabbit from w-rabbit (u7-rabbit.jpg), others unify (u7-<id>.jpg + rabbit ref). env ANIMALS = subset ----
if (TASK === 'f9') {
  const { readFileSync } = await import('node:fs');
  let est = 10.6;
  const R = 'scripts/profileart/refs/';
  const ACC = { cat: 'soft lavender-violet', wolf: 'soft blue', dog: 'soft sage-olive green', rabbit: 'soft sakura pink', bear: 'soft egg-yellow', sheep: 'soft apricot orange', tiger: 'pale sky blue', deer: 'soft mint turquoise', fox: 'soft vermilion red' };
  const BOOT = (id) => `SHOES: keep the boots EXACTLY the same shape, size, height and chunky volume as they are now in the picture (tall shaft, big rounded toe, thick sole, same position; do NOT make them smaller or lower), and only RECOLOUR them: the boot leather becomes soft WHITE (keep a hint of the leather folds and shading in white and cream), with ${ACC[id]} accents: a ${ACC[id]} cuff band around the top of the shaft, ${ACC[id]} laces (or a small buckle), and a thin ${ACC[id]} line along the sole. NO brown on the boots. `;
  const FACE = {
    cat: '', rabbit: '',
    wolf: 'The wolf keeps its tall pointed ears, blue-grey fur, cream cheeks, the silver cheek swirls, the white crescent moon and its bushy tail. REMOVE the eyebrows: the pale brow patches and fur lines above the sunglasses become plain blue-grey fur. ',
    dog: 'The dog keeps its floppy ears, brown fur, cream-caramel cheek swirls, the cream blaze on the forehead and its curled tail. REMOVE the eyebrows: the cream brow patches and fur lines above the sunglasses become plain brown fur (keep the central blaze). ',
    bear: 'The bear keeps its round ears, brown fur and the honey cheek swirls; REMOVE the nose and the cream muzzle patch completely (plain brown fur below the sunglasses); no eyebrows. ',
    sheep: 'The sheep keeps its curly cloud-wool hood, golden curly horns, drooping ears, rose forehead curl and rosy cheek blush; the dark face gets the rabbit-like round contour inside the wool; no eyebrows. ',
    tiger: 'The tiger keeps its orange fur, the bold stripes, the round ears with cream insides and its striped tail; remove the snout and the pale muzzle shape; no eyebrow marks apart from the stripes. ',
    deer: 'The fawn keeps its large leaf-shaped ears, the tiny antler nubs, the cream spots, the blush and the lashes; remove the snout; no eyebrows. ',
    fox: 'The fox keeps its tall pointed ears with blue insides, the two blue cheek swirls, the blue three-leaf mark on the forehead, its small round head and the fan of white tails (no wider than the body with the robe); remove the snout; no eyebrows. ',
  };
  const UNIFY = new Set(['bear', 'sheep', 'tiger', 'deer', 'fox']);
  const KEEP = 'keep EVERYTHING exactly the same (identity, ears, sunglasses, markings, fur colours, body, pose, robe colour and trim, pale pearl clasp, cords, tassels, trousers, tail, drawing touch, cream background, position and size). ';
  const pr = (id) => UNIFY.has(id)
    ? `EDIT the FIRST reference picture (the character to edit): ${KEEP}Changes: (A) FACE, copied from the SECOND reference picture (a white rabbit): (1) the head and face OUTLINE becomes the same smooth, round, fluffy, mochi-like contour as the rabbit's, with full round cheeks and NO muzzle protrusion; (2) the mouth becomes the same small omega-shaped "ω" mouth as the rabbit's, same size, thin warm dark brown line, centred under the sunglasses; (3) NO nose, no philtrum line, no muzzle shape. Copy ONLY that outline and mouth from the rabbit, never its colours, ears, body or costume. ${FACE[id]}(B) ${BOOT(id)}Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `
    : `EDIT the reference picture: ${KEEP}Changes: (A) ${FACE[id]}The face (round outline, no nose, ω mouth) stays exactly as it is. (B) ${BOOT(id)}Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  const SIL = 'The head silhouette: COPY THE HEAD SILHOUETTE OF THE SECOND REFERENCE (the white rabbit) EXACTLY: a soft, wide, rounded squircle with full low cheeks, a flat-ish round chin, a head width about 1.1 to 1.2 times its height, NO pointed cheek-fur tufts, NO snout bulge, the fur edge soft and fluffy like the rabbit\'s; the face features (sunglasses, blush or cheek swirls, the omega mouth) are placed exactly as on the rabbit; the ears of the first picture are attached on top of this rounded head at the same size as before. ';
  const ids = (process.env.ANIMALS || 'cat,wolf,dog,rabbit,bear,sheep,tiger,deer,fox').split(',');
  for (const rid of ids) {
    const R_ = rid.endsWith('-R'); const id = R_ ? rid.slice(0, -2) : rid;
    if (!ACC[id]) { log(`f9-${rid}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap would be exceeded`); continue; }
    const p = R_ ? pr(id).replace('(A) ', '(A) ' + SIL).replace('The face (round outline, no nose, ω mouth) stays exactly as it is. ', 'No nose, the omega mouth stays. ') : pr(id);
    const own = ['cat', 'wolf', 'dog'].includes(id) ? `f9-${id}.jpg` : `u7-${id}.jpg`;
    const refs = (UNIFY.has(id) || R_ ? [own, 'u7-rabbit.jpg'] : [own]).map((x) => uri(readFileSync(R + x)));
    writeFileSync(`${OUT}/prompt-f9-${rid}.txt`, p);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/f9-${rid}.webp`, out);
      costs.push({ id: rid, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`f9-${rid}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`f9-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- F10: cat head outline variants C1-C4 (edit of f9-cat). env ANIMALS = subset ----
if (TASK === 'f10') {
  const { readFileSync } = await import('node:fs');
  let est = 9.0;
  const R = 'scripts/profileart/refs/';
  const V = {
    C1: 'make the HEAD about 10 percent SMALLER relative to the body (the body, robe, boots and tail keep their size and position; the head is scaled down, the ears scale with it), keeping exactly the same round head outline shape and the same face features (scaled)',
    C2: 'make the HEAD about 15 percent SMALLER relative to the body (the body, robe, boots and tail keep their size and position; the head and ears scale down) and make the cheeks slightly NARROWER (a slightly less wide head, same round soft style)',
    C3: 'change the head OUTLINE slightly: a rounder top of the head, with a slightly flatter and narrower chin and narrower cheeks (less wide than a rabbit head, more like a classic round cat head); same size head, same ears, same face features',
    C4: 'change the head OUTLINE to a gentle heart-leaning shape: the cheeks are fullest slightly below the eyes, the chin is small and softly tapered, the top of the head is round; same ears (same size and position on the head), same size head, same face features',
  };
  const pr = (k) => `EDIT the reference picture (a cat): keep EVERYTHING else exactly the same (identity, the pointed ears, tabby stripes, lashes, rosy cheeks, the omega mouth, no nose, no brows, sunglasses, whiskers, tail, robe colour and trim, clasp and the tiny flower, cords, tassels, trousers, the white boots with lavender accents, drawing touch, cream background). The ONLY change: ${V[k]}. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  const FB = { B1: ['soft cornflower / periwinkle blue (a pastel blue-violet blue, about #8FA6E8)', 'periwinkle'], B2: ['a clearer mid sky-blue / azure (about #5FA8E8, still soft and pastel storybook)', 'azure'] };
  const fpr = (k) => `EDIT the reference picture (the white fox): keep EVERYTHING else exactly the same (the white fur, tall pointed ears with blue insides, the two blue cheek swirls, the blue three-leaf mark on the forehead, face outline, omega mouth, sunglasses, fan of white tails, pose, trousers, cream trim, drawing touch, cream background, position and size, and the pale pink-pearl clasp gem in pale gold with cream and pale-gold cords and tassels; the pearl must stay clearly visible on the blue robe). Changes: (1) the ROBE body colour (coat fabric, sleeves, hood lining) becomes ${FB[k][0]}, keeping the felt texture and shading, the trim stays cream; (2) the white boots keep their shape and size and stay white, but their accents (cuff band at the top, laces or buckle, thin sole line) become the same ${FB[k][1]} blue instead of red. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  const ids = (process.env.ANIMALS || 'C1,C2,C3,C4').split(',');
  for (const id of ids) {
    if (['T1', 'T2'].includes(id)) {
      if (spent + 10.6 > CAP) { log(`${id}: cap would be exceeded`); continue; }
      const TV = {
        T1: 'replace the short dark-brown whisker-like stripe marks on each cheek by TWO clean small spiral swirls per cheek (a mirror pair on left and right), in exactly the same dark brown as the stripes, hand-painted, soft, small',
        T2: 'replace the short dark-brown whisker-like stripe marks on each cheek by ONE bigger spiral swirl per cheek (a mirror pair on left and right), like a thick tiger-stripe brush stroke curling into a swirl, in exactly the same dark brown as the stripes, hand-painted',
      };
      const p = `EDIT the reference picture (a tiger): keep EVERYTHING else exactly the same (identity, orange fur, the bold stripes on the forehead, the round ears, the striped tail, the face outline, the omega mouth, no nose, sunglasses, body, pose, pale-blue robe and trim, clasp, cords, tassels, trousers, the white boots with pale-blue accents, drawing touch, cream background, position and size). Changes: (1) ${TV[id]}; (2) REMOVE the eyebrow-like marks: the small dark stripe marks sitting directly above the sunglasses lenses must be gone (clean orange fur above and right at the lenses, with a clear gap of fur between the lenses and the remaining forehead stripe cluster; if a forehead stripe sits right on the lens line, shift it higher up on the forehead; keep the central forehead stripes higher up). Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
      writeFileSync(`${OUT}/prompt-f10-tiger-${id}.txt`, p);
      if (DRY) { log(`tiger-${id}: DRY estimate ¥10.6`); spent += 10.6; continue; }
      try {
        const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [uri(readFileSync(R + 'f10-tiger.jpg'))] } });
        spent += g.yen;
        const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
        writeFileSync(`${OUT}/f10-tiger-${id}${process.env.VAR_SUFFIX || ''}.webp`, out);
        costs.push({ id: 'tiger-' + id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
        log(`f10-tiger-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
      } catch (e) { log(`f10-tiger-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
      continue;
    }
    if (['D1', 'D2', 'D3'].includes(id)) {
      if (spent + 10.6 > CAP) { log(`${id}: cap would be exceeded`); continue; }
      const DV = {
        D1: 'make the HEAD about 12 percent LOWER (reduce the height of the skull: the top of the head becomes a low, soft, rounded curve, not a peaked dome or pointed forehead) with a rabbit-like soft wide outline (full low cheeks, rounded chin)',
        D2: 'make the HEAD about 20 percent LOWER (the top of the head a low, soft, rounded curve, no peak) and WIDER at the cheeks: a squircle outline like the rabbit head, full low cheeks, rounded chin',
        D3: 'make the HEAD about 20 percent LOWER with wider cheeks as a squircle outline like the rabbit head (low soft rounded top, full low cheeks, rounded chin) AND make the floppy ears slightly SMALLER (about 15 percent smaller) so that the head outline is clearly round, not triangular',
      };
      const p = `EDIT the FIRST reference picture (a dog): keep EVERYTHING else exactly the same (identity, brown and cream fur, the cream blaze, the cream-caramel cheek swirls, the omega mouth, no nose, no eyebrows, sunglasses scaled with the head, the curled tail, body, pose, robe colour and trim, clasp, cords, tassels, trousers, the large white boots with green accents, drawing touch, cream background, position and size). The ONLY change: ${DV[id]}; the floppy ears hang from the sides of this lower head. The SECOND reference picture is the same dog with a rounder-cheeked outline: use it only as an outline hint. The body does not change. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
      writeFileSync(`${OUT}/prompt-f10-dog-${id}.txt`, p);
      if (DRY) { log(`dog-${id}: DRY estimate ¥10.6`); spent += 10.6; continue; }
      try {
        const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: ['f10-dog.jpg', 'f10-dog-R.jpg'].map((x) => uri(readFileSync(R + x))) } });
        spent += g.yen;
        const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
        writeFileSync(`${OUT}/f10-dog-${id}.webp`, out);
        costs.push({ id: 'dog-' + id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
        log(`f10-dog-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
      } catch (e) { log(`f10-dog-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
      continue;
    }
    if (id === 'BM') {
      if (spent + 10.6 > CAP) { log(`BM: cap would be exceeded`); continue; }
      const p = 'EDIT the FIRST reference picture (the bear): keep EVERYTHING exactly the same (identity, round ears, brown fur, honey cheek swirls, the omega mouth with its shape, the face outline, sunglasses, no brows, body, pose, robe colour and trim, pale pearl clasp, cords, tassels, trousers, white boots with yellow accents, tail, drawing touch, cream background, position and size). The ONLY change: restore the soft whitish / cream MUZZLE AREA around the mouth, like the cream muzzle patch of the SECOND reference picture (copy only that cream muzzle patch: a soft, rounded cream-white area on the lower face around and under the omega mouth, fading softly into the brown fur), while there is still NO nose and no nose-shaped spot: the area above the mouth stays plain brown fur and the omega mouth sits in the cream area. The head outline stays the same round shape. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. ';
      writeFileSync(`${OUT}/prompt-f10-bear-BM.txt`, p);
      if (DRY) { log(`bear-BM: DRY estimate ¥10.6`); spent += 10.6; continue; }
      try {
        const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: ['f10-bear.jpg', 'f10-bear-ref.jpg'].map((x) => uri(readFileSync(R + x))) } });
        spent += g.yen;
        const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
        writeFileSync(`${OUT}/f10-bear-BM${process.env.VAR_SUFFIX || ''}.webp`, out);
        costs.push({ id: 'bear-BM', yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
        log(`f10-bear-BM: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
      } catch (e) { log(`f10-bear-BM: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
      continue;
    }
    if (FB[id]) {
      if (spent + 10.6 > CAP) { log(`${id}: cap would be exceeded`); continue; }
      const p = fpr(id); writeFileSync(`${OUT}/prompt-f10-fox-${id}.txt`, p);
      if (DRY) { log(`fox-${id}: DRY estimate ¥10.6`); spent += 10.6; continue; }
      try {
        const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [uri(readFileSync(`${R}f10-fox.jpg`))] } });
        spent += g.yen;
        const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
        writeFileSync(`${OUT}/f10-fox-${id}.webp`, out);
        costs.push({ id: 'fox-' + id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
        log(`f10-fox-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
      } catch (e) { log(`f10-fox-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
      continue;
    }
    if (!V[id]) { log(`f10-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap would be exceeded`); continue; }
    const p = pr(id);
    const refs = [uri(readFileSync(`${R}f10-cat.jpg`))];
    writeFileSync(`${OUT}/prompt-f10-cat-${id}.txt`, p);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/f10-cat-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`f10-cat-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`f10-cat-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- F11: five new animals in the final plush style: alpaca, mouse, redpanda, capybara, koala. refs: f9-rabbit, f9-cat, f9-wolf. env ANIMALS = subset ----
if (TASK === 'f11') {
  const { readFileSync } = await import('node:fs');
  let est = 12.6;
  const R = 'scripts/profileart/refs/';
  const N = {
    alpaca: ['an ALPACA (a real animal): fluffy cream-white wool on the body, chest and a big cloud-like fluffy topknot / fringe over the forehead, a soft caramel-tan face, ears and legs, and two long soft upright BANANA-SHAPED ears with pink insides, a small fluffy wool tail puff', 'butter-cream YELLOW (soft egg-yellow, about #EACF7F)', 'soft egg-yellow'],
    mouse: ['a MOUSE (a real animal): soft light grey-beige fur with a cream belly and cheeks, two BIG ROUND ears with soft pink insides, and a long thin pink-grey tail visible beside the robe', 'soft MINT turquoise (about #6BC7C4)', 'soft mint turquoise'],
    redpanda: ['a RED PANDA (a real animal): orange-rust fur with white cheeks and a white muzzle area, small TRIANGULAR ears with white edges and dark insides, soft darker rust legs, and a bushy RINGED tail (rust and cream rings) beside the robe', 'pale SKY BLUE (about #ADD8EF)', 'pale sky blue'],
    capybara: ['a CAPYBARA (a real animal): soft warm brown fur, a calm round face with a naturally flat blunt snout, TINY ROUND ears set low on the sides of the head, a small tail nub; a calm gentle look', 'soft WAKABA olive-sage green (about #BCCC8B)', 'soft sage-olive green'],
    koala: ['a KOALA (a real animal): soft silver-grey fur with a cream belly, and two HUGE ROUND very FLUFFY ears set high on the sides of the head, covered with long cream-white tufted fur fringes, no visible tail', 'soft FUJI lavender (about #CFB7F1)', 'soft lavender'],
  };
  const pr = (id) => `Draw ONE full-body FINAL character illustration, front-facing, hood down: ${N[id][0]}. The three reference pictures are approved members of the same family (the white rabbit, the cat and the wolf) and define the style EXACTLY: copy their face construction: the wide, low, soft, squished-round plush head outline with full low cheeks (like the rabbit's and the cat's head, wider than tall), NO NOSE and no muzzle details, the same small omega-shaped "ω" mouth in thin warm dark brown, round gold-rimmed black sunglasses, NO eyebrows, soft rosy cheek blush; the same T1 proportion (about 3.8 heads tall, standing straight, arms hanging relaxed at the sides); the same costume: an open hooded robe in ONE soft colour (${N[id][1]}) with the hood DOWN behind the neck and a cream diamond-lattice trim along hem, sleeve cuffs, front opening and hood edge, a pale pink-pearl clasp gem in a thin pale-gold setting at the collar with cream and pale-gold cords and two cream tassels, dark charcoal-grey felt trousers, and LARGE chunky WHITE boots with ${N[id][2]} accents (cuff band at the top, laces, thin sole line); the same felt-like fur rendering with many fine hand-drawn pencil and gouache strokes, delicate fine brown pencil outline, old-storybook look, paper grain, soft warm light, the same plain cream background. Do NOT copy the other animals' features, colours, ears or tails: this animal keeps its own ears and tail as described. Whole figure from ear tips to boots and the whole tail inside the picture with a comfortable margin. No glow, no blur, no text, no watermark, never a photograph, never a 3D render, not flat vector art. `;
  const ids = (process.env.ANIMALS || 'alpaca,mouse,redpanda,capybara,koala').split(',');
  for (const id of ids) {
    if (!N[id]) { log(`f11-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap would be exceeded`); continue; }
    const p = pr(id);
    const refs = ['f11-rabbit.jpg', 'f11-cat.jpg', 'f11-wolf.jpg'].map((x) => uri(readFileSync(R + x)));
    writeFileSync(`${OUT}/prompt-f11-${id}.txt`, p);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/f11-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`f11-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`f11-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- G12: accent colours (ear insides, forehead/cheek marks, blush) tinted to the robe hue; dog face-marking variants g-D1..3. refs g12-<id>.jpg. env ANIMALS = subset ----
if (TASK === 'g12') {
  const { readFileSync } = await import('node:fs');
  let est = 11.0;
  const R = 'scripts/profileart/refs/';
  const KEEP = 'keep EVERYTHING else exactly the same (identity, face outline and head shape, fur colours, the omega mouth exactly as it is (same size, position, line), no nose, sunglasses, lashes, body, pose, robe colour and trim, clasp, cords, tassels, trousers, the large white boots with their accents, tail, drawing touch, cream background, position and size). ';
  const E = (what) => `EDIT the reference picture: ${KEEP}The ONLY changes are small accent colours, which take a soft pastel tint of the robe hue (a tint, not the same strong colour; the fur colours stay natural): ${what} Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  const D = (what) => `EDIT the reference picture (a dog): keep the head OUTLINE and shape exactly, the floppy ears, the brown and cream fur, the curled tail, the body, pose, sage-olive green robe and trim, clasp, cords, tassels, trousers, the large white boots with green accents, no eyebrows, no nose, the omega mouth exactly as it is (same size and position), sunglasses, drawing touch, cream background, position and size. Change ONLY the FACE MARKINGS: ${what} All small accent marks use a soft pastel sage-olive green tint (the robe hue) where they are coloured marks. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
  const P = {
    dog1: D('remove the cheek swirls; keep a soft cream BLAZE running down the forehead between the eyes (a clean classic beagle / corgi-like blaze, slightly wider toward the muzzle area), and add ONE darker brown patch on one cheek (the dog\'s left cheek, asymmetrical, soft rounded) around the cheek / eye-side area; the other cheek plain; the soft blush stays faint.'),
    dog2: D('remove the cheek swirls; add two or three small round freckle SPOTS on each cheek (tiny dots in a soft sage-olive green tint) and a small leaf-shaped mark on the forehead in the same soft green tint; keep the cream blaze on the forehead very small and soft.'),
    dog3: D('remove the cheek swirls; make the face TWO-TONE: warm caramel brown on the upper face (forehead, around the sunglasses) and soft cream on the lower face / muzzle area, with a soft smooth transition, plus a soft rosy blush on both cheeks (a faint sage-olive tinted peach blush); no other marks.'),
    wolf: E('the ear insides become a soft pale blue-tinted cream (instead of brown-cream), the white crescent moon on the forehead becomes a soft pale blue-white crescent, and the silver cheek swirls become soft blue (same shape and size).'),
    sheep: E('the ear insides become soft coral-pink, the rose forehead curl becomes a soft coral curl, and the cheek blush becomes soft coral-apricot (same size and place).'),
    deer: E('the ear insides become a soft mint-tinted pink-cream (a pale mint cream, not pink), the cream spots on forehead and cheeks get a very slight mint tint, and the cheek blush becomes a soft mint-peach.'),
    wolfP: `EDIT the reference picture (a wolf): make the character PLUMPER, rounder and softer (the Japanese 'poyoyon' look): the head keeps its wide, low, soft shape but gets slightly fuller cheeks and fluffier fur; the body becomes rounder with a slightly WIDER torso and more robe volume; the legs get slightly SHORTER (a chubbier, softer silhouette) while keeping the T1 plush look; keep the tall pointed ears, the blue-grey fur colours, the omega mouth exactly as it is (no nose, no brows), sunglasses, the tail, the blue robe colour and cream trim, the pale pearl clasp, cords, tassels, trousers, the large white boots with blue accents (same size), drawing touch, cream background, whole figure inside the picture with the same margin. ALSO the accent colours take a soft blue tint: the ear insides a soft pale blue-tinted cream, the white crescent moon on the forehead a soft pale blue-white, the silver cheek swirls soft blue. Do NOT change anything else. NO glow, NO blur, no text, no watermark. `,
    mouse2: `EDIT the reference picture (a mouse in a mint-green robe): recolour the WHOLE ROBE (the coat fabric, both sleeves, the hood and hood lining) from mint green to a clearly YELLOW soft butter-cream yellow (tamago egg-yellow, about #EACF7F, definitely yellow, no green or teal left in the robe), keeping the felt texture and shading, the cream diamond-lattice trim stays cream (a faint yellow tint at most); the boot accents (cuff band, laces, sole line) become the same soft yellow; the ear insides become a soft butter-yellow-cream tinted pink and the cheek blush a soft yellow-peach (no mint or green on the face or ears any more). Keep everything else exactly the same (the mouse, its face and omega mouth, fur colours, the long pink-grey tail, pale pearl clasp with cream cords and tassels, dark trousers, the large white boots, drawing touch, cream background, position and size). NO glow, NO blur, no text, no watermark. `,
    mouse: E('the ROBE body colour (coat fabric, sleeves, hood lining) becomes soft butter-cream YELLOW (tamago, about #EACF7F) with the trim cream, the boot accents (cuff band, laces, sole line) become the same soft yellow, the ear insides become soft butter-yellow-cream tinted pink, the cheek blush becomes a soft yellow-peach; the grey-beige fur stays natural.'),
    koala: E('the ROBE body colour (coat fabric, sleeves, hood lining) becomes pale SKY BLUE (sora, about #ADD8EF) with the trim cream, the boot accents (cuff band, laces, sole line) become the same pale sky blue, the inner ears (the soft inner parts under the cream fringe) become a soft sky-blue-tinted pink-cream, the cheek blush becomes a soft sky-blue-tinted pink; the silver-grey fur and the cream ear fringe stay natural.'),
    cat: E('the ear insides become soft lavender-pink (lavender tinted), the tabby stripes stay lavender, the cheek blush becomes a soft lavender-pink, and the tiny flower at the clasp stays.'),
    fox: E('the cheek swirls and the three-leaf forehead mark become soft periwinkle blue (same shape and size, slightly softer than now), and the ear insides become a soft periwinkle blue.'),
    alpaca: E('the ear insides become soft butter-yellow-cream (instead of pink), the topknot gets a faint soft butter-yellow tint at its tips, and the cheek blush becomes a soft yellow-peach.'),
    redpanda: E('the ear insides become soft sky-blue-tinted (a pale sky blue accent inside the ears, keep the white ear edges and the rust fur), and the cheek blush becomes a soft sky-blue-tinted pink-lilac; the rust fur and the ringed tail stay natural.'),
  };
  const ids = (process.env.ANIMALS || Object.keys(P).join(',')).split(',');
  for (const id of ids) {
    if (!P[id]) { log(`g12-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap would be exceeded`); continue; }
    const base = id.startsWith('dog') ? 'dog' : id;
    const refs = [uri(readFileSync(`${R}g12-${base}.jpg`))];
    writeFileSync(`${OUT}/prompt-g12-${id}.txt`, P[id]);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: P[id], width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: refs } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/g12-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`g12-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`g12-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- G13: fox head back to the family head-to-body ratio (a) / slightly larger (b). refs: g13-fox (edit), g13-rabbit (size/outline reference). env ANIMALS = subset (a,b) ----
if (TASK === 'g13') {
  const { readFileSync } = await import('node:fs');
  let est = 11.0;
  const R = 'scripts/profileart/refs/';
  const V = {
    a: 'ENLARGE the fox HEAD so that its head-to-body ratio is the same as the rabbit in the SECOND reference picture: the head width is about equal to the shoulder width of the body with the robe (the head is wide, low and plush like the rabbit\'s, about 1.15 times wider than tall), the sunglasses scaled up with the head',
    b: 'ENLARGE the fox HEAD to be slightly LARGER than the rabbit\'s head-to-body ratio in the SECOND reference picture (about 6 percent more): the head width a little wider than the shoulder width of the body with the robe, wide, low and plush like the rabbit\'s, the sunglasses scaled up with the head',
  };
  const ids = (process.env.ANIMALS || 'a,b').split(',');
  for (const id of ids) {
    if (!V[id]) { log(`g13-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap would be exceeded`); continue; }
    const p = `EDIT the FIRST reference picture (the white fox): ${V[id]}, with the rabbit-like wide round soft outline (full low cheeks, no muzzle protrusion). Keep EVERYTHING else exactly the same: the tall pointed ears with periwinkle blue insides at their current size and the position at the top corners of the head, the periwinkle swirls on the cheeks and the periwinkle forehead leaf mark (scaled with the head), the omega mouth (no nose, no brows), the white fur, the periwinkle robe and trim, the pale pearl clasp, cords and tassels, the fan of white tails (no wider than the body with the robe), trousers, the large white boots with periwinkle accents, the body size, pose, drawing touch, cream background, and the whole figure inside the picture with the same margin. The SECOND picture (the rabbit) is only a size reference for the head; copy nothing else of it. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
    writeFileSync(`${OUT}/prompt-g13-${id}.txt`, p);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: ['g13-fox.jpg', 'g13-rabbit.jpg'].map((x) => uri(readFileSync(R + x))) } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/g13-fox-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`g13-fox-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`g13-fox-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- G14: fox tail tips in the periwinkle of the ear insides. ref g14-fox.jpg ----
if (TASK === 'g14') {
  const { readFileSync } = await import('node:fs');
  const p = 'EDIT the reference picture (the white fox): the ONLY change is the colour of the TAIL TIPS: the peach / orange tinted tips of ALL the white tails become soft PERIWINKLE BLUE, the same tone as the periwinkle blue inside the ears and the blue markings (the tint fades softly from the white fur into the periwinkle at the tips, the same soft gradient shape as the peach tips had; no orange or peach left on any tail). Keep EVERYTHING else exactly the same: the white fur, head size and shape, the periwinkle swirls and forehead leaf, the tall ears with periwinkle insides, the omega mouth (no nose, no brows), sunglasses, periwinkle robe and trim, pale pearl clasp, cords, tassels, trousers, the large white boots with periwinkle accents, the fan of tails (same shape and width), pose, drawing touch, cream background, position and size. NO glow, NO blur, no text, no watermark. ';
  const est = 11.0;
  if (spent + est > CAP) log('cap would be exceeded');
  else {
    writeFileSync(`${OUT}/prompt-g14-fox.txt`, p);
    if (DRY) { log(`fox: DRY estimate ¥${est}`); spent += est; }
    else try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [uri(readFileSync('scripts/profileart/refs/g14-fox.jpg'))] } });
      spent += g.yen;
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/g14-fox.webp`, out);
      costs.push({ id: 'fox', yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`g14-fox: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`g14-fox: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

// ---- G15: hamster variants H1 (golden) and H2 (dwarf) from the mouse base. ref g15-mouse.jpg. env ANIMALS = subset ----
if (TASK === 'g15') {
  const { readFileSync } = await import('node:fs');
  const V = {
    H1: 'a GOLDEN HAMSTER painting: warm golden-tan fur on the head and back with a cream muzzle / belly / lower face area, slightly FULLER PUFFY CHEEKS (cheek pouches, a rounder wider lower face), a TINY ROUND tail nub instead of the long thin tail (the long tail is removed completely), a small rosy-yellow-peach blush',
    H2: 'a DWARF HAMSTER painting: white face and cheeks with soft grey-brown fur on the top of the head, a thin dark grey-brown DORSAL STRIPE running down from the forehead between the ears, fuller puffy cheeks, a TINY ROUND tail nub instead of the long thin tail (the long tail is removed completely)',
  };
  const ids = (process.env.ANIMALS || 'H1,H2').split(',');
  let est = 11.0;
  for (const id of ids) {
    if (!V[id]) { log(`g15-${id}: unknown id`); continue; }
    if (spent + est > CAP) { log(`${id}: cap would be exceeded`); continue; }
    const p = `EDIT the reference picture (a mouse): turn it into ${V[id]}. Keep EVERYTHING else exactly the same: the same wide, low, plush head outline and the same BIG ROUND ears (same size and position, soft yellow-tinted pink insides), the body, pose and proportions, the omega mouth, no nose, no brows, the round sunglasses, the butter-yellow robe and cream trim, the pale pearl clasp with cream cords and tassels, the dark trousers, the large white boots with yellow accents, the drawing touch and the cream background, position and size. The whiskers may stay. Do NOT change or redraw anything else. NO glow, NO blur, no text, no watermark. `;
    writeFileSync(`${OUT}/prompt-g15-${id}.txt`, p);
    if (DRY) { log(`${id}: DRY estimate ¥${est}`); spent += est; continue; }
    try {
      const g = await run({ taskType: 'imageInference', model: 'openai:gpt-image@2.5-sunburst', positivePrompt: p, width: 1024, height: 1536, numberResults: 1, settings: { quality: 'high' }, inputs: { referenceImages: [uri(readFileSync('scripts/profileart/refs/g15-mouse.jpg'))] } });
      spent += g.yen; est = Math.max(est, g.yen + 0.2);
      const out = await sharp(g.buf).resize(1024, 1536, { fit: 'cover' }).webp({ quality: 90 }).toBuffer();
      writeFileSync(`${OUT}/g15-hamster-${id}.webp`, out);
      costs.push({ id, yen: +g.yen.toFixed(3), kb: Math.round(out.length / 1024) });
      log(`g15-hamster-${id}: ok ¥${g.yen.toFixed(2)} (total ¥${spent.toFixed(1)}) ${Math.round(out.length / 1024)} KB`);
    } catch (e) { log(`g15-hamster-${id}: error ${String(e).replace(KEY || '\0', '***').slice(0, 500)}`); }
  }
}

writeFileSync(`${OUT}/spent-${TASK}.json`, JSON.stringify({ yen: +spent.toFixed(3), dry: DRY, costs }, null, 1));
log(`run done (${TASK}): ¥${spent.toFixed(2)}${DRY ? ' (DRY estimate)' : ''}`);
