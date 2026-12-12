import type { BackgroundRemover, GeneratedImage, ImageProvider } from '@obolo/ai';
import { acPersonaPrompt } from '@obolo/ai';
import { AC_PERSONA_STORED_MAX, acPalmOf, acPersonaType, type AcPersonaTypeId } from '@obolo/shared';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

/**
 * Client 2026-12-12 (AC art, step 3): one AC persona pose — painted (acPersonaPrompt: the look + the ad film's
 * people-free style frames), cut out, checked (a clean cut of one standing figure), trimmed, the palm found, kept as WebP.
 * Pure of the database so the lab (scripts/ac-persona-lab.ts) runs exactly this.
 */

let style: GeneratedImage[] | null = null;
/** the two people-free location frames the ad film approved (design/style-ac/levelup/ref) */
export function acStyleRefs(): GeneratedImage[] {
  if (!style) {
    const dir = join(__dirname, '..', '..', 'assets');
    style = ['ac-style-loc-city.jpg', 'ac-style-loc-classroom.jpg'].map((f) => ({ data: readFileSync(join(dir, f)), mime: 'image/jpeg' }));
  }
  return style;
}

/**
 * A clean cut of one figure: the solid part 5〜60% of the picture, almost nothing touching the left / right / top edges
 * (a cut that kept the grey or a figure cut off by the frame fails); then trimmed and brought to at most
 * AC_PERSONA_STORED_MAX on its longest side. Also cleans the hidden colour under fully transparent pixels (WebKit shows a
 * veil from it under some filters — the home objects' lesson, 2026-12-12).
 */
export async function acCutStored(png: Buffer): Promise<{ png: Buffer; w: number; h: number } | null> {
  const { data, info } = await sharp(png).ensureAlpha().resize(128, 192, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  let solid = 0;
  let edge = 0;
  let edgeSolid = 0;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      const a = data[(y * info.width + x) * 4 + 3] > 128;
      if (a) solid++;
      if (x < 3 || y < 3 || x >= info.width - 3) {
        edge++;
        if (a) edgeSolid++;
      }
    }
  const share = solid / (info.width * info.height);
  if (edgeSolid / edge > 0.03 || share < 0.05 || share > 0.6) return null;
  const trimmed = await sharp(png).ensureAlpha().trim({ threshold: 10 }).toBuffer();
  const sized = await sharp(trimmed).resize(AC_PERSONA_STORED_MAX, AC_PERSONA_STORED_MAX, { fit: 'inside', withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = sized.data;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 12) px[i] = px[i + 1] = px[i + 2] = px[i + 3] = 0;
  const out = await sharp(px, { raw: { width: sized.info.width, height: sized.info.height, channels: 4 } }).png().toBuffer();
  return { png: out, w: sized.info.width, h: sized.info.height };
}

/** the cheap vision model's palm: where the centre of the open, upturned, empty palm is (0〜1000 of the picture) */
export const AC_PALM_PROMPT =
  'This picture is one cut-out character on a grey background. One of their hands is held out with the OPEN PALM FACING UP, empty, like presenting something. Find the centre of that upturned palm. Answer ONLY with JSON: {"found": true, "x": <0-1000 from the left>, "y": <0-1000 from the top>} — or {"found": false} if there is no open upturned palm, or if that hand is holding something.';

export function parsePalm(answer: string): { found: boolean; x?: number; y?: number } | null {
  const m = answer.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as { found?: boolean; x?: number; y?: number };
    if (j.found === false) return { found: false };
    if (typeof j.x === 'number' && typeof j.y === 'number' && j.x >= 0 && j.x <= 1000 && j.y >= 0 && j.y <= 1000) return { found: true, x: j.x / 1000, y: j.y / 1000 };
    return null;
  } catch {
    return null;
  }
}

export type Perceive = (input: { mime: string; data: Buffer }, prompt: string) => Promise<string>;

/**
 * The palm point of a stored cut-out: the vision model's answer when it lands on (or right by) the figure on the
 * picture's right half; else the silhouette rule (acPalmOf). `found: false` from the model = no empty upturned palm
 * (a failed check). The item floats a hand's size above the palm.
 */
