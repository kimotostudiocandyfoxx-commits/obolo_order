// Moon Bati: exactly ONE Tripo 3.1 call (through Runware) with the hero picture only. Raw GLB -> <out>/<name>-mv-raw.glb (name = bati, or job.name).
//   node scripts/moonassets/bati-tripo-mv.mjs <pictures dir> <out dir>   env: RUNWARE_API_KEY, M3D_TOOLS, MAX_YEN (default 50), DRY=1
// DRY=1: no key, no network, no cost; builds the exact multiview request (pictures elided) and writes it plus a dummy GLB through the same save path.
// Safety: refuses to call again when <name>-mv-raw.glb or <name>-mv-response.json already exists (no repeated paid calls);
// the Runware response (urls, cost, no key) is written to disk BEFORE the download so a failed download can be recovered without paying again.
import { mkdirSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const DRY = process.env.DRY === '1';
const KEY = process.env.RUNWARE_API_KEY;
if (!DRY && !KEY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [PIC0, OUT] = process.argv.slice(2);
// JOB FILE (no workflow edit needed): when design/concepts/moon/bati-original-wings/job/job.json exists, the three pictures are read from that folder
// (front/side/back.webp) and the files are named <job.name>-mv-*; the Bati results stay untouched. job.json: { name, faceLimit }.
const JOBF = 'design/concepts/moon/bati-original-wings/job/job.json';
const JOB = existsSync(JOBF) ? JSON.parse((await import('node:fs')).readFileSync(JOBF, 'utf8')) : null;
const PIC = JOB ? JOBF.replace('/job.json', '') : PIC0;
const NAME = JOB?.name ?? 'bati';
const FACE = JOB?.faceLimit ?? 6000;
mkdirSync(OUT, { recursive: true });
const CAP = Number(process.env.MAX_YEN || 50);
const YEN = 155;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${DRY ? '[DRY] ' : ''}${s}\n`); console.log(s); };
const SAFE = (e) => (KEY ? String(e).split(KEY).join('***') : String(e)).slice(0, 600);

if (existsSync(`${OUT}/${NAME}-mv-raw.glb`) || existsSync(`${OUT}/${NAME}-mv-response.json`)) { log(`${NAME} result already exists, NOT calling Tripo again`); process.exit(0); }
if (CAP < 47) { log(`cap ¥${CAP} is below one call (about ¥46.5), not calling`); process.exit(0); }

const jpg = async (f) => `data:image/jpeg;base64,${(await sharp(`${PIC}/${f}.webp`).flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer()).toString('base64')}`;
const api = async (body, ms = 240_000) => {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length && !(j.data ?? []).some((d) => d.outputs)) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 500)}`);
  return j;
};
if (DRY) {
  const images = [await jpg('front'), await jpg('side'), await jpg('back')];
  const req = [{ taskType: '3dInference', taskUUID: '<uuid>', model: 'tripo:v3.1@0', inputs: { images: images.map((x) => `<data-uri jpeg ${x.length} chars>`) }, settings: { pbr: false, textureAlignment: 'original_image', faceLimit: FACE }, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }];
  writeFileSync(`${OUT}/${NAME}-mv-dry-request.json`, JSON.stringify(req, null, 1));
  writeFileSync(`${OUT}/${NAME}-mv-dry.glb`, Buffer.from('dry-run dummy, not a real glb'));
  log(`dry run: built the multiview request (${images.length} images, no call made): ${JSON.stringify(req[0].settings)}`);
  process.exit(0);
}
const images = [await jpg('front'), await jpg('side'), await jpg('back')];
if (process.env.FOURTH === 'mirror') images.push(`data:image/jpeg;base64,${(await sharp(`${PIC}/side.webp`).flop().flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer()).toString('base64')}`);
const taskUUID = JOB?.resume || randomUUID(); // job.resume = a taskUUID whose first call timed out: poll it only, NO new paid call
const settings = { pbr: false, textureAlignment: 'original_image', faceLimit: FACE };
try {
  // same request shape as the sofab call that worked; no retry on purpose (a second call would cost again)
  const first = JOB?.resume ? {} : await api([{ taskType: '3dInference', taskUUID, model: 'tripo:v3.1@0', inputs: { images }, settings, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }], 120_000);
  let d = (first.data ?? []).find((x) => x.taskUUID === taskUUID && x.outputs?.files?.length);
  for (let k = 0; !d && k < (JOB?.resume ? 300 : 160); k++) {
    await new Promise((r) => setTimeout(r, 5000));
    const j = await api([{ taskType: 'getResponse', taskUUID }], 60_000).catch((e) => { if (JOB?.resume) { console.log('poll:', SAFE(e).slice(0, 200)); return {}; } throw e; });
    const r = (j.data ?? []).find((x) => x.taskUUID === taskUUID);
    if (r?.status === 'error') throw new Error(`tripo error ${JSON.stringify(r).slice(0, 300)}`);
    if (r?.outputs?.files?.length) d = r;
  }
  if (!d) throw new Error(`not back in time, taskUUID=${taskUUID} (do not call again; poll getResponse for this id)`);
  writeFileSync(`${OUT}/${NAME}-mv-response.json`, JSON.stringify({ taskUUID, cost: d.cost, outputs: d.outputs }, null, 1));
  const file = d.outputs.files.find((f) => !f.role) ?? d.outputs.files[0];
  const buf = Buffer.from(await (await fetch(file.url, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
  writeFileSync(`${OUT}/${NAME}-mv-raw.glb`, buf);
  const usd = d.cost ?? 0;
  writeFileSync(`${OUT}/${NAME}-mv-tripo-log.json`, JSON.stringify({ yen: +(usd * YEN).toFixed(1), usd, bytes: buf.length, pics: ['front', 'side', 'back'] }, null, 1));
  log(`${NAME}: ok ${buf.length} bytes, cost $${usd} = ¥${(usd * YEN).toFixed(1)} pics=front+side+back taskUUID=${taskUUID}`);
} catch (e) { log(`${NAME}: error ${SAFE(e)} (taskUUID=${taskUUID})`); process.exitCode = 1; }
