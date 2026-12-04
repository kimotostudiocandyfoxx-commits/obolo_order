import { meteredGemini } from '@obolo/ai';
import { MERCURY_SHIP_STORED, type ShipQuad } from '@obolo/shared';
import sharp from 'sharp';

/**
 * Client 2026-12-04 (水星の船): the checks and the cut of a member's painted ship (MercuryShipService).
 *  - shipKeyCut: the flat green taken away, the whole 3:4 canvas kept (the app lays the jacket on the sail by fractions
 *    of the picture) — every part of the ship stays (balloons, lanterns, smoke), not only the biggest blob;
 *  - sailChanged: how much of the sail's patch differs from the empty catalog ship (something drawn on the sail);
 *  - lookShip: the cheap vision model's yes / no on "a character DJs at the booth" and "the big square is blank".
 */

/** the green key of mv-poses.ts (opacity from the green strength), without trimming or keeping one blob only */
export async function shipKeyCut(input: Buffer): Promise<Buffer | null> {
  const [W, H] = MERCURY_SHIP_STORED;
  const { data, info } = await sharp(input).resize(W, H, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  const out = Buffer.alloc(n * 4);
  let solid = 0;
  for (let i = 0; i < n; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    const m = (g - Math.max(r, b)) / 255;
    const a = Math.min(1, Math.max(0, 1 - (m - 0.12) / 0.27));
    if (a > 0.5) solid++;
    out[i * 4] = r;
    // the green spill on the edges taken out
    out[i * 4 + 1] = a < 0.98 ? Math.min(g, Math.max(r, b) + 8) : g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = Math.round(a * 255);
  }
  // nearly all opaque (no green background) or nearly nothing (no ship): not a usable picture
  if (solid > n * 0.85 || solid < n * 0.08) return null;
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 88, alphaQuality: 100 }).toBuffer();
}

/** whether (x, y) is inside a convex four-cornered patch (corners in order) */
export function inQuad(q: ShipQuad, x: number, y: number): boolean {
  let sign = 0;
  for (let k = 0; k < 4; k++) {
    const [x0, y0] = q[k];
    const [x1, y1] = q[(k + 1) % 4];
    const c = (x1 - x0) * (y - y0) - (y1 - y0) * (x - x0);
    if (c !== 0) {
      const s = Math.sign(c);
      if (sign && s !== sign) return false;
      sign = s;
    }
  }
  return true;
}

/** the patch pulled in towards its middle (a fraction of the way), so a slight shift of the painting does not count */
export function insetQuad(q: ShipQuad, t: number): ShipQuad {
  const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4;
  const cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
  return q.map(([x, y]) => [cx + (x - cx) * (1 - t), cy + (y - cy) * (1 - t)] as const) as unknown as ShipQuad;
}

/**
 * the share (0..1) of the sail patch where the painted picture clearly differs from the empty catalog ship — both
 * brought to a small grey picture (small shifts and fine texture do not count). Above ~0.04: something (the character,
 * its shadow, a pattern) is on the sail where the jacket goes.
 */
export async function sailChanged(painted: Buffer, catalog: Buffer, sail: ShipQuad): Promise<number> {
  const w = 96;
  const h = 128;
  const grey = (b: Buffer) => sharp(b).flatten({ background: '#00ff00' }).resize(w, h, { fit: 'fill' }).greyscale().blur(1).raw().toBuffer();
  const [a, c] = await Promise.all([grey(painted), grey(catalog)]);
  const q = insetQuad(sail, 0.06);
  let inside = 0;
  let changed = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!inQuad(q, (x + 0.5) / w, (y + 0.5) / h)) continue;
      inside++;
      if (Math.abs(a[y * w + x] - c[y * w + x]) > 38) changed++;
    }
  return inside ? changed / inside : 1;
}

/** the vision model that looks at a painted ship (the cut-out checks' cheap one) */
export const SHIP_CHECK_MODEL = 'gemini-flash-lite-latest';

/**
 * the cheap vision model's look at a painted ship: is a character DJing at the booth on the deck, and is the big square
 * sail / panel blank? Never throws: no key or no answer → null (the pixel check alone decides).
 */
export async function lookShip(png: Buffer, apiKey: string | undefined, model = SHIP_CHECK_MODEL): Promise<{ dj: boolean; blank: boolean } | null> {
  if (!apiKey) return null;
  try {
    const jpg = await sharp(png).flatten({ background: '#203040' }).resize(512, 683, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: 'image/jpeg', data: jpg.toString('base64') } },
              {
                text: 'This is a fantasy ship. Answer two questions. dj: is there exactly one small cartoon character standing on the ship behind a DJ booth / turntable (not floating, not on the sail)? blank: is the big flat square sail or panel completely blank and empty (plain cream, with no character, head, ears, hood or picture overlapping it)?',
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: { type: 'OBJECT', properties: { dj: { type: 'BOOLEAN' }, blank: { type: 'BOOLEAN' } }, required: ['dj', 'blank'] },
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const j = meteredGemini(model, await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const got = JSON.parse(j.candidates?.[0]?.content?.parts?.[0]?.text ?? 'null') as { dj?: unknown; blank?: unknown } | null;
    return got && typeof got.dj === 'boolean' && typeof got.blank === 'boolean' ? { dj: got.dj, blank: got.blank } : null;
  } catch {
    return null;
  }
}
