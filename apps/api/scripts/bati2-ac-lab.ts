/**
 * client 2026-12-11: {bati2} in the AC world style — how to get it cheaply. The SAME trait sets (animal × egg season ×
 * form plan, synthetic) painted by each method, then each picture checked the same way:
 *   OLD  today's pipeline (Seedream 5.0 Flash + the classic style sheet, bati2Prompt) — the before
 *   M0   GPT-Image-2.5 Sunburst + the AC references, bati2PromptAc — the quality reference
 *   M1a  Seedream 5.0 Flash + the AC references, bati2PromptAc
 *   M1b  FLUX.2 klein 9B + the AC references, bati2PromptAc
 *   M2a  make once, then edit: an M0 creature of another set (same season) as the base, repainted as this animal on Seedream Flash
 *   M2b  the same edit on FLUX.2 klein 9B
 *   M3   a cheap draft (klein 4B, no references) restyled to AC on Seedream Flash (two pictures)
 * Each picture: green-key cut-out (as the app), time, cost (Runware's own), the cheap vision model's checks (anatomy,
 * one creature, flat background, touch, animal readable) and the voice pick (BATI2_VOICE_LOOK_PROMPT) plus an open
 * "which voice is missing" answer. Writes design/style-ac/bati2-lab/ (or, with LAB_MODE=audit, design/style-ac/bati2-audit/:
 * AUDIT_METHOD over the 32 audit sets).
 *   RUNWARE_API_KEY=… npx tsx scripts/bati2-ac-lab.ts   (cwd apps/api)
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { batiFormPromptAc, batiFormPromptV2, decideBatiFormsV2, RunwareGeminiProvider, runwareImageTask, setCostSink, type BatiFormPlanV2, type GeneratedImage } from '@obolo/ai';
import { BATI2_VOICE_LOOK_PROMPT, BATI2_VOICE_LOOK_PROMPT_V2, bati2StyleOf, bati2StyleOfScores, type Bati2Season, type BatiFamiliar } from '@obolo/shared';
import sharp from 'sharp';
import { BATI2_SPECIES_SYSTEM, bati2AcStyle, bati2BasePromptAc, bati2EditPromptAc, bati2Plans, bati2Prompt, bati2PromptAc, bati2PromptAcLocked, bati2Style, parseBati2Species, type Bati2Species } from '../src/look/bati2';
import { KEY_WORDS, KEYS, type KeyName } from '../src/media/keying';
import { BATI2_SPECIES_PRESETS } from '../src/look/bati2-species';

const ROOT = resolve(__dirname, '../../..');
const MODE = process.env.LAB_MODE === 'audit' || process.env.LAB_MODE === 'classify' ? 'audit' : process.env.LAB_MODE === 'lab2' ? 'lab2' : 'lab';
const OUT = resolve(ROOT, MODE === 'audit' ? 'design/style-ac/bati2-audit' : MODE === 'lab2' ? 'design/style-ac/bati2-lab2' : 'design/style-ac/bati2-lab');
const KEY = process.env.RUNWARE_API_KEY!;
const GREEN = 'pure chroma-key green (#00FF00)'; // apps/api/src/media/keying.ts KEY_WORDS.green
const SEEDREAM = 'bytedance:seedream@5.0-flash';
const SUNBURST = 'openai:gpt-image@2.5-sunburst';
const KLEIN9 = 'runware:400@2';
const KLEIN4 = 'runware:400@4';

interface TraitSet {
  /** b2: {bati2} (animal × season); b1: the first {bati} (food × moon/sun egg) */
  kind?: 'b1' | 'b2';
  id: string;
  animal: string;
  season: Bati2Season;
  plan: number;
}
/** the first {bati}'s 8 lab sets: food × egg (moon = winter column, sun = summer column), the form index turning */
const B1_SETS: TraitSet[] = [
  { kind: 'b1', id: 'f1', animal: 'プリン', season: 'winter', plan: 0 },
  { kind: 'b1', id: 'f2', animal: 'カレーライス', season: 'summer', plan: 1 },
  { kind: 'b1', id: 'f3', animal: 'おにぎり', season: 'winter', plan: 2 },
  { kind: 'b1', id: 'f4', animal: 'いちご', season: 'summer', plan: 3 },
  { kind: 'b1', id: 'f5', animal: 'ラーメン', season: 'winter', plan: 1 },
  { kind: 'b1', id: 'f6', animal: 'たこ焼き', season: 'summer', plan: 0 },
  { kind: 'b1', id: 'f7', animal: 'メロンパン', season: 'winter', plan: 3 },
  { kind: 'b1', id: 'f8', animal: 'すし', season: 'summer', plan: 2 },
];
const egg = (s: TraitSet): BatiFamiliar => (s.season === 'summer' ? 'sun' : 'moon');
const b1Plans: Record<string, BatiFormPlanV2> = {};
/** the 8 lab sets: both seasons, small / big / scaly / winged / insect / sea */
const LAB_SETS: TraitSet[] = [
  { id: 's1', animal: 'ハムスター', season: 'winter', plan: 0 },
  { id: 's2', animal: 'ゴリラ', season: 'summer', plan: 2 },
  { id: 's3', animal: 'ドラゴン', season: 'winter', plan: 3 },
  { id: 's4', animal: 'ねこ', season: 'summer', plan: 0 },
  { id: 's5', animal: 'ゾウ', season: 'winter', plan: 1 },
  { id: 's6', animal: 'サメ', season: 'summer', plan: 1 },
  { id: 's7', animal: 'フクロウ', season: 'winter', plan: 2 },
  { id: 's8', animal: 'カブトムシ', season: 'summer', plan: 3 },
];
/** the 32 audit sets: 16 animals × both seasons, the form plan turning */
const AUDIT_ANIMALS = ['ハムスター', 'うさぎ', 'ねこ', 'いぬ', 'ペンギン', 'オオカミ', 'キツネ', 'ドラゴン', 'ゴリラ', 'ゾウ', 'クマ', 'サメ', 'ヘビ', 'フクロウ', 'カブトムシ', 'タコ'];
const AUDIT_SETS: TraitSet[] = AUDIT_ANIMALS.flatMap((animal, i) =>
  (['winter', 'summer'] as const).map((season, k) => ({ id: `a${String(i * 2 + k + 1).padStart(2, '0')}`, animal, season, plan: (i + k * 2) % 4 })),
);

