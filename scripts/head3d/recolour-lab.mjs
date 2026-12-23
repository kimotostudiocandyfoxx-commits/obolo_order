// STAGE 3B robe colouring bake-off, option C: ask the image model to repaint the robe of a FINISHED figure in a member colour (synthetic figures only). Dispatch-only (head3d-e2e.yml, script=recolour).
//   node scripts/head3d/recolour-lab.mjs <dir>   env: SRC (figure webp), COLOURS ("sky:whitish,sky:full,..."), DRY, MAX_YEN, M3D_TOOLS, RUNWARE_API_KEY, TAG
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
const DRY = process.env.DRY === '1', KEY = process.env.RUNWARE_API_KEY; if (!KEY && !DRY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const DIR = process.argv[2], SRC = process.env.SRC, TAG = process.env.TAG || 'c1', OUT = `${DIR}/out/recolour/${TAG}`, MAX = Number(process.env.MAX_YEN || 40), YEN = 155;
mkdirSync(OUT, { recursive: true });
const COLOURS = (process.env.COLOURS || 'sky:whitish,sky:full,sakura:whitish,sakura:full').split(',');
const WORDS = { sky: 'soft sky blue', sakura: 'soft sakura pink' };
const log = (s) => { appendFileSync(`${DIR}/out/log.md`, `- ${new Date().toISOString().slice(0, 16)} recolour-lab ${TAG} ${s}\n`); console.log(s); };
if (DRY) { log(`dry: ${COLOURS.length} repaints, estimate ¥${(COLOURS.length * 5.2).toFixed(1)}`); process.exit(0); }
const prompt = ([c, st]) => `The reference picture is a finished chibi character. Redraw EXACTLY the same picture (same pose, same face, skin, hair, sunglasses, animal ears, hands, trousers, boots, same painting style, same framing, same white background) with ONLY the red hooded robe repainted: ` + (st === 'whitish'
  ? `the robe becomes a warm cream-white robe lightly tinted ${WORDS[c]}, with the pattern trim, the round clasp and the two tassels painted in ${WORDS[c]} (the trim a little deeper than the robe)`
  : `the robe becomes a ${WORDS[c]} robe, with the pattern trim in a light tint of the same colour (almost white) and the round clasp and tassels in a deeper ${WORDS[c]}`) + `. Keep the robe's folds, shading, texture and the trim's pattern exactly where they are; do not change anything that is not the robe, the trim, the clasp or the tassels. No text, no frame, no extra objects.`;
const api = async (b, ms = 240_000) => { const r = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(b), signal: AbortSignal.timeout(ms) }); const j = await r.json().catch(() => ({})); if (j.errors?.length && !(j.data ?? []).some((d) => d.imageURL)) throw new Error(`${r.status} ${JSON.stringify(j.errors).slice(0, 300)}`); return j; };
const get = async (u) => Buffer.from(await (await fetch(u, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
const uri = (b) => `data:image/jpeg;base64,${b.toString('base64')}`;
const wait = async (id) => { for (let k = 0; k < 60; k++) { await new Promise((r) => setTimeout(r, 3000)); const d = ((await api([{ taskType: 'getResponse', taskUUID: id }], 60_000)).data ?? []).find((x) => x.taskUUID === id); if (d?.status === 'error') throw new Error('task'); if (d?.imageURL) return d; } throw new Error('timeout'); };
const flat = async (buf) => { const fit = await sharp(buf).flatten({ background: '#fff' }).resize(880, 880, { fit: 'inside' }).png().toBuffer(); return sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#fff' } }).composite([{ input: fit, gravity: 'centre' }]).jpeg({ quality: 93 }).toBuffer(); };
const ref = uri(await flat(readFileSync(SRC)));
let spent = 0;
for (const cs of COLOURS) {
  const f = `${OUT}/${cs.replace(':', '.')}.webp`; if (existsSync(f) || spent * YEN > MAX) continue;
  const t0 = Date.now(), task = randomUUID();
  const j = await api([{ taskType: 'imageInference', taskUUID: task, model: 'openai:gpt-image@2.5-sunburst', positivePrompt: prompt(cs.split(':')), width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'PNG', includeCost: true, inputs: { referenceImages: [ref] }, settings: { quality: 'medium' } }]);
  const d = (j.data ?? []).find((r) => r.taskUUID === task && r.imageURL) ?? (await wait(task)); spent += d.cost ?? 0;
  writeFileSync(f, await sharp(await get(d.imageURL)).webp({ quality: 90 }).toBuffer());
  log(`${cs}: ¥${((d.cost ?? 0) * YEN).toFixed(2)}, ${Math.round((Date.now() - t0) / 1000)} s`);
}
log(`total ¥${(spent * YEN).toFixed(2)}`);
