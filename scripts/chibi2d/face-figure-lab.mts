// Lab runner for the REAL face-figure adapter (apps/core/src/figure/runware.ts) on FICTIONAL, synthetic photos only (never a real person).
// Dispatch-only workflow: .github/workflows/face-figure-lab.yml (the Runware key is the GitHub secret RUNWARE_API_KEY; never printed).
//   tsx scripts/chibi2d/face-figure-lab.ts <e2e dir> <out dir>
//   env: RUNWARE_API_KEY, M3D_TOOLS (folder holding node_modules/sharp), ONLY=e02,e03, EARS_JSON={"e02":"dog"}, MAX_YEN (run cap, default 60),
//        TAG (file suffix, default D), CRITIC=0|1 (the adapter's photo-less critic), LIKENESS=0|1 (lab-only critic WITH the photo), TRIES (default 2),
//        DRY=1 (no paid call: prints the estimate and runs the free local checks on the earlier method-B pictures)
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
// the adapter files are CommonJS-flavoured TypeScript (apps/core has no "type": "module"): import them with the default/named interop below
const interop = <T,>(m: any): T => (m && m.default && !('__esModule' in m && Object.keys(m).length > 2) && typeof m.default === 'object' ? { ...m.default, ...m } : m) as T;
const { RunwareFigureGenerator } = interop<typeof import('../../apps/core/src/figure/runware')>(await import('../../apps/core/src/figure/runware'));
const { sharpImageOps } = interop<typeof import('../../apps/core/src/figure/imageOps')>(await import('../../apps/core/src/figure/imageOps'));
const { earsWords, CRITIC_WITH_PHOTO } = interop<typeof import('../../apps/core/src/figure/prompt')>(await import('../../apps/core/src/figure/prompt'));
const { FigureError } = interop<typeof import('../../apps/core/src/figure/types')>(await import('../../apps/core/src/figure/types'));

const DRY = process.env.DRY === '1';
const KEY = process.env.RUNWARE_API_KEY ?? '';
if (!KEY && !DRY) throw new Error('RUNWARE_API_KEY is not set');
const sharp = createRequire(`${process.env.M3D_TOOLS || process.cwd() + '/tools'}/`)('sharp');
const [SRC, OUT] = process.argv.slice(2);
const ROBE = 'design/style-ac/planetmini/d2/out/i2-uranus-gpt.webp';
const TAG = process.env.TAG || 'D';
const RUN_CAP = Number(process.env.MAX_YEN || 60);
const YEN = 155; // the committed logs' rate (the adapter's production default is 160)
const EARS: Record<string, string> = { e01: 'cat', e02: 'dog', e03: 'bear', e04: 'rabbit', e05: 'tiger', e06: 'wolf', e07: 'sheep', e08: 'fox', e09: 'wolf', e10: 'fox', e11: 'panda', e12: 'sheep', d03: 'cat', d05: 'cat', ...(process.env.EARS_JSON ? JSON.parse(process.env.EARS_JSON) : {}) };
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
mkdirSync(OUT, { recursive: true });
const rec = (r: object) => appendFileSync(`${OUT}/steps.jsonl`, JSON.stringify({ at: new Date().toISOString(), tag: TAG, ...r }) + '\n');
const log = (s: string) => { appendFileSync(`${OUT}/log.md`, `- ${new Date().toISOString().slice(0, 16)} ${s}\n`); console.log(s); };

const ops = sharpImageOps(sharp);
const robeRef = readFileSync(ROBE);
const ids = (JSON.parse(readFileSync(`${SRC}/people.json`, 'utf8')).people as { id: string }[]).map((p) => p.id).filter((id) => !ONLY.length || ONLY.includes(id));
const TRIES = Number(process.env.TRIES || 2);
const EST_ONE = 5.5; // yen per try (picture + cut + photo-less critic), from the committed logs

if (DRY) {
  log(`DRY estimate: ${ids.length} people x ${EST_ONE} yen = ¥${(ids.length * EST_ONE).toFixed(1)} (worst case with one re-roll each ¥${(ids.length * EST_ONE * TRIES).toFixed(1)}); run cap ¥${RUN_CAP}`);
  for (const id of ids) {
    const photo = readFileSync(`${SRC}/out/${id}/photo.webp`);
    const prepared = await ops.photoForModel(photo);
    const b = `apps/web/public/lab/chibi2d-gl/${id}.B.webp`;
    const g = existsSync(b) ? await ops.alphaGate(await sharp(readFileSync(b)).png().toBuffer()) : { ok: false, why: 'no method-B picture' };
    log(`${id}: photo ${photo.length} B -> prepared ${prepared.length} B jpeg; local gate on method B: ${g.ok ? 'ok' : g.why}`);
  }
  process.exit(0);
}