let spent = 0;
setCostSink((e) => {
  spent += e.usd ?? 0;
});

async function paint(model: string, prompt: string, refs: GeneratedImage[], size: number | [number, number] = 1024): Promise<{ img: GeneratedImage; usd: number; ms: number }> {
  const t0 = Date.now();
  for (let k = 0; ; k++) {
    try {
      const taskUUID = crypto.randomUUID();
      const task = runwareImageTask(model, taskUUID, prompt, size, refs);
      const res = await fetch('https://api.runware.ai/v1', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
        body: JSON.stringify([task]),
        signal: AbortSignal.timeout(180_000),
      });
      const j = (await res.json().catch(() => ({}))) as { data?: { imageURL?: string; cost?: number }[]; errors?: unknown[] };
      let url = j.data?.[0]?.imageURL;
      let usd = j.data?.[0]?.cost ?? 0;
      if (!url && !j.errors?.length) {
        for (let w = 0; w < 50 && !url; w++) {
          await new Promise((r) => setTimeout(r, 3000));
          const r2 = await fetch('https://api.runware.ai/v1', {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
            body: JSON.stringify([{ taskType: 'getResponse', taskUUID }]),
          });
          const j2 = (await r2.json().catch(() => ({}))) as { data?: { taskUUID?: string; imageURL?: string; cost?: number; status?: string }[] };
          const d = (j2.data ?? []).find((x) => x.taskUUID === taskUUID);
          if (d?.status === 'error') throw new Error(JSON.stringify(d).slice(0, 300));
          if (d?.imageURL) {
            url = d.imageURL;
            usd = d.cost ?? usd;
          }
        }
      }
      if (!url) throw new Error(`${model} ${res.status} ${JSON.stringify(j.errors ?? j).slice(0, 300)}`);
      spent += usd;
      const got = await fetch(url);
      return { img: { data: Buffer.from(await got.arrayBuffer()), mime: 'image/jpeg' }, usd, ms: Date.now() - t0 };
    } catch (e) {
      if (k >= 2) throw e;
      await new Promise((r) => setTimeout(r, 5000 * (k + 1)));
    }
  }
}

