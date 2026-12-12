/**
 * Client 2026-12-12 (AC art, step 3): the production AC persona pipeline on the 8 SYNTHETIC test people
 * (design/style-ac/personas/people, never a member's photo), end to end with the app's own code:
 *  1. the look gacha's AC look (AcPersonaService.gachaPaint's prompt: the photo + the two style frames, the type's outfit,
 *     on the gacha's key colour) — person i gets test type i;
 *  2. cut (the app's cut-out model) → acStandOfCut (the clean-cut check, trim, the palm: vision point / silhouette) = the
 *     standing persona, as AcPersonaService.make takes an AC gacha pick;
 *  3. the flying pose (paintAcPersonaPose, the standing persona as identity + outfit reference).
 * Writes design/style-ac/acpersona-lab/<person>-{stand,fly}.webp + .palm.json and report.json (cost per pose, time,
 * palm method). The palm is then checked against MediaPipe (design/style-ac/palm/tools/palm.py) by the workflow.
 * Run: RUNWARE_API_KEY=… npx tsx scripts/ac-persona-lab.ts   (.github/workflows/ac-persona-lab.yml)
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { acPersonaPrompt, createBackgroundRemover, createPictureProvider, RunwareGeminiProvider, setCostSink, type GeneratedImage } from '@obolo/ai';
import { AC_PERSONA_MODEL, AC_PERSONA_SIZE, acPersonaTypesOf } from '@obolo/shared';
import sharp from 'sharp';
import { acStandOfCut, acStyleRefs, paintAcPersonaPose } from '../src/look/ac-persona';
import { keyBackground } from '../src/media/keying';

const KEY = process.env.RUNWARE_API_KEY;
if (!KEY) throw new Error('RUNWARE_API_KEY');
const ROOT = resolve(__dirname, '../../..');
const PEOPLE = resolve(ROOT, 'design/style-ac/personas/people');
const OUT = resolve(ROOT, 'design/style-ac/acpersona-lab');
const ONLY = (process.env.LAB_ONLY ?? '').split(',').filter(Boolean);
const PEOPLE_FILES = ['p1-teen-girl', 'p2-teen-boy', 'p3-woman-20s', 'p4-man-20s', 'p5-woman-40s', 'p6-man-50s', 'p7-woman-70s', 'p8-nb-20s'];

let spent = 0;
setCostSink((e) => {
  spent += e.usd ?? 0;
});

async function main() {
  await mkdir(OUT, { recursive: true });
  const painter = createPictureProvider(AC_PERSONA_MODEL, { runwareKey: KEY }, AC_PERSONA_SIZE);
  const cutter = createBackgroundRemover('runware:109@1', { runwareKey: KEY })!;
  const llm = new RunwareGeminiProvider(KEY!);
  const perceive = (i: { mime: string; data: Buffer }, q: string) => llm.perceive!(i, q);
  const types = acPersonaTypesOf('test');
  const report: Record<string, unknown>[] = [];
  await Promise.all(
    PEOPLE_FILES.map(async (p, i) => {
      if (ONLY.length && !ONLY.includes(p)) return;
      const type = types[i % types.length];
      const photo: GeneratedImage = { data: await readFile(resolve(PEOPLE, `${p}.jpg`)), mime: 'image/jpeg' };
      const row: Record<string, unknown> = { person: p, type: type.id };
      try {
        // 1–2: the gacha's look → the standing persona (one more try when the check fails, as the gacha does)
        let stand: Awaited<ReturnType<typeof acStandOfCut>> | null = null;
        for (let k = 0; k < 2 && (!stand || 'failed' in stand); k++) {
          const before = spent;
          const t0 = Date.now();
          const key = type.colour === 'green' ? 'magenta' : 'green';
          const img = await painter.generate(acPersonaPrompt(type.outfit, 'stand', { background: keyBackground(key) }), i + k * 10, [photo, ...acStyleRefs()]);
          await writeFile(resolve(OUT, `${p}-stand-raw${k ? k : ''}.jpg`), await sharp(img.data).jpeg({ quality: 80 }).toBuffer());
          const cut = await cutter.remove(img);
          stand = await acStandOfCut(cut.data, perceive);
          row[`stand${k ? k : ''}`] = { usd: +(spent - before).toFixed(4), ms: Date.now() - t0, ...('failed' in stand ? { failed: stand.failed } : { palm: stand.palm, method: stand.method, aspect: stand.aspect }) };
        }
        if (!stand || 'failed' in stand) return;
        await writeFile(resolve(OUT, `${p}-stand.webp`), stand.webp);
        await writeFile(resolve(OUT, `${p}-stand.palm.json`), JSON.stringify({ palm: stand.palm, method: stand.method }));
        // 3: the flying pose
        const standing: GeneratedImage = { data: await sharp(stand.webp).png().toBuffer(), mime: 'image/png' };
        for (let k = 0; k < 2; k++) {
          const before = spent;
          const t0 = Date.now();
          const fly = await paintAcPersonaPose({ painter, cutter, look: standing, standing, type: type.id, pose: 'fly', variant: i + k * 10, perceive });
          row[`fly${k ? k : ''}`] = { usd: +(spent - before).toFixed(4), ms: Date.now() - t0, ...('failed' in fly ? { failed: fly.failed } : { palm: fly.palm, method: fly.method, aspect: fly.aspect }) };
          if ('failed' in fly) continue;
          await writeFile(resolve(OUT, `${p}-fly.webp`), fly.webp);
          await writeFile(resolve(OUT, `${p}-fly.palm.json`), JSON.stringify({ palm: fly.palm, method: fly.method }));
          break;
        }
      } catch (e) {
        row.error = String(e).slice(0, 300);
      } finally {
        report.push(row);
        console.log(JSON.stringify(row));
      }
    }),
  );
  report.sort((a, b) => String(a.person).localeCompare(String(b.person)));
  await writeFile(resolve(OUT, 'report.json'), JSON.stringify({ model: AC_PERSONA_MODEL, size: AC_PERSONA_SIZE, usd: +spent.toFixed(4), people: report }, null, 1));
  console.log(`spent ${spent.toFixed(3)} USD`);
}

void main();