// every network call is timed (no bodies, no URLs with data)
const calls: { what: string; ms: number }[] = [];
const timedFetch: typeof fetch = async (u, init) => {
  const t = Date.now();
  const res = await fetch(u, init);
  const what = String(u).includes('chat/completions') ? 'critic' : String(u).includes('api.runware.ai/v1') ? (String(init?.body ?? '').includes('removeBackground') ? 'cut' : String(init?.body ?? '').includes('imageInference') ? 'generate' : 'poll') : 'download';
  calls.push({ what, ms: Date.now() - t });
  return res;
};
const gen = new RunwareFigureGenerator({ apiKey: KEY, ops, robeRef, critic: process.env.CRITIC !== '0', tries: TRIES, yenPerUsd: YEN, fetch: timedFetch });

async function likeness(id: string, photo: Buffer, figure: Buffer): Promise<{ usd: number; a?: Record<string, unknown> }> {
  const parts: object[] = [];
  for (const [label, buf] of [['A (the photo)', photo], ['B (the chibi)', figure]] as const) {
    const jpg = await sharp(buf).flatten({ background: '#ffffff' }).resize({ width: 512, height: 512, fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
    parts.push({ type: 'text', text: `Picture ${label}:` }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${jpg.toString('base64')}` } });
  }
  parts.push({ type: 'text', text: CRITIC_WITH_PHOTO(earsWords(EARS[id] ?? 'cat')) });
  const res = await fetch('https://api.runware.ai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` }, body: JSON.stringify({ model: 'google:gemini@3.8-flash', messages: [{ role: 'user', content: parts }], max_tokens: 1500 }), signal: AbortSignal.timeout(180_000) });
  const j: any = await res.json().catch(() => ({}));
  const u = j.usage ?? {};
  const usd = Number(u.cost ?? j.cost ?? 0) || (((u.prompt_tokens ?? 0) * 0.5 + (u.completion_tokens ?? 0) * 3) / 1e6);
  const m = String(j?.choices?.[0]?.message?.content ?? '').match(/\{[\s\S]*\}/);
  try { return { usd, a: m ? JSON.parse(m[0]) : undefined }; } catch { return { usd }; }
}

let spent = 0;
for (const id of ids) {
  const out = `${OUT}/${id}.${TAG}.webp`;
  if (existsSync(out)) { log(`${id}: exists, skipped (never paid twice)`); continue; }
  if (spent + EST_ONE > RUN_CAP) { log(`run cap ¥${RUN_CAP} reached (¥${spent.toFixed(1)}), stopping`); break; }
  const photo = readFileSync(`${SRC}/out/${id}/photo.webp`);
  calls.length = 0;
  const t0 = Date.now();
  try {
    const r = await gen.generate({ photo, earsId: EARS[id] ?? 'cat', glassesId: 'round' });
    spent += r.yen;
    writeFileSync(out, r.full);
    writeFileSync(`${OUT}/${id}.${TAG}-t.webp`, r.thumb);
    let lk: Awaited<ReturnType<typeof likeness>> = { usd: 0 };
    if (process.env.LIKENESS !== '0') { lk = await likeness(id, photo, await sharp(r.full).png().toBuffer()); spent += lk.usd * YEN; }
    rec({ id, ok: true, yen: +r.yen.toFixed(2), attempts: r.attempts, seconds: +r.seconds.toFixed(1), wall: +((Date.now() - t0) / 1000).toFixed(1), calls: [...calls], likeness: lk.a, likenessYen: +(lk.usd * YEN).toFixed(2) });
    log(`${id}: saved ¥${r.yen.toFixed(1)} ${r.seconds.toFixed(0)} s attempts ${r.attempts}${lk.a ? ` likeness ${lk.a.likeness}` : ''}`);
  } catch (e) {
    const code = e instanceof FigureError ? e.code : 'error';
    if (e instanceof FigureError) spent += e.spentYen;
    rec({ id, ok: false, code, yen: e instanceof FigureError ? +e.spentYen.toFixed(2) : 0, why: String((e as Error).message).slice(0, 200), wall: +((Date.now() - t0) / 1000).toFixed(1), calls: [...calls] });
    log(`${id}: FAILED ${code} ${String((e as Error).message).slice(0, 160)}`);
  }
}
writeFileSync(`${OUT}/spent.${TAG}.json`, JSON.stringify({ yen: +spent.toFixed(1), ids }));
log(`run done: ¥${spent.toFixed(1)}`);
