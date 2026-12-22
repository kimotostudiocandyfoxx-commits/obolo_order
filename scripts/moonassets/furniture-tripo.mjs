// Moon furniture phase 2, step 2: exactly ONE Tripo 3.1 multiview call (through Runware) for ONE item: front/side/back from <phase2>/<item>/. Raw GLB -> <phase2>/<item>/raw.glb.
//   node scripts/moonassets/furniture-tripo.mjs <phase2 dir>   env: RUNWARE_API_KEY, M3D_TOOLS, ITEM, TOTAL_CAP (default 165), FACE_LIMIT (default 6000), DRY=1
// Safety: refuses when raw.glb / response.json exist; refuses when ledger + 46.5 > TOTAL_CAP; response (no key) is written to disk BEFORE the download.
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
const DRY = process.env.DRY === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!DRY && !KEY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const OUT = process.argv[2], ITEM = process.env.ITEM, DIR = `${OUT}/${ITEM}`;
const TOTAL = Number(process.env.TOTAL_CAP || 165), YEN = 155;
mkdirSync(DIR, { recursive: true });
const ledgerF = `${OUT}/ledger.json`;
const ledger = existsSync(ledgerF) ? JSON.parse(readFileSync(ledgerF, 'utf8')) : { yen: 0, entries: [] };
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${DRY ? '[DRY] ' : ''}${ITEM}: ${s}\n`); console.log(s); };
const SAFE = (e) => (KEY ? String(e).split(KEY).join('***') : String(e)).slice(0, 600);
const jpg = async (f) => `data:image/jpeg;base64,${(await sharp(`${DIR}/${f}.webp`).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer()).toString('base64')}`;
const settings = { pbr: false, textureAlignment: 'original_image', faceLimit: Number(process.env.FACE_LIMIT || 6000) };
if (DRY) {
  const im = [await jpg('front'), await jpg('side'), await jpg('back')];
  writeFileSync(`${DIR}/dry-request.json`, JSON.stringify([{ taskType: '3dInference', model: 'tripo:v3.1@0', images: im.map((x) => x.length), settings }], null, 1));
  log(`dry run: built the multiview request (3 images) ${JSON.stringify(settings)}; ledger ¥${ledger.yen}; one call is about ¥46.5`);
  process.exit(0);
}
if (existsSync(`${DIR}/raw.glb`) || existsSync(`${DIR}/response.json`)) { log('result already exists, NOT calling Tripo again'); process.exit(0); }
if (ledger.yen + 46.5 > TOTAL + 0.001) { log(`refused: ledger ¥${ledger.yen} + Tripo ¥46.5 would pass the total cap ¥${TOTAL}`); process.exit(0); }
const api = async (body, ms = 240_000) => {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length && !(j.data ?? []).some((d) => d.outputs)) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 500)}`);
  return j;
};
const images = [await jpg('front'), await jpg('side'), await jpg('back')];
const taskUUID = randomUUID();
try {
  const first = await api([{ taskType: '3dInference', taskUUID, model: 'tripo:v3.1@0', inputs: { images }, settings, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }], 120_000);
  let d = (first.data ?? []).find((x) => x.taskUUID === taskUUID && x.outputs?.files?.length);
  for (let k = 0; !d && k < 160; k++) {
    await new Promise((r) => setTimeout(r, 5000));
    const j = await api([{ taskType: 'getResponse', taskUUID }], 60_000);
    const r = (j.data ?? []).find((x) => x.taskUUID === taskUUID);
    if (r?.status === 'error') throw new Error(`tripo error ${JSON.stringify(r).slice(0, 300)}`);
    if (r?.outputs?.files?.length) d = r;
  }
  if (!d) throw new Error(`not back in time, taskUUID=${taskUUID} (do not call again; poll getResponse for this id)`);
  writeFileSync(`${DIR}/response.json`, JSON.stringify({ taskUUID, cost: d.cost, outputs: d.outputs }, null, 1));
  const usd = d.cost ?? 0;
  ledger.yen = +(ledger.yen + usd * YEN).toFixed(2); ledger.entries.push({ item: ITEM, step: 'tripo', yen: +(usd * YEN).toFixed(2), usd });
  writeFileSync(ledgerF, JSON.stringify(ledger, null, 1));
  const file = d.outputs.files.find((f) => !f.role) ?? d.outputs.files[0];
  const buf = Buffer.from(await (await fetch(file.url, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
  writeFileSync(`${DIR}/raw.glb`, buf);
  log(`tripo ok ${buf.length} bytes, cost $${usd} = ¥${(usd * YEN).toFixed(1)} taskUUID=${taskUUID}; phase-2 ledger ¥${ledger.yen}`);
} catch (e) { log(`tripo error ${SAFE(e)} (taskUUID=${taskUUID})`); process.exitCode = 1; }
