/**
 * The own-look planet gacha end to end with the real providers (client 2026-12-01): ONE pull as the API makes it
 * (LookStepsService.gacha) — four different archetypes of a planet drawn at random, the prompts of packages/ai
 * lookGachaPrompt, Seedream 5.0 Flash at 1248×1664 with the photo as reference, the four painted AT ONCE and cut AT ONCE
 * by the shared model-first cut ladder (media/cutting.ts cutLadder: the background-removal model + the checks + the
 * vision judge; the API's repaint retries left out), then the local skin filter (media/skin.ts). Writes the four
 * paintings, the four cut-outs and timings.json to <out>.
 *   RUNWARE_API_KEY=… GEMINI_API_KEY=… npx --yes tsx@4.19.2 scripts/gacha-e2e.ts <out> <photo.jpg> [planet] [colour]
 * Run by .github/workflows/look-gacha-e2e.yml (≈ ¥12 a run).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createLlm, lookGachaPrompt, RunwareBackgroundRemover, RunwareImageProvider } from '@obolo/ai';
import { drawArchetypes, LOOK_GACHA_MODEL, LOOK_GACHA_SIZE } from '@obolo/shared';
import { cutLadder, ladderRecord, llmCutJudge } from '../src/media/cutting';
import { SkinFilter } from '../src/media/skin';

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
  const drawn = drawArchetypes(planet);
  const t0 = Date.now();
  const s = (t: number) => Math.round((t - t0) / 100) / 10;
  const rows = await Promise.all(
    drawn.map(async (a, i) => {
      const { prompt, key: bg } = lookGachaPrompt({ archetype: a.id, colour, photo: true });
      const row: Record<string, unknown> = { archetype: a.id, key: bg, promptChars: prompt.length };
      try {
        const img = await painter.generate(prompt, i, [photo]);
        row.paintedS = s(Date.now());
        writeFileSync(join(out, `${i + 1}-${a.id}-painted.jpg`), img.data);
        const c0 = Date.now();
        const cut = await cutLadder({ first: { ...img, background: bg }, out: 768, kind: 'figure', model, judge });
        row.cutS = Math.round((Date.now() - c0) / 100) / 10;
        row.cut = cut.ok ? cut.how : `failed (${ladderRecord(cut.tries)})`;
        if (cut.ok) {
          const f = await skin.apply(cut.png);
          row.skin = f.face ? `${(f.skin * 100).toFixed(1)} % in ${f.ms} ms` : `no face (${f.ms} ms)`;
          writeFileSync(join(out, `${i + 1}-${a.id}-cut.png`), cut.png);
          writeFileSync(join(out, `${i + 1}-${a.id}-cut-skin.png`), f.png);
        }
        row.doneS = s(Date.now());
      } catch (e) {
        row.error = String(e).slice(0, 300);
      }
      console.log(JSON.stringify(row));
      return row;
    }),
  );
  const result = { at: new Date().toISOString(), model: LOOK_GACHA_MODEL, size: LOOK_GACHA_SIZE, planet, colour, wallS: s(Date.now()), pictures: rows };
  writeFileSync(join(out, 'timings.json'), JSON.stringify(result, null, 1) + '\n');
  console.log(`wall ${result.wallS} s`);
}
void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
