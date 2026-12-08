/**
 * Client 2026-12-08: v1 vs v2 samples of the own-look gacha, on the production painter (Seedream 5.0 Flash, 3:4),
 * from FICTIONAL synthetic portraits only (design/style-samples/human/ref-*.jpg — never real photos).
 * The key is read from the environment (RUNWARE_API_KEY) or injected by the network proxy (a dummy is sent then).
 *
 *   npx tsx scripts/look-lab/v2-samples.ts <out-dir> <plan.json>
 *
 * plan.json: [{ "name": "b-red-saturn-v2", "ref": "ref-b", "colour": "red", "planet": "saturn", "gen": "v2",
 *               "lean"?: "cool", "likeness"?: "just", "only"?: ["agent", …] }]
 * Writes <name>/<slot>.jpg, <name>/meta.json (prompts, caption, guess, cost, model) — the caption is about a synthetic person.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { RunwareImageProvider } from '../../packages/ai/src/images';
import { lookGachaPrompt } from '../../packages/ai/src/prompts/lookGacha';
import { LOOK_CAPTION_PROMPT, lookGachaPromptV2, parseLookCaption } from '../../packages/ai/src/prompts/lookGachaV2';
import { gachaArchetypesOf, LOOK_GACHA_MODEL, LOOK_GACHA_SIZE } from '../../packages/shared/src/lookGacha';
import { gachaV2ArchetypesOf, leanOf, type LookLean } from '../../packages/shared/src/lookGachaV2';

const KEY = process.env.RUNWARE_API_KEY || 'proxy-injected';
const CAPTION_MODEL = 'google:gemini@3.8-flash';

interface Item { name: string; ref: string; colour: string; planet: string; gen: 'v1' | 'v2'; lean?: LookLean; likeness?: 'soft' | 'just' | 'close'; only?: string[] }

async function caption(photo: Buffer): Promise<{ caption: string; presentation: 'masc' | 'fem' | 'neutral'; raw: string }> {
  const res = await fetch('https://api.runware.ai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify({
      model: CAPTION_MODEL,
      max_tokens: 4096 + 300,
      reasoning_effort: 'low',
      messages: [{ role: 'user', content: [{ type: 'text', text: LOOK_CAPTION_PROMPT }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${photo.toString('base64')}` } }] }],
    }),
  });
  const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const raw = j.choices?.[0]?.message?.content ?? JSON.stringify(j).slice(0, 300);
  return { ...parseLookCaption(raw), raw };
}

async function main() {
  const [out, planPath] = process.argv.slice(2);
  const plan = JSON.parse(await readFile(planPath, 'utf8')) as Item[];
  const painter = new RunwareImageProvider(KEY, LOOK_GACHA_SIZE as [number, number], 8, 180_000, LOOK_GACHA_MODEL);
  const captions = new Map<string, Awaited<ReturnType<typeof caption>>>();
  for (const it of plan) {
    const photo = await readFile(resolve('design/style-samples/human', `${it.ref}.jpg`));
    if (it.gen === 'v2' && !captions.has(it.ref)) captions.set(it.ref, await caption(photo));
    const cap = captions.get(it.ref);
    const lean = leanOf(it.lean, cap?.presentation);
    const all = it.gen === 'v2' ? gachaV2ArchetypesOf(it.planet) : gachaArchetypesOf(it.planet);
    const list = all.filter((a) => !it.only || it.only.some((o) => a.id.endsWith(o)));
    const dir = join(out, it.name);
    await mkdir(dir, { recursive: true });
    const meta: Record<string, unknown> = { ...it, lean, caption: cap?.caption, guess: cap?.presentation, model: LOOK_GACHA_MODEL, looks: [] as unknown[] };
    const t0 = Date.now();
    await Promise.all(
      list.map(async (a, i) => {
        const idx = all.findIndex((x) => x.id === a.id);
        const { prompt, key } =
          it.gen === 'v2'
            ? lookGachaPromptV2({ archetype: a.id, colour: it.colour, photo: true, lean, caption: cap?.caption, likeness: it.likeness, variant: idx })
            : lookGachaPrompt({ archetype: a.id, colour: it.colour, photo: true });
        try {
          const img = await painter.generate(prompt, i, [{ data: photo, mime: 'image/jpeg' }]);
          await writeFile(join(dir, `${String(idx + 1).padStart(2, '0')}-${a.id}.jpg`), img.data);
          (meta.looks as unknown[]).push({ id: a.id, ja: a.ja, key, ok: true, prompt });
        } catch (e) {
          (meta.looks as unknown[]).push({ id: a.id, ja: a.ja, key, ok: false, error: String(e).slice(0, 200), prompt });
        }
      }),
    );
    meta.seconds = Math.round((Date.now() - t0) / 1000);
    await writeFile(join(dir, 'meta.json'), JSON.stringify(meta, null, 2));
    console.log(`${it.name}: ${(meta.looks as { ok: boolean }[]).filter((l) => l.ok).length}/${list.length} in ${meta.seconds}s (lean ${lean}, guess ${cap?.presentation ?? '-'})`);
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
