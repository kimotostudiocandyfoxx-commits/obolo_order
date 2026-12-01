/**
 * The own-look planet gacha end to end with the real providers (client 2026-12-01): ONE pull as the API makes it
 * (LookStepsService.gacha) — ALL 8 archetypes of a planet, the prompts of packages/ai lookGachaPrompt, Seedream 5.0 Flash
 * at 1248×1664 with the photo as reference, painted through the same pool (AdaptivePool: 8 at once, 4 after a refusal),
 * each cut as soon as it is painted by the shared model-first cut ladder (media/cutting.ts cutLadder: the
 * background-removal model + the checks + the vision judge; the API's repaint retries left out), a failed look painted
 * once more (eachOnceMore), then the local skin filter (media/skin.ts). Writes small copies of the paintings and of the
 * cut-outs (webp) and timings.json (each look's ready time, the 4th / 8th ready, the wall time, the Runware ¥) to <out>.
 *   RUNWARE_API_KEY=… GEMINI_API_KEY=… npx --yes tsx@4.19.2 scripts/gacha-e2e.ts <out> <photo.jpg> [planet] [colour]
 * Run by .github/workflows/look-gacha-e2e.yml (≈ ¥25 a run).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createLlm, lookGachaPrompt, RunwareBackgroundRemover, RunwareImageProvider, setCostSink, type CostEvent } from '@obolo/ai';
import { DEFAULT_COST_RATES, gachaArchetypesOf, LOOK_GACHA_MODEL, LOOK_GACHA_SIZE } from '@obolo/shared';
import sharp from 'sharp';
import { cutLadder, ladderRecord, llmCutJudge } from '../src/media/cutting';
import { SkinFilter } from '../src/media/skin';
import { AdaptivePool, eachOnceMore } from '../src/look/gacha-pool';

async function main() {
  const [out, photoPath, planet = 'earth', colour = 'sky'] = process.argv.slice(2);
  const key = process.env.RUNWARE_API_KEY;
  if (!out || !photoPath || !key) throw new Error('usage: RUNWARE_API_KEY=… gacha-e2e.ts <out> <photo.jpg> [planet] [colour]');
  mkdirSync(out, { recursive: true });
  const painter = new RunwareImageProvider(key, LOOK_GACHA_SIZE, 12, 115_000, LOOK_GACHA_MODEL);
  const model = new RunwareBackgroundRemover(key);
  const llm = createLlm({ geminiApiKey: process.env.GEMINI_API_KEY });
  const judge = llmCutJudge(llm);
  const skin = new SkinFilter();
  const photo = { data: readFileSync(photoPath), mime: 'image/jpeg' };
  const all = gachaArchetypesOf(planet);
  const pool = new AdaptivePool();
  const rows: Record<string, unknown>[] = all.map((a) => ({ archetype: a.id, tries: 0 }));
  const ready: number[] = [];
  const t0 = Date.now();
  const s = (t: number) => Math.round((t - t0) / 100) / 10;
  // the provider money of the pull, as metered by packages/ai (Runware's own `cost`, Gemini's tokens)
  const costs: CostEvent[] = [];
  setCostSink((e) => costs.push(e));
  const run = () =>
    eachOnceMore(
      all.map((a, i) => ({ a, i })),
      async ({ a, i }, attempt) => {
        const row = rows[i];
        row.tries = attempt + 1;
        const { prompt, key: bg } = lookGachaPrompt({ archetype: a.id, colour, photo: true });
        row.key = bg;
        row.promptChars = prompt.length;
        const img = await pool.run(() => painter.generate(prompt, i + attempt * 10, [photo]));
        row.paintedS = s(Date.now());
        writeFileSync(join(out, `${i + 1}-${a.id}-painted.jpg`), await sharp(img.data).resize({ width: 480 }).jpeg({ quality: 72 }).toBuffer());
        const c0 = Date.now();
        const cut = await cutLadder({ first: { ...img, background: bg }, out: 768, kind: 'figure', model, judge });
        row.cutS = Math.round((Date.now() - c0) / 100) / 10;
        row.cut = cut.ok ? cut.how : `failed (${ladderRecord(cut.tries)})`;
        if (!cut.ok) return null;
        const f = await skin.apply(cut.png);
        row.skin = f.face ? `${(f.skin * 100).toFixed(1)} % in ${f.ms} ms` : `no face (${f.ms} ms)`;
        writeFileSync(join(out, `${i + 1}-${a.id}-cut-skin.webp`), await sharp(f.png).webp({ quality: 82 }).toBuffer());
        row.readyS = s(Date.now());
        return a.id;
      },
      (id) => {
        ready.push(s(Date.now()));
        console.log(`ready ${ready.length}/8 at ${ready[ready.length - 1]} s: ${id}`);
      },
      ({ a }, attempt, e) => {
        const row = rows[all.indexOf(a)];
        row[attempt ? 'error2' : 'error1'] = e ? String(e).slice(0, 240) : 'not cut cleanly';
      },
    );
  const got = await run();
  const wall = s(Date.now());
  const byModel: Record<string, { usd: number; calls: number; exact: boolean }> = {};
  for (const e of costs) {
    const k = `${e.provider}:${e.model}`;
    const m = (byModel[k] ??= { usd: 0, calls: 0, exact: true });
    m.usd = Math.round((m.usd + (e.usd ?? 0)) * 100000) / 100000;
    m.calls++;
    m.exact &&= e.exact;
  }
  const runwareUsd = costs.reduce((x, e) => x + (e.usd ?? 0), 0);
  const result = {
    at: new Date().toISOString(),
    model: LOOK_GACHA_MODEL,
    size: LOOK_GACHA_SIZE,
    planet,
    colour,
    looks: got.length,
    readyS: ready,
    fourthReadyS: ready[3] ?? null,
    allReadyS: ready.length === all.length ? ready[ready.length - 1] : null,
    wallS: wall,
    narrowedTo: pool.narrowed ? pool.limit : null,
    meteredUsd: Math.round(runwareUsd * 10000) / 10000,
    meteredJpy: Math.round(runwareUsd * DEFAULT_COST_RATES.usdJpy * 100) / 100,
    byModel,
    pictures: rows,
  };
  writeFileSync(join(out, 'timings.json'), JSON.stringify(result, null, 1) + '\n');
  console.log(`${got.length}/8 — 4th ready ${result.fourthReadyS} s, all ${result.allReadyS} s, wall ${wall} s, metered ¥${result.meteredJpy}`);
}
void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