const QA_PROMPT = [
  'You are checking a generated picture of a small fantasy companion creature, meant to be cut out from a flat green background.',
  'Answer ONLY a JSON object with these keys:',
  '"animal": what animal it reads as (English, 1-3 words);',
  '"anatomy_ok": true/false (false if broken anatomy: extra/missing limbs, merged parts, melted face, wrong eyes);',
  '"one_creature": true/false;',
  '"touch": one of "painterly" (visible brush strokes, oil/gouache painting look), "anime-cel" (flat cel shading, clean lines), "3d" (glossy CG render), "other";',
  '"gender_feel": one of "boyish", "girlish", "neutral";',
  '"size_feel": one of "tiny", "small", "medium", "big-heavy";',
  '"vibe": up to 4 English words about its personality from the look;',
  '"voice_fit": which of these voices fits best: "cute" (sweet, soft, slightly high), "cool" (composed, crisp, quiet confidence), "mystic" (dreamy, ethereal, breathy), "genki" (lively, bouncy, bright);',
  '"fit_score": 1-5, how well that best voice really fits this creature (5 = perfect, 2 or less = none of the four really fits);',
  '"missing_voice": if fit_score <= 3, describe in a few English words the voice it would really need (e.g. "deep gruff low", "tiny squeaky", "old wise slow"), else "".',
].join(' ');

async function check(llm: RunwareGeminiProvider, png: Buffer, formId?: string) {
  const [voice, qa, v2] = await Promise.all([
    llm.perceive({ mime: 'image/png', data: png }, BATI2_VOICE_LOOK_PROMPT).catch((e) => `ERR ${String(e)}`),
    llm.perceive({ mime: 'image/png', data: png }, QA_PROMPT).catch((e) => `ERR ${String(e)}`),
    // the app's question now (round 2: scores + the form's designed vibe)
    llm.perceive({ mime: 'image/png', data: png }, BATI2_VOICE_LOOK_PROMPT_V2).catch((e) => `ERR ${String(e)}`),
  ]);
  const voice2 = bati2StyleOfScores(v2, formId);
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(qa.replace(/^```(json)?/m, '').replace(/```\s*$/m, '').trim());
  } catch {
    parsed = { raw: qa };
  }
  return { voice: bati2StyleOf(voice), voiceRaw: voice.slice(0, 40), voice2, scores2: v2.slice(0, 80), qa: parsed };
}

/** how flat and clean the key is: the share of the outer border that is near the key colour */
async function borderKey(img: Buffer, key: KeyName): Promise<number> {
  const [kr, kg, kb] = KEYS[key];
  const { data, info } = await sharp(img).removeAlpha().resize(256, 256, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  let n = 0;
  let g = 0;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      if (x > 6 && x < info.width - 7 && y > 6 && y < info.height - 7) continue;
      const i = (y * info.width + x) * 3;
      n++;
      if (Math.hypot(data[i] - kr, data[i + 1] - kg, data[i + 2] - kb) < 90) g++;
    }
  return g / n;
}

type Method = 'OLD' | 'M0' | 'M1a' | 'M1b' | 'M2a' | 'M2b' | 'M3';

/** the set's key colour (b2: green; b1: the form's own, chosen away from the food's colours) */
const keyOf = (s: TraitSet): KeyName => (s.kind === 'b1' ? ((b1Plans[s.id]?.key as KeyName) ?? 'blue') : 'green');
/** a lab cut on the set's key colour: the distance to the key → alpha (close enough to judge the figure) */
async function keyCut(img: Buffer, key: KeyName): Promise<Buffer | null> {
  const { data, info } = await sharp(img).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [kr, kg, kb] = KEYS[key];
  const out = Buffer.alloc(info.width * info.height * 4);
  let solid = 0;
  for (let i = 0, o = 0; i < data.length; i += 3, o += 4) {
    const d = Math.hypot(data[i] - kr, data[i + 1] - kg, data[i + 2] - kb);
    const a = Math.max(0, Math.min(255, ((d - 60) / 80) * 255));
    out[o] = data[i];
    out[o + 1] = data[i + 1];
    out[o + 2] = data[i + 2];
    out[o + 3] = a;
    if (a > 200) solid++;
  }
  const share = solid / (info.width * info.height);
  if (share < 0.04 || share > 0.85) return null;
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).resize(768, 768, { fit: 'inside' }).png().toBuffer();
}

