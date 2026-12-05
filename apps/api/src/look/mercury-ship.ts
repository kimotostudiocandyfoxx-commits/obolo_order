import { meteredGemini } from '@obolo/ai';
import { MERCURY_MINI_STORED, MERCURY_SHIP_STORED } from '@obolo/shared';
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

/**
 * Client 2026-12-05 (水星のホーム): a member's home mini after the background-removal cut — checked and brought to
 * MERCURY_MINI_STORED (square webp with its alpha, the boat trimmed and centred). null when the cut is not a clean boat:
 *  - something solid along the picture's edge (a background box left over, or the boat cut off), or
 *  - too little or too much of the picture solid (nothing kept, or the background kept).
 */
export async function miniStored(png: Buffer): Promise<Buffer | null> {
  const [W, H] = MERCURY_MINI_STORED;
  const { data, info } = await sharp(png).ensureAlpha().resize(256, 256, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const n = info.width;
  let solid = 0;
  let edge = 0;
  let edgeSolid = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = data[(y * n + x) * 4 + 3] > 128;
      if (a) solid++;
      if (x < 4 || y < 4 || x >= n - 4 || y >= n - 4) {
        edge++;
        if (a) edgeSolid++;
      }
    }
  const share = solid / (n * n);
  if (edgeSolid / edge > 0.02 || share < 0.06 || share > 0.7) return null;
  const trimmed = await sharp(png).ensureAlpha().trim({ threshold: 10 }).toBuffer();
  const inner = await sharp(trimmed)
    .resize(Math.round(W * 0.92), Math.round(H * 0.92), { fit: 'inside' })
    .png()
    .toBuffer();
  return sharp(inner)
    .resize(W, H, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 88, alphaQuality: 90 })
    .toBuffer();
}

/**
 * the cheap vision model's look at a cut mini (on a dark backdrop, as on the night sea): one small cartoon character at a
 * DJ booth ON a small boat, facing the viewer (client 2026-12-05: never DJing sideways), and no square box / background
 * patch around it. Never throws: null when it cannot answer.
 */
export interface MiniSeen {
  dj: boolean;
  box: boolean;
  /** client 2026-12-05: the reference boat is kept (klein sometimes swaps it for a plain round tub or a bare booth) */
  boat?: boolean;
}
/** a mini passes when one character DJs on it, no box is left and (when asked) the reference boat is kept; no answer: pass */
export const miniPasses = (seen: MiniSeen | null): boolean => !seen || (seen.dj && !seen.box && seen.boat !== false);

export async function lookMini(pic: Buffer, apiKey: string | undefined, model = SHIP_CHECK_MODEL, boatRef?: Buffer): Promise<MiniSeen | null> {
  if (!apiKey) return null;
  try {
    const jpg = await sharp(pic).flatten({ background: { r: 18, g: 32, b: 70 } }).resize(384, 384, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
    const ref = boatRef ? await sharp(boatRef).flatten({ background: { r: 18, g: 32, b: 70 } }).resize(256, 256, { fit: 'inside' }).jpeg({ quality: 80 }).toBuffer() : null;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: 'image/jpeg', data: jpg.toString('base64') } },
              ...(ref ? [{ text: 'The reference boat (empty):' }, { inlineData: { mimeType: 'image/jpeg', data: ref.toString('base64') } }] : []),
              {
                text:
                  'The first picture is a cut-out on a dark blue backdrop. dj: is there exactly one small cartoon character standing on a small boat behind a DJ booth / turntable, facing the viewer (its face toward the camera, not turned sideways along the boat)? box: is there a visible square or rectangular patch of a different background colour around the boat (a cut-out that kept its background)?' +
                  (ref ? ' boat: is the boat in the first picture the same boat as the reference (the same hull shape, colours and decorations), not replaced by a plain round tub, a bare DJ booth or a different simpler boat?' : ''),
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: ref
            ? { type: 'OBJECT', properties: { dj: { type: 'BOOLEAN' }, box: { type: 'BOOLEAN' }, boat: { type: 'BOOLEAN' } }, required: ['dj', 'box', 'boat'] }
            : { type: 'OBJECT', properties: { dj: { type: 'BOOLEAN' }, box: { type: 'BOOLEAN' } }, required: ['dj', 'box'] },
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const j = meteredGemini(model, await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const got = JSON.parse(j.candidates?.[0]?.content?.parts?.[0]?.text ?? 'null') as { dj?: unknown; box?: unknown; boat?: unknown } | null;
    if (!got || typeof got.dj !== 'boolean' || typeof got.box !== 'boolean') return null;
    return { dj: got.dj, box: got.box, ...(typeof got.boat === 'boolean' ? { boat: got.boat } : {}) };
  } catch {
    return null;
  }
}

/**
 * Client 2026-12-05 (火星のホーム): the cheap vision model's look at a member's cut UFO (on a dark violet backdrop, as in the
 * Mars sky): one small cartoon character standing on the UFO's top stage, facing the viewer; no box left; the UFO the
 * same as the empty reference. Never throws: null when it cannot answer.
 */
export interface UfoSeen {
  stage: boolean;
  box: boolean;
  ufo?: boolean;
}
export const ufoPasses = (seen: UfoSeen | null): boolean => !seen || (seen.stage && !seen.box && seen.ufo !== false);

export async function lookUfo(pic: Buffer, apiKey: string | undefined, model = SHIP_CHECK_MODEL, ufoRef?: Buffer): Promise<UfoSeen | null> {
  if (!apiKey) return null;
  try {
    const bg = { r: 40, g: 18, b: 64 };
    const jpg = await sharp(pic).flatten({ background: bg }).resize(384, 384, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
    const ref = ufoRef ? await sharp(ufoRef).flatten({ background: bg }).resize(256, 256, { fit: 'inside' }).jpeg({ quality: 80 }).toBuffer() : null;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: 'image/jpeg', data: jpg.toString('base64') } },
              ...(ref ? [{ text: 'The reference UFO (empty):' }, { inlineData: { mimeType: 'image/jpeg', data: ref.toString('base64') } }] : []),
              {
                text:
                  'The first picture is a cut-out on a dark backdrop. stage: is there exactly one small cartoon character standing ON TOP of a flying saucer / flying stage, facing the viewer? box: is there a visible square or rectangular patch of a different background colour around it (a cut-out that kept its background)?' +
                  (ref ? ' ufo: is the flying stage in the first picture the same as the reference (the same shape, colours and decorations), not replaced by a different simpler object?' : ''),
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: ref
            ? { type: 'OBJECT', properties: { stage: { type: 'BOOLEAN' }, box: { type: 'BOOLEAN' }, ufo: { type: 'BOOLEAN' } }, required: ['stage', 'box', 'ufo'] }
            : { type: 'OBJECT', properties: { stage: { type: 'BOOLEAN' }, box: { type: 'BOOLEAN' } }, required: ['stage', 'box'] },
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const j = meteredGemini(model, await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const got = JSON.parse(j.candidates?.[0]?.content?.parts?.[0]?.text ?? 'null') as { stage?: unknown; box?: unknown; ufo?: unknown } | null;
    if (!got || typeof got.stage !== 'boolean' || typeof got.box !== 'boolean') return null;
    return { stage: got.stage, box: got.box, ...(typeof got.ufo === 'boolean' ? { ufo: got.ufo } : {}) };
  } catch {
    return null;
  }
}
