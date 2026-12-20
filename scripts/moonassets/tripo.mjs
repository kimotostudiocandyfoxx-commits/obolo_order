// Tripo 3.1 through Runware (same call as scripts/head3d/e2e.mjs), one call per target. Raw GLB -> <tripo dir>/<name>-raw.glb.
//   node scripts/moonassets/tripo.mjs <pictures dir> <out dir>   env: RUNWARE_API_KEY, M3D_TOOLS, TARGETS=sofa,cloud, SOFA_MODE=hero|multi, MAX_YEN (default 300)
// One call per target, no retry: the credit use is reported (usd, yen at 155) in <out>/tripo-log.json.
import { mkdirSync, writeFileSync, appendFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [PIC, OUT] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const TARGETS = (process.env.TARGETS || 'sofa,cloud').split(',').filter(Boolean);
const MODE = process.env.SOFA_MODE || 'hero';
const CAP = Number(process.env.MAX_YEN || 300);
const YEN = 155;
const log = (s) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };
const jpg = async (f) => `data:image/jpeg;base64,${(await sharp(`${PIC}/${f}.webp`).flatten({ background: '#d9d9d9' }).jpeg({ quality: 92 }).toBuffer()).toString('base64')}`;
const api = async (body, ms = 240_000) => {
  const res = await fetch('https://api.runware.ai/v1', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  if (j.errors?.length && !(j.data ?? []).some((d) => d.outputs)) throw new Error(`${res.status} ${JSON.stringify(j.errors).slice(0, 500)}`);
  return j;
};
const plan = {
  sofa: { name: 'sofa', pics: MODE === 'multi' ? ['sofa_hero', 'sofa_side', 'sofa_back'] : ['sofa_hero'], face: 20000 },
  cloud: { name: 'cloudring', pics: ['cloud_hi34'], face: 12000 },
};
let spent = 0;
const report = [];
for (const t of TARGETS) {
  const p = plan[t]; if (!p) continue;
  if (spent >= CAP) { log(`${t}: skipped, cap ¥${CAP} reached`); continue; }
  const images = await Promise.all(p.pics.map(jpg));
  const taskUUID = randomUUID();
  try {
    const settings = { pbr: false, textureAlignment: 'original_image', faceLimit: p.face };
    const inputs = { images }; // Runware tripo wants inputs.images (an array, one picture is fine)
    let first;
    try { first = await api([{ taskType: '3dInference', taskUUID, model: 'tripo:v3.1@0', inputs, settings, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }], 120_000); }
    catch (e) {
      if (images.length > 1 || !/image/i.test(String(e))) throw e;
      log(`${t}: single "image" input refused (${String(e).slice(0, 200)}), one retry with images:[..]`);
      first = await api([{ taskType: '3dInference', taskUUID, model: 'tripo:v3.1@0', inputs: { images }, settings, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }], 120_000);
    }
    let d = (first.data ?? []).find((x) => x.taskUUID === taskUUID && x.outputs?.files?.length);
    for (let k = 0; !d && k < 160; k++) {
      await new Promise((r) => setTimeout(r, 5000));
      const j = await api([{ taskType: 'getResponse', taskUUID }], 60_000);
      const r = (j.data ?? []).find((x) => x.taskUUID === taskUUID);
      if (r?.status === 'error') throw new Error(`tripo error ${JSON.stringify(r).slice(0, 300)}`);
      if (r?.outputs?.files?.length) d = r;
    }
    if (!d) throw new Error('not back in time');
    const file = d.outputs.files.find((f) => !f.role) ?? d.outputs.files[0];
    const buf = Buffer.from(await (await fetch(file.url, { signal: AbortSignal.timeout(120_000) })).arrayBuffer());
    writeFileSync(`${OUT}/${p.name}-raw.glb`, buf);
    const usd = d.cost ?? 0; spent += usd * YEN;
    report.push({ target: t, pics: p.pics, bytes: buf.length, usd, yen: +(usd * YEN).toFixed(1) });
    log(`${t}: ok ${buf.length} bytes, cost $${usd} = ¥${(usd * YEN).toFixed(1)} (total ¥${spent.toFixed(1)}) pics=${p.pics.join('+')}`);
  } catch (e) { log(`${t}: error ${String(e).split(KEY).join('***').slice(0, 600)}`); report.push({ target: t, error: true }); }
}
writeFileSync(`${OUT}/tripo-log.json`, JSON.stringify({ yen: +spent.toFixed(1), report }, null, 1));
log(`run done: ¥${spent.toFixed(1)}`);