const classicPrompt = (s: TraitSet) =>
  s.kind === 'b1'
    ? batiFormPromptV2(s.animal, b1Plans[s.id], KEY_WORDS[keyOf(s)], 'food', { egg: egg(s) })
    : bati2Prompt(s.animal, s.season, bati2Plans(s.season)[s.plan], GREEN);
const acPrompt = (s: TraitSet) =>
  s.kind === 'b1'
    ? batiFormPromptAc(s.animal, b1Plans[s.id], KEY_WORDS[keyOf(s)], 'food', { egg: egg(s) })
    : bati2PromptAc(s.animal, s.season, bati2Plans(s.season)[s.plan], GREEN);
const editPrompt = (s: TraitSet) => {
  const keep =
    'The reference picture is a painted companion creature: keep EXACTLY its painting style (painterly brush strokes, canvas texture, colour handling, rim light), its size and proportions, pose and framing.';
  const what =
    s.kind === 'b1'
      ? `Change the creature into one born from the food "${s.animal}": the food itself is its body (its colours, shapes and texture), ${b1Plans[s.id].en}; still a tiny cute round-ish chibi about 2 heads tall, a ${egg(s)} familiar.`
      : `Change the creature into a ${s.animal} (the animal named "${s.animal}"), born from a ${s.season} egg, clearly that animal at a glance, about 3 to 4 heads tall with big shiny eyes. This variation: ${bati2Plans(s.season)[s.plan].look}.`;
  return [keep, what, `One character only, no text. Background: completely flat ${KEY_WORDS[keyOf(s)]}, and that colour appears nowhere on the character.`].join(' ');
};
const restylePrompt = (s: TraitSet) =>
  `Repaint the creature of the FIRST reference picture exactly (same design, colours, accessories, pose and framing) in the painting style of the other reference pictures: painterly animated feature film look, thick visible brush strokes and canvas texture, a soft rim light, not flat anime cel shading, not 3D. Never copy scenery, buildings, people or other creatures from the style pictures. One character only, no text. Background: completely flat ${KEY_WORDS[keyOf(s)]}.`;

/**
 * LAB_MODE=classify: the voice question of round 2 (scores + the form's lean) asked again of the 32 audit pictures
 * already painted (design/style-ac/bati2-audit/<method>-aNN.png), three times each to see how steady it is → classify.json
 */
async function classify() {
  const llm = new RunwareGeminiProvider(KEY);
  const res = JSON.parse(await readFile(resolve(OUT, 'results.json'), 'utf8')) as {
    results: { set?: string; method?: string; plan?: string; season?: string; seed?: string; voice?: string; summary?: boolean }[];
  };
  const rows = await Promise.all(
    res.results
      .filter((r) => !r.summary && r.set)
      .map(async (r) => {
        const png = await readFile(resolve(OUT, `${r.method}-${r.set}.png`)).catch(() => readFile(resolve(OUT, `${r.method}-${r.set}.jpg`)));
        const tries = await Promise.all([0, 1, 2].map(() => llm.perceive({ mime: 'image/png', data: png }, BATI2_VOICE_LOOK_PROMPT_V2).catch((e) => `ERR ${String(e)}`)));
        const picks = tries.map((t) => bati2StyleOfScores(t, r.plan));
        const row = { set: r.set, seed: r.seed, season: r.season, plan: r.plan, round1: r.voice, round2: picks, answers: tries.map((t) => t.slice(0, 80)) };
        console.log(JSON.stringify(row));
        return row;
      }),
  );
  await writeFile(resolve(OUT, 'classify.json'), JSON.stringify({ spentUsd: spent, rows }, null, 2));
  console.log(`spent ≈ $${spent.toFixed(3)}`);
}

