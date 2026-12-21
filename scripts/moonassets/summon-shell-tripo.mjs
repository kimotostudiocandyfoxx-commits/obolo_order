// Moon summon pad shell: exactly ONE Tripo 3.1 call (through Runware) MULTIVIEW with the 3-view turnaround of the chosen concept s3 (front, side, back in <pictures dir>). Raw GLB -> <out>/shell-raw.glb. Tri budget: faceLimit 2000; the bowl must stay open and flat-bottomed (the hologram rises from it). DO NOT DISPATCH before the owner has chosen and approved.
//   node scripts/moonassets/summon-shell-tripo.mjs <pictures dir> <out dir>   env: RUNWARE_API_KEY, M3D_TOOLS, MAX_YEN (default 50), DRY=1
// DRY=1: no key, no network, no cost; writes a dummy <out>/shell-dry.glb and a dummy response file through the same save path.
// Safety: refuses to call again when shell-raw.glb or shell-response.json already exists (no repeated paid calls);
// the Runware response (urls, cost, no key) is written to disk BEFORE the download so a failed download can be recovered without paying again.
import { mkdirSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!DRY && !KEY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [PIC, OUT] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const CAP = Number(process.env.MAX_YEN || 50);
const YEN = 155;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${DRY ? '[DRY] ' : ''}${s}\n`); console.log(s); };
const SAFE = (e) => (KEY ? String(e).split(KEY).join('***') : String(e)).slice(0, 600);

const jpg = async (f) => `data:image/jpeg;base64,${(await sharp(`${PIC}/${f}.webp`).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer()).toString('base64')}`;
if (DRY) {
  const dimgs = [await jpg('front'), await jpg('side'), await jpg('back')];
  const req = [{ taskType: '3dInference', taskUUID: '<uuid>', model: 'tripo:v3.1@0', inputs: { images: dimgs.map((x) => `<data-uri jpeg ${x.length} chars>`) }, settings: { pbr: false, textureAlignment: 'original_image', faceLimit: 2000 }, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }];
  writeFileSync(`${OUT}/shell-dry-request.json`, JSON.stringify(req, null, 1));
  log(`dry run: built the multiview request (${dimgs.length} images): ${JSON.stringify(req[0].settings)}`);
  writeFileSync(`${OUT}/shell-dry.glb`, Buffer.from('dry-run dummy, not a real glb'));
  writeFileSync(`${OUT}/shell-dry-response.json`, JSON.stringify({ dry: true }));
  log('dry run: wrote shell-dry.glb through the save path, no call made');
  process.exit(0);
}
if (existsSync(`${OUT}/shell-raw.glb`) || existsSync(`${OUT}/shell-response.json`)) { log('shell result already exists, NOT calling Tripo again'); process.exit(0); }
if (CAP < 47) { log(`cap ¥${CAP} is below one call (about ¥46.5), not calling`); process.exit(0); }

const api = async (body, ms = 240_000) => {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length && !(j.data ?? []).some((d) => d.outputs)) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 500)}`);
  return j;
};
const images = [await jpg('front'), await jpg('side'), await jpg('back')];
const taskUUID = randomUUID();
const settings = { pbr: false, textureAlignment: 'original_image', faceLimit: 2000 };
try {
  // same request shape as the sofab call that worked; no retry on purpose (a second call would cost again)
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
  writeFileSync(`${OUT}/shell-response.json`, JSON.stringify({ taskUUID, cost: d.cost, outputs: d.outputs }, null, 1));
  const file = d.outputs.files.find((f) => !f.role) ?? d.outputs.files[0];
  const buf = Buffer.from(await (await fetch(file.url, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
  writeFileSync(`${OUT}/shell-raw.glb`, buf);
  const usd = d.cost ?? 0;
  writeFileSync(`${OUT}/shell-tripo-log.json`, JSON.stringify({ yen: +(usd * YEN).toFixed(1), usd, bytes: buf.length, pics: ['front', 'side', 'back'] }, null, 1));
  log(`shell: ok ${buf.length} bytes, cost $${usd} = ¥${(usd * YEN).toFixed(1)} pics=front+side+back taskUUID=${taskUUID}`);
} catch (e) { log(`shell: error ${SAFE(e)} (taskUUID=${taskUUID})`); process.exitCode = 1; }