export async function acPalmFind(cut: { png: Buffer; w: number; h: number }, flying: boolean, perceive?: Perceive): Promise<{ palm: [number, number]; method: 'vision' | 'silhouette' } | { failed: true } | null> {
  const alpha = await sharp(cut.png).ensureAlpha().extractChannel(3).raw().toBuffer();
  const sil = acPalmOf(alpha, cut.w, cut.h, flying);
  const hand = 0.075 * cut.w;
  if (perceive) {
    try {
      const jpg = await sharp(cut.png).flatten({ background: { r: 200, g: 200, b: 200 } }).resize(512, 512, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
      const p = parsePalm(await withTimeout(perceive({ mime: 'image/jpeg', data: jpg }, AC_PALM_PROMPT), 15000));
      if (p && !p.found) return { failed: true };
      if (p?.found && p.x! > 0.4) {
        const px = p.x! * cut.w;
        const py = p.y! * cut.h;
        // on the figure (or within a hand of it)
        const r = Math.round(hand);
        let near = false;
        for (let y = Math.max(0, Math.round(py) - r); y <= Math.min(cut.h - 1, Math.round(py) + r) && !near; y += 2)
          for (let x = Math.max(0, Math.round(px) - r); x <= Math.min(cut.w - 1, Math.round(px) + r); x += 2)
            if (alpha[y * cut.w + x] > 128) {
              near = true;
              break;
            }
        if (near) return { palm: [p.x!, Math.max(0, p.y! - (1.1 * hand) / cut.h)], method: 'vision' };
      }
    } catch {
      // the model away or slow: the silhouette
    }
  }
  return sil ? { palm: [sil.x, sil.y], method: 'silhouette' } : null;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: NodeJS.Timeout | undefined;
  return Promise.race([p, new Promise<never>((_, no) => (t = setTimeout(() => no(new Error('timeout')), ms)))]).finally(() => clearTimeout(t));
}

/** the type's outfit words (a type that left the table: a plain heroic outfit in the member's own colours) */
export const acOutfitOf = (type: AcPersonaTypeId): string => acPersonaType(type)?.outfit ?? 'a simple heroic adventurer outfit in their own colours';

/** an already cut look used as the standing persona as it is (the AC gacha's pick): checked, trimmed, the palm found */
export async function acStandOfCut(png: Buffer, perceive?: Perceive): Promise<{ webp: Buffer; aspect: number; palm: [number, number]; method: string } | { failed: string }> {
  const kept = await acCutStored(png);
  if (!kept) return { failed: 'not a clean cut of one figure' };
  const palm = await acPalmFind(kept, false, perceive);
  if (!palm) return { failed: 'no palm found' };
  if ('failed' in palm) return { failed: 'the vision check saw no empty upturned palm' };
  const webp = await sharp(kept.png).webp({ quality: 85, alphaQuality: 90 }).toBuffer();
  return { webp, aspect: Math.round((kept.w / kept.h) * 10000) / 10000, palm: palm.palm, method: palm.method };
}

/**
 * One pose, start to end: painted (the look first, the style frames, the standing persona for the flying pose), cut,
 * checked, the palm found. null: a check failed (worth another try); throws on a provider error.
 */
export async function paintAcPersonaPose(o: {
  painter: ImageProvider;
  cutter: BackgroundRemover;
  look: GeneratedImage;
  type: AcPersonaTypeId;
  pose: 'stand' | 'fly';
  standing?: GeneratedImage;
  variant: number;
  perceive?: Perceive;
}): Promise<{ webp: Buffer; aspect: number; palm: [number, number]; method: string } | { failed: string }> {
  const refs = [o.look, ...acStyleRefs(), ...(o.pose === 'fly' && o.standing ? [o.standing] : [])];
  const img = await o.painter.generate(acPersonaPrompt(acOutfitOf(o.type), o.pose), o.variant, refs);
  const cut = await o.cutter.remove(img);
  const kept = await acCutStored(cut.data);
  if (!kept) return { failed: 'not a clean cut of one figure' };
  const palm = await acPalmFind(kept, o.pose === 'fly', o.perceive);
  if (!palm) return { failed: 'no palm found' };
  if ('failed' in palm) return { failed: 'the vision check saw no empty upturned palm' };
  const webp = await sharp(kept.png).webp({ quality: 85, alphaQuality: 90 }).toBuffer();
  return { webp, aspect: Math.round((kept.w / kept.h) * 10000) / 10000, palm: palm.palm, method: palm.method };
}