/**
 * LAB_MODE=lab2 (client 2026-12-11: {bati2} at ≤ ¥12 a birth): whole births (the four forms) of 10 animals, the seasons
 * taking turns, by four cheap methods that all start from the member's word read into an English species + features:
 *   N1  Seedream Flash + AC refs, the species locked in the prompt (bati2PromptAcLocked)
 *   N2  anchor: N1's first form, the other three Seedream edits of it (the same creature, new pose / vibe / motifs)
 *   N3  species base: one Sunburst base per species, painted once and kept (bati2BasePromptAc), the four forms Seedream
 *       edits of it (bati2EditPromptAc) + the AC style refs
 *   N4  the same base, the four forms FLUX.2 klein 9B edits
 * Each picture: the same checks as the lab plus "is it clearly a <species>?". → design/style-ac/bati2-lab2/
 */
const LAB2_ANIMALS: { animal: string; season: Bati2Season }[] = [
  { animal: 'ハムスター', season: 'winter' },
  { animal: 'ゴリラ', season: 'summer' },
  { animal: 'ドラゴン', season: 'winter' },
  { animal: 'ウーパールーパー', season: 'summer' },
  { animal: 'ゾウ', season: 'winter' },
  { animal: 'サメ', season: 'summer' },
  { animal: 'フクロウ', season: 'winter' },
  { animal: 'カブトムシ', season: 'summer' },
  { animal: 'タコ', season: 'winter' },
  { animal: 'ヘビ', season: 'summer' },
];
async function lab2() {
  await mkdir(OUT, { recursive: true });
  const llm = new RunwareGeminiProvider(KEY);
  const ac = await bati2AcStyle();
  const results: Record<string, unknown>[] = [];
  const save = () => writeFile(resolve(OUT, 'results.json'), JSON.stringify({ mode: 'lab2', spentUsd: spent, results }, null, 2));
  const isIt = async (png: Buffer, en: string) =>
    (await llm.perceive({ mime: 'image/png', data: png }, `Is the creature in this picture clearly a ${en} at a glance (not another animal)? Answer only "yes" or "no".`).catch(() => '')).trim().toLowerCase().startsWith('y');
  const species: Record<string, Bati2Species> = {};
  await Promise.all(
    LAB2_ANIMALS.map(async ({ animal }) => {
      const raw = await llm.chat({ system: BATI2_SPECIES_SYSTEM, history: [{ role: 'user', text: animal }], json: true, temperature: 0 });
      species[animal] = parseBati2Species(raw) ?? { en: animal, features: [] };
      console.log(`species ${animal}: ${JSON.stringify(species[animal])}`);
    }),
  );
  const bases: Record<string, GeneratedImage> = {};
  const anchors: Record<string, GeneratedImage> = {};
  const one = async (method: string, birth: string, animal: string, season: Bati2Season, formIx: number, run: () => Promise<{ img: GeneratedImage; usd: number; ms: number }>) => {
    const plan = bati2Plans(season)[formIx];
    const sp = species[animal];
    const id = `${birth}-${formIx + 1}`;
    const row: Record<string, unknown> = { kind: 'b2', method, set: id, birth, seed: animal, en: sp.en, season, plan: plan.id };
    try {
      const out = await run();
      await writeFile(resolve(OUT, `${method}-${id}.jpg`), out.img.data);
      const cut = await keyCut(out.img.data, 'green').catch(() => null);
      if (cut) await writeFile(resolve(OUT, `${method}-${id}.png`), cut);
      row.usd = out.usd;
      row.ms = out.ms;
      row.cutOk = !!cut;
      row.borderKey = await borderKey(out.img.data, 'green');
      const [c, ok] = await Promise.all([check(llm, cut ?? out.img.data, plan.id), isIt(cut ?? out.img.data, sp.en)]);
      Object.assign(row, c, { speciesOk: ok });
      if (method === 'N1' && formIx === 0) anchors[birth] = out.img;
    } catch (e) {
      row.error = String(e).slice(0, 300);
    }
    results.push(row);
    console.log(JSON.stringify(row));
  };
  const births = LAB2_ANIMALS.map((a, i) => ({ ...a, birth: `b${String(i + 1).padStart(2, '0')}` }));
  // the species bases (once per species — in the app, kept and shared by everyone who names that animal)
  await Promise.all(
    births.map(async ({ animal, birth }) => {
      const sp = species[animal];
      const row: Record<string, unknown> = { kind: 'base', method: 'BASE', set: birth, birth, seed: animal, en: sp.en };
      try {
        const out = await paint(SUNBURST, bati2BasePromptAc(sp, GREEN), ac);
        bases[birth] = out.img;
        await writeFile(resolve(OUT, `BASE-${birth}.jpg`), out.img.data);
        const cut = await keyCut(out.img.data, 'green').catch(() => null);
        if (cut) await writeFile(resolve(OUT, `BASE-${birth}.png`), cut);
        Object.assign(row, { usd: out.usd, ms: out.ms, cutOk: !!cut, speciesOk: await isIt(cut ?? out.img.data, sp.en) });
      } catch (e) {
        row.error = String(e).slice(0, 300);
      }
      results.push(row);
      console.log(JSON.stringify(row));
    }),
  );
  await save();
  for (const method of ['N1', 'N2', 'N3', 'N4']) {
    const t0 = Date.now();
    const before = spent;
    await Promise.all(
      births.flatMap(({ animal, season, birth }) =>
        [0, 1, 2, 3].map(async (f) => {
          const plan = bati2Plans(season)[f];
          const sp = species[animal];
          if (method === 'N1') return one(method, birth, animal, season, f, () => paint(SEEDREAM, bati2PromptAcLocked(animal, season, plan, GREEN, sp), ac));
          if (method === 'N2') {
            if (f === 0) return; // the anchor is N1's first form
            if (!anchors[birth]) return;
            return one(method, birth, animal, season, f, () => paint(SEEDREAM, bati2EditPromptAc(animal, season, plan, GREEN, sp), [anchors[birth], ...ac.slice(0, 2)]));
          }
          if (!bases[birth]) return;
          if (method === 'N3') return one(method, birth, animal, season, f, () => paint(SEEDREAM, bati2EditPromptAc(animal, season, plan, GREEN, sp), [bases[birth], ...ac.slice(0, 2)]));
          return one(method, birth, animal, season, f, () => paint(KLEIN9, bati2EditPromptAc(animal, season, plan, GREEN, sp), [bases[birth], ac[2]]));
        }),
      ),
    );
    results.push({ method, summary: true, wallMs: Date.now() - t0, usd: spent - before });
    await save();
  }
  console.log(`spent ≈ $${spent.toFixed(3)}`);
}

