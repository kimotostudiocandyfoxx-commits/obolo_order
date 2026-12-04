/**
 * Client 2026-12-04, second round of the MV poses lab: the cheap model only (shared MV_POSE_MODEL, FLUX.2 klein 4B at
 * MV_POSE_SIZE), with the prompt's new rules (no white outline, the outfit exactly as in the look, a standing cheer).
 * Two variants: A = mvPosePrompt as the app sends it; B = the same words with the outfit and edge rules moved to the
 * front (klein weighs the start of a prompt more). From the same two sample looks as round 1 (looks the app made from
 * test photos; never a member's photo). Each look's sheet: round 1's klein row (art/lab/mv-poses-cheap), then A, then B.
 * Writes to art/lab/mv-poses-cheap2/.
 *   RUNWARE_API_KEY=… npx tsx apps/api/scripts/mv-poses-lab2.ts
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createPictureProvider, mvPosePrompt, type GeneratedImage } from '@obolo/ai';
import { MV_POSE_MODEL, MV_POSE_SIZE, MV_POSES, type MvPose } from '@obolo/shared';
import sharp from 'sharp';
import { greenKeyCut } from '../src/look/mv-poses';

const ROOT = resolve(__dirname, '../../..');
const OUT = resolve(ROOT, 'art/lab/mv-poses-cheap2');
const PREV = resolve(ROOT, 'art/lab/mv-poses-cheap');
const LOOKS = [
  { id: 'A-fox', ref: 'art/review/saturn/gen-tests/look-photo1-1.jpg' },
  { id: 'B-rabbit', ref: 'art/review/saturn/gen-tests/look-photo2-1.jpg' },
];
const CELL: [number, number] = [216, 384];

/** B: the outfit and edge rules first */
function frontLoaded(pose: MvPose): string {
  const p = mvPosePrompt(pose);
  // a rule runs to the next rule (the rules are joined with a space; each starts with its capitalised name)
  const pick = (start: string) => {
    const i = p.indexOf(start);
    if (i < 0) return '';
    const next = ['CAMERA:', 'FRAMING RULE', 'BARE HANDS', 'EDGE RULE', 'OUTFIT RULE', 'Pose:'].map((k) => p.indexOf(k, i + start.length)).filter((k) => k > 0);
    return p.slice(i, next.length ? Math.min(...next) : p.length).trim();
  };
  const outfit = pick('OUTFIT RULE');
  const edge = pick('EDGE RULE');
  return [outfit, edge, p.replace(outfit, '').replace(edge, '')].join(' ').replace(/\s+/g, ' ').trim();
}
const VARIANTS = [
  { id: 'A', prompt: mvPosePrompt },
  { id: 'B', prompt: frontLoaded },
];

const picture = async (path: string): Promise<GeneratedImage> => {
  const data = await readFile(resolve(ROOT, path));
  return { data, mime: data[0] === 0x89 ? 'image/png' : 'image/jpeg' };
};

const onGrey = async (png: Buffer) =>
  sharp({ create: { width: CELL[0], height: CELL[1], channels: 4, background: '#3a3a40' } })
    .composite([{ input: await sharp(png).resize(CELL[0], CELL[1], { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer() }])
    .png()
    .toBuffer();
const tagged = async (cell: Buffer, text: string, colour = '#a00') =>
  sharp(cell)
    .composite([{ input: Buffer.from(`<svg width="${CELL[0]}" height="30"><rect width="100%" height="100%" fill="${colour}"/><text x="8" y="21" font-size="16" fill="#fff">${text}</text></svg>`), top: 0, left: 0 }])
    .png()
    .toBuffer();

async function main() {
  const key = process.env.RUNWARE_API_KEY;
  if (!key) throw new Error('RUNWARE_API_KEY is needed');
  await mkdir(OUT, { recursive: true });
  const style = await picture('apps/api/assets/mv-pose-style.jpg');
  const painter = createPictureProvider(MV_POSE_MODEL, { runwareKey: key }, MV_POSE_SIZE);
  const log: Record<string, unknown>[] = [];
  for (const v of VARIANTS) await writeFile(resolve(OUT, `prompt-${v.id}-cheer.txt`), v.prompt('cheer') + '\n');
  for (const look of LOOKS) {
    const src = await picture(look.ref);
    const rows: Buffer[][] = [];
    // round 1's klein row
    const prev: Buffer[] = [];
    for (const pose of MV_POSES as readonly MvPose[]) {
      const f = resolve(PREV, `${look.id}-new-klein-4b-${pose}-cut.png`);
      prev.push(existsSync(f) ? await onGrey(await readFile(f)) : await tagged(await sharp({ create: { width: CELL[0], height: CELL[1], channels: 4, background: '#600' } }).png().toBuffer(), 'missing'));
    }
    rows.push(prev);
    for (const v of VARIANTS) {
      const row: Buffer[] = [];
      for (const pose of MV_POSES as readonly MvPose[]) {
        const name = `${look.id}-${v.id}-${pose}`;
        const t0 = Date.now();
        let cell: Buffer;
        try {
          const img = await painter.generate(v.prompt(pose), 0, [src, style]);
          await writeFile(resolve(OUT, `${name}.jpg`), img.data);
          const cut = await greenKeyCut(img.data);
          if (cut) await writeFile(resolve(OUT, `${name}-cut.png`), cut.png);
          cell = await onGrey(cut ? cut.png : img.data);
          if (!cut) cell = await tagged(cell, 'cut failed');
          log.push({ look: look.id, variant: v.id, pose, cut: !!cut, seconds: (Date.now() - t0) / 1000 });
          console.log(`${name}: cut ${cut ? 'ok' : 'FAILED'} ${(Date.now() - t0) / 1000}s`);
        } catch (e) {
          console.log(`${name}: failed ${String(e)}`);
          log.push({ look: look.id, variant: v.id, pose, error: String(e) });
          cell = await tagged(await sharp({ create: { width: CELL[0], height: CELL[1], channels: 4, background: '#600' } }).png().toBuffer(), 'error');
        }
        row.push(cell);
      }
      rows.push(row);
    }
    const gap = 8;
    const left = CELL[0] + gap;
    const w = left + MV_POSES.length * (CELL[0] + gap);
    const h = rows.length * (CELL[1] + gap) + 40;
    const parts: { input: Buffer; top: number; left: number }[] = [{ input: await sharp(src.data).resize(CELL[0], CELL[1], { fit: 'contain', background: '#111' }).png().toBuffer(), top: 40, left: 0 }];
    rows.forEach((row, r) => row.forEach((c, i) => parts.push({ input: c, top: 40 + r * (CELL[1] + gap), left: left + i * (CELL[0] + gap) })));
    parts.push({ input: Buffer.from(`<svg width="${w}" height="36"><text x="8" y="26" font-size="22" fill="#fff">${look.id} — rows: round 1 klein / new prompt A / new prompt B (rules first)</text></svg>`), top: 0, left: 0 });
    await sharp({ create: { width: w, height: h, channels: 4, background: '#111' } })
      .composite(parts)
      .png()
      .toFile(resolve(OUT, `sheet-${look.id}.png`));
  }
  await writeFile(resolve(OUT, 'log.json'), JSON.stringify(log, null, 1) + '\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
