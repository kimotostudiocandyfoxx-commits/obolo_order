/**
 * Client 2026-12-04: the Saturn MV's seven pose pictures painted the way the app paints them (MvPosesService: the look
 * first, the style example last, mvPosePrompt, then the green-key cut-out) on the new cheap model (shared MV_POSE_MODEL,
 * FLUX.2 klein 4B at MV_POSE_SIZE) and, for comparison, on the model of before (Seedream 5.0 Flash at 1080×1920) — from
 * sample looks already in the repository (looks the app made from test photos; never a member's photo). Writes each
 * painting, its cut-out, a contact sheet per look (old row above, new row below, the cut-outs on a dark grey) and
 * costs.json to art/lab/mv-poses-cheap/.
 *   RUNWARE_API_KEY=… npx tsx apps/api/scripts/mv-poses-lab.ts
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createPictureProvider, mvPosePrompt, type GeneratedImage } from '@obolo/ai';
import { MV_POSE_MODEL, MV_POSE_SIZE, MV_POSES, type MvPose } from '@obolo/shared';
import sharp from 'sharp';
import { greenKeyCut } from '../src/look/mv-poses';

const ROOT = resolve(__dirname, '../../..');
const OUT = resolve(ROOT, 'art/lab/mv-poses-cheap');
const LOOKS = [
  { id: 'A-fox', ref: 'art/review/saturn/gen-tests/look-photo1-1.jpg' },
  { id: 'B-rabbit', ref: 'art/review/saturn/gen-tests/look-photo2-1.jpg' },
];
const MODELS = [
  { id: 'old-seedream-flash', model: 'bytedance:seedream@5.0-flash', size: [1080, 1920] as const },
  { id: 'new-klein-4b', model: MV_POSE_MODEL, size: MV_POSE_SIZE },
];
const CELL: [number, number] = [216, 384];

const picture = async (path: string): Promise<GeneratedImage> => {
  const data = await readFile(resolve(ROOT, path));
  return { data, mime: data[0] === 0x89 ? 'image/png' : 'image/jpeg' };
};

async function main() {
  const key = process.env.RUNWARE_API_KEY;
  if (!key) throw new Error('RUNWARE_API_KEY is needed');
  await mkdir(OUT, { recursive: true });
  const style = await picture('apps/api/assets/mv-pose-style.jpg');
  const costs: Record<string, unknown>[] = [];
  for (const look of LOOKS) {
    const src = await picture(look.ref);
    const rows: Buffer[][] = [];
    for (const m of MODELS) {
      const painter = createPictureProvider(m.model, { runwareKey: key }, m.size);
      const row: Buffer[] = [];
      for (const pose of MV_POSES as readonly MvPose[]) {
        const name = `${look.id}-${m.id}-${pose}`;
        const t0 = Date.now();
        let cell: Buffer;
        try {
          const img = await painter.generate(mvPosePrompt(pose), 0, [src, style]);
          await writeFile(resolve(OUT, `${name}.jpg`), img.data);
          const cut = await greenKeyCut(img.data);
          if (cut) await writeFile(resolve(OUT, `${name}-cut.png`), cut.png);
          const meta = await sharp(img.data).metadata();
          costs.push({ look: look.id, model: m.model, pose, width: meta.width, height: meta.height, cut: !!cut, seconds: (Date.now() - t0) / 1000 });
          cell = await sharp({ create: { width: CELL[0], height: CELL[1], channels: 4, background: '#3a3a40' } })
            .composite([{ input: await sharp(cut ? cut.png : img.data).resize(CELL[0], CELL[1], { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer() }])
            .png()
            .toBuffer();
          if (!cut) cell = await sharp(cell).composite([{ input: Buffer.from(`<svg width="${CELL[0]}" height="30"><rect width="100%" height="100%" fill="#a00"/><text x="8" y="21" font-size="16" fill="#fff">cut failed</text></svg>`), top: 0, left: 0 }]).png().toBuffer();
          console.log(`${name}: ${meta.width}×${meta.height} cut ${cut ? 'ok' : 'FAILED'} ${(Date.now() - t0) / 1000}s`);
        } catch (e) {
          console.log(`${name}: failed ${String(e)}`);
          costs.push({ look: look.id, model: m.model, pose, error: String(e) });
          cell = await sharp({ create: { width: CELL[0], height: CELL[1], channels: 4, background: '#600' } }).png().toBuffer();
        }
        row.push(cell);
      }
      rows.push(row);
    }
    // the sheet: the look on the left, the old model's seven above, the new model's seven below
    const gap = 8;
    const left = CELL[0] + gap;
    const w = left + MV_POSES.length * (CELL[0] + gap);
    const h = rows.length * (CELL[1] + gap) + 40;
    const parts: { input: Buffer; top: number; left: number }[] = [{ input: await sharp(src.data).resize(CELL[0], CELL[1], { fit: 'contain', background: '#111' }).png().toBuffer(), top: 40, left: 0 }];
    rows.forEach((row, r) => row.forEach((c, i) => parts.push({ input: c, top: 40 + r * (CELL[1] + gap), left: left + i * (CELL[0] + gap) })));
    parts.push({ input: Buffer.from(`<svg width="${w}" height="36"><text x="8" y="26" font-size="22" fill="#fff">${look.id} — above: Seedream 5.0 Flash (before) / below: FLUX.2 klein 4B ${MV_POSE_SIZE.join('×')} (new)</text></svg>`), top: 0, left: 0 });
    await sharp({ create: { width: w, height: h, channels: 4, background: '#111' } })
      .composite(parts)
      .png()
      .toFile(resolve(OUT, `sheet-${look.id}.png`));
  }
  await writeFile(resolve(OUT, 'costs.json'), JSON.stringify(costs, null, 1) + '\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