/**
 * client 2026-12-11 ({bati2} N3 approved): the ~30 popular animals' bases painted ahead (BATI2_SPECIES_PRESETS), the
 * production prompt (bati2BasePromptAc) on Sunburst with the AC refs, BASES_N candidates each (BASES_ONLY: a comma list
 * of preset files, for redos; BASES_TAG: the candidates' suffix). → design/style-ac/bati2-bases/cand/<file>-<tag><n>.jpg
 * (+ .png cut, results-<tag>.json with the checks)
 */
async function bases() {
  const out = resolve(ROOT, 'design/style-ac/bati2-bases/cand');
  await mkdir(out, { recursive: true });
  const llm = new RunwareGeminiProvider(KEY);
  const ac = await bati2AcStyle();
  const only = (process.env.BASES_ONLY ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const n = Math.max(1, Math.min(3, Number(process.env.BASES_N ?? 2) || 2));
  const tag = (process.env.BASES_TAG ?? 'a').replace(/[^a-z0-9]/gi, '').slice(0, 4) || 'a';
  const presets = BATI2_SPECIES_PRESETS.filter((p) => !only.length || only.includes(p.file));
  const results: Record<string, unknown>[] = [];
  const isIt = async (png: Buffer, en: string) =>
    (await llm.perceive({ mime: 'image/png', data: png }, `Is the creature in this picture clearly a ${en} at a glance (not another animal)? Answer only "yes" or "no".`).catch(() => '')).trim().toLowerCase().startsWith('y');
  const queue = presets.flatMap((p) => Array.from({ length: n }, (_, k) => ({ p, k })));
  const work = async () => {
    for (let j = queue.shift(); j; j = queue.shift()) {
      const { p, k } = j;
      const id = `${p.file}-${tag}${k + 1}`;
      const row: Record<string, unknown> = { id, file: p.file, en: p.en };
      try {
        const o = await paint(SUNBURST, bati2BasePromptAc(p, GREEN), ac);
        await writeFile(resolve(out, `${id}.jpg`), o.img.data);
        const cut = await keyCut(o.img.data, 'green').catch(() => null);
        if (cut) await writeFile(resolve(out, `${id}.png`), cut);
        const qa = await llm.perceive({ mime: 'image/png', data: cut ?? o.img.data }, QA_PROMPT).catch((e) => `ERR ${String(e)}`);
        Object.assign(row, { usd: o.usd, ms: o.ms, cutOk: !!cut, borderKey: await borderKey(o.img.data, 'green'), speciesOk: await isIt(cut ?? o.img.data, p.en), qa });
      } catch (e) {
        row.error = String(e).slice(0, 300);
      }
      results.push(row);
      console.log(JSON.stringify(row));
      await writeFile(resolve(out, `results-${tag}.json`), JSON.stringify({ spentUsd: spent, results }, null, 2));
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
  console.log(`spent ≈ $${spent.toFixed(3)}`);
}

/**
 * the chosen bases checked in a whole birth: BIRTHS = "file:season,…" — the four forms as the app makes them (N3:
 * bati2EditPromptAc on Seedream, the base 768 px JPEG first + two AC refs) from apps/api/assets/bati2-bases/<file>.jpg.
 * → design/style-ac/bati2-bases/births/
 */
async function births() {
  const out = resolve(ROOT, 'design/style-ac/bati2-bases/births');
  await mkdir(out, { recursive: true });
  const ac = await bati2AcStyle();
  const list = (process.env.BIRTHS || 'cat:summer,penguin:winter,fox:winter').split(',').map((x) => x.trim().split(':') as [string, Bati2Season]);
  const results: Record<string, unknown>[] = [];
  await Promise.all(
    list.flatMap(([file, season]) => {
      const p = BATI2_SPECIES_PRESETS.find((x) => x.file === file)!;
      return [0, 1, 2, 3].map(async (f) => {
        const plan = bati2Plans(season)[f];
        const id = `${file}-${season}-${f + 1}`;
        const row: Record<string, unknown> = { id, file, season, plan: plan.id };
        try {
          const base = { data: await readFile(resolve(__dirname, `../assets/bati2-bases/${file}.jpg`)), mime: 'image/jpeg' };
          const o = await paint(SEEDREAM, bati2EditPromptAc(p.words[0], season, plan, GREEN, p), [base, ...ac.slice(0, 2)]);
          await writeFile(resolve(out, `${id}.jpg`), o.img.data);
          const cut = await keyCut(o.img.data, 'green').catch(() => null);
          if (cut) await writeFile(resolve(out, `${id}.png`), cut);
          Object.assign(row, { usd: o.usd, ms: o.ms, cutOk: !!cut, borderKey: await borderKey(o.img.data, 'green') });
        } catch (e) {
          row.error = String(e).slice(0, 300);
        }
        results.push(row);
        console.log(JSON.stringify(row));
      });
    }),
  );
  await writeFile(resolve(out, 'results.json'), JSON.stringify({ spentUsd: spent, results }, null, 2));
  console.log(`spent ≈ $${spent.toFixed(3)}`);
}

async function main() {
  if (!KEY) throw new Error('RUNWARE_API_KEY is needed');
  if (process.env.LAB_MODE === 'classify') return classify();
  if (process.env.LAB_MODE === 'lab2') return lab2();
  if (process.env.LAB_MODE === 'bases') return bases();
  if (process.env.LAB_MODE === 'births') return births();
  await mkdir(OUT, { recursive: true });
  const llm = new RunwareGeminiProvider(KEY);
  const ac = await bati2AcStyle();
  const sets = MODE === 'audit' ? AUDIT_SETS : [...LAB_SETS, ...B1_SETS];
  // the first {bati}'s forms decided the app's way (preset / the language model / the hash), one form per set
  for (const s of sets.filter((x) => x.kind === 'b1')) {
    const { forms, by } = await decideBatiFormsV2(llm, s.animal, 'food', `lab-${s.id}`);
    b1Plans[s.id] = forms[s.plan % forms.length];
    console.log(`b1 ${s.id} ${s.animal}: ${by} ${JSON.stringify(b1Plans[s.id])}`);
  }
  const methods: Method[] = MODE === 'audit' ? [(process.env.AUDIT_METHOD as Method) || 'M0'] : ['OLD', 'M0', 'M1a', 'M1b', 'M2a', 'M2b', 'M3'];
  const results: Record<string, unknown>[] = [];
  const m0: Record<string, GeneratedImage> = {};
  for (const method of methods) {
    const t0 = Date.now();
    const before = spent;
    await Promise.all(
      sets.map(async (s) => {
        const row: Record<string, unknown> = {
          kind: s.kind ?? 'b2',
          method,
          set: s.id,
          seed: s.animal,
          season: s.season,
          plan: s.kind === 'b1' ? b1Plans[s.id]?.name : bati2Plans(s.season)[s.plan].id,
          key: keyOf(s),
        };
        try {
          let out: { img: GeneratedImage; usd: number; ms: number };
          if (method === 'OLD') out = await paint(SEEDREAM, classicPrompt(s), s.kind === 'b1' ? [] : [await bati2Style(s.season)]);
          else if (method === 'M0') out = await paint(SUNBURST, acPrompt(s), ac);
          else if (method === 'M1a') out = await paint(SEEDREAM, acPrompt(s), ac);
          else if (method === 'M1b') out = await paint(KLEIN9, acPrompt(s), ac);
          else if (method === 'M2a' || method === 'M2b') {
            // the base: the M0 creature of the next set of the same kind and season (the "made once" library)
            const same = sets.filter((x) => (x.kind ?? 'b2') === (s.kind ?? 'b2') && x.season === s.season);
            const b = same[(same.indexOf(s) + 1) % same.length];
            if (!m0[b.id]) throw new Error('no M0 base');
            row.base = b.id;
            out = await paint(method === 'M2a' ? SEEDREAM : KLEIN9, editPrompt(s), [m0[b.id]]);
          } else {
            const draft = await paint(KLEIN4, classicPrompt(s), []);
            await writeFile(resolve(OUT, `${method}-${s.id}-draft.jpg`), draft.img.data);
            const fin = await paint(SEEDREAM, restylePrompt(s), [draft.img, ...ac.slice(0, 2)]);
            out = { img: fin.img, usd: draft.usd + fin.usd, ms: draft.ms + fin.ms };
          }
          if (method === 'M0') m0[s.id] = out.img;
          await writeFile(resolve(OUT, `${method}-${s.id}.jpg`), out.img.data);
          const cut = await keyCut(out.img.data, keyOf(s)).catch(() => null);
          if (cut) await writeFile(resolve(OUT, `${method}-${s.id}.png`), cut);
          row.usd = out.usd;
          row.ms = out.ms;
          row.cutOk = !!cut;
          row.borderKey = await borderKey(out.img.data, keyOf(s));
          const c: Record<string, unknown> = await check(llm, cut ?? out.img.data, s.kind === 'b1' ? undefined : bati2Plans(s.season)[s.plan].id);
          if (s.kind === 'b1') c.voice = null;
          Object.assign(row, c);
        } catch (e) {
          row.error = String(e).slice(0, 300);
        }
        results.push(row);
        console.log(JSON.stringify(row));
      }),
    );
    results.push({ method, summary: true, wallMs: Date.now() - t0, usd: spent - before });
    await writeFile(resolve(OUT, 'results.json'), JSON.stringify({ mode: MODE, spentUsd: spent, b1Plans, results }, null, 2));
  }
  console.log(`spent ≈ $${spent.toFixed(3)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
