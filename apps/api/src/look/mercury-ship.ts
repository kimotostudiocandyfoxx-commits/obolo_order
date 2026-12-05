import { meteredGemini } from '@obolo/ai';
import { MERCURY_SHIP_STORED } from '@obolo/shared';
import sharp from 'sharp';

/**
 * Client 2026-12-05 (水星の船): the checks and the stored picture of a member's painted ship scene (MercuryShipService).
 *  - sceneStored: the 9:16 scene brought to MERCURY_SHIP_STORED (webp; the whole picture is the player's background);
 *  - skyChanged: how much of the record's patch of sky differs from the empty scene (the painter added something
 *    where the round record floats, or moved the framing);
 *  - lookShip: the cheap vision model's yes / no on "a character DJs at the booth on the ship".
 */

/** the scene as stored: 9:16 at MERCURY_SHIP_STORED, webp; null when it is not a picture of about that shape */
export async function sceneStored(input: Buffer): Promise<Buffer | null> {
  const [W, H] = MERCURY_SHIP_STORED;
  const meta = await sharp(input).metadata();
  if (!meta.width || !meta.height) return null;
  const r = meta.width / meta.height;
  if (Math.abs(r - W / H) > 0.08) return null;
  return sharp(input).resize(W, H, { fit: 'cover' }).webp({ quality: 86 }).toBuffer();
}

/**
 * the share (0..1) of the record's circle (a little inset) where the painted scene clearly differs from the empty one —
 * both brought to a small grey picture (small shifts and the stars' twinkle do not count). Above ~0.12: something is in
 * the sky where the record floats.
 */
export async function skyChanged(painted: Buffer, empty: Buffer, disc: readonly [number, number, number]): Promise<number> {
  const w = 72;
  const h = 128;
  const grey = (b: Buffer) => sharp(b).resize(w, h, { fit: 'fill' }).greyscale().blur(1.2).raw().toBuffer();
  const [a, c] = await Promise.all([grey(painted), grey(empty)]);
  const [cx, cy, d] = disc;
  // the circle in pixels of the small picture (d is a fraction of the width), pulled in by 12%
  const r = (d / 2) * w * 0.88;
  let inside = 0;
  let changed = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - cx * w;
      const dy = y + 0.5 - cy * h;
      if (dx * dx + dy * dy > r * r) continue;
      inside++;
      if (Math.abs(a[y * w + x] - c[y * w + x]) > 40) changed++;
    }
  return inside ? changed / inside : 1;
}

/** the vision model that looks at a painted scene (the cut-out checks' cheap one) */
export const SHIP_CHECK_MODEL = 'gemini-flash-lite-latest';

/**
 * the cheap vision model's look at a painted scene: is one small cartoon character DJing behind the booth on the ship?
 * Never throws: no key or no answer → null (the pixel check alone decides).
 */
export async function lookShip(pic: Buffer, apiKey: string | undefined, model = SHIP_CHECK_MODEL): Promise<{ dj: boolean } | null> {
  if (!apiKey) return null;
  try {
    const jpg = await sharp(pic).resize(432, 768, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: 'image/jpeg', data: jpg.toString('base64') } },
              { text: 'This is a fantasy ship on a night sea. dj: is there exactly one small cartoon character standing ON the ship behind a DJ booth / turntables (not floating in the sky, not in the water)?' },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: { type: 'OBJECT', properties: { dj: { type: 'BOOLEAN' } }, required: ['dj'] },
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const j = meteredGemini(model, await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const got = JSON.parse(j.candidates?.[0]?.content?.parts?.[0]?.text ?? 'null') as { dj?: unknown } | null;
    return got && typeof got.dj === 'boolean' ? { dj: got.dj } : null;
  } catch {
    return null;
  }
}
