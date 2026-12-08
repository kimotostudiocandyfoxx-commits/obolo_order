import { geminiFetch, meteredGemini, runwareKeyFromEnv } from '@obolo/ai';
import { MARS_RIDER_STORED, marsColourOfHsl } from '@obolo/shared';
import sharp from 'sharp';
import { SHIP_CHECK_MODEL } from './mercury-ship';

/**
 * Client 2026-12-06 (火星を GPT で): the picture work and the checks of a member's Mars rider (MarsRiderService).
 *  - riderWithDisc: the background-removal cut loses the thin semi-transparent disc — its glowing rim and faint glass are
 *    put back from the painting (on plain grey: every pixel of the lower part that differs from the grey gets an alpha
 *    from how much it differs, its colour un-mixed from the grey; the figure keeps the cut's alpha). The same as
 *    scripts/planet-home/mars4-export.py restore (the residents' riders);
 *  - riderStored: checked (a clean cut) and brought to MARS_RIDER_STORED, the disc at the bottom;
 *  - lookRider: the cheap vision model's look (one person, standing on a glowing disc, the same person as the look);
 *  - colourOfLook: for おまかせ, the member colour nearest the look's main hue.
 */

/** the disc restore: below this share of the height, from this grey difference, over this span */
const LOWER = 0.45;
const LO = 16;
const SPAN = 46;

export async function riderWithDisc(painted: Buffer, cut: Buffer): Promise<Buffer> {
  const p = await sharp(painted).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = p.info;
  const c = await sharp(cut).ensureAlpha().resize(w, h, { fit: 'fill' }).raw().toBuffer();
  const P = p.data;
  // the background grey: the median of the border pixels, per channel
  const border: number[][] = [[], [], []];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x >= 8 && y >= 8 && x < w - 8 && y < h - 8) continue;
      const i = (y * w + x) * 3;
      for (let k = 0; k < 3; k++) border[k].push(P[i + k]);
    }
  const bg = border.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
  const out = Buffer.alloc(w * h * 4);
  const from = Math.floor(h * LOWER);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const ca = c[i * 4 + 3] / 255;
      let a = 0;
      if (y >= from) {
        const d = Math.hypot(P[i * 3] - bg[0], P[i * 3 + 1] - bg[1], P[i * 3 + 2] - bg[2]);
        a = Math.min(1, Math.max(0, (d - LO) / SPAN));
      }
      if (a > ca) {
        for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.min(255, Math.max(0, Math.round((P[i * 3 + k] - (1 - a) * bg[k]) / Math.max(a, 1e-3))));
        out[i * 4 + 3] = Math.round(a * 255);
      } else {
        for (let k = 0; k < 4; k++) out[i * 4 + k] = c[i * 4 + k];
      }
    }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

/**
 * the rider as stored: 2:3 webp with its alpha, trimmed, the disc at the bottom. null when the cut is not clean (something
 * solid along the top or the sides: a background box left, or the figure cut off; or too little / too much kept).
 */
export async function riderStored(png: Buffer): Promise<Buffer | null> {
  const [W, H] = MARS_RIDER_STORED;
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
  const inner = await sharp(trimmed).resize(Math.round(W * 0.94), Math.round(H * 0.96), { fit: 'inside' }).png().toBuffer();
  const m = await sharp(inner).metadata();
  const left = Math.round((W - (m.width ?? W)) / 2);
  const top = Math.max(0, H - (m.height ?? H) - Math.round(H * 0.02));
  return sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: inner, left, top }])
    .webp({ quality: 88, alphaQuality: 90 })
    .toBuffer();
}

export interface RiderSeen {
  /** exactly one person, full body */
  one: boolean;
  /** standing on a thin glowing disc */
  disc: boolean;
  /** the same character as the look (face, hood / ears, outfit) */
  same?: boolean;
}
/** a rider passes when one person stands on the disc and (when asked) is the same person; no answer: pass */
export const riderPasses = (seen: RiderSeen | null): boolean => !seen || (seen.one && seen.disc && seen.same !== false);

export async function lookRider(pic: Buffer, apiKey: string | undefined, lookRef?: Buffer, model = SHIP_CHECK_MODEL): Promise<RiderSeen | null> {
  if (!apiKey && !runwareKeyFromEnv()) return null;
  try {
    const bg = { r: 40, g: 18, b: 64 };
    const jpg = await sharp(pic).flatten({ background: bg }).resize(384, 384, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
    const ref = lookRef ? await sharp(lookRef).flatten({ background: { r: 200, g: 200, b: 200 } }).resize(256, 256, { fit: 'inside' }).jpeg({ quality: 80 }).toBuffer() : null;
    const res = await geminiFetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey ?? '' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: 'image/jpeg', data: jpg.toString('base64') } },
              ...(ref ? [{ text: 'The reference character:' }, { inlineData: { mimeType: 'image/jpeg', data: ref.toString('base64') } }] : []),
              {
                text:
                  'The first picture is a cut-out on a dark backdrop. one: is there exactly one person / character, full body, nobody else? disc: is the character standing on a thin flat circular disc (a glowing ring / glass platform) under their feet?' +
                  (ref ? ' same: is it the same character as the reference (the same face, hood or ears, hair and outfit colours), not a different person?' : ''),
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: ref
            ? { type: 'OBJECT', properties: { one: { type: 'BOOLEAN' }, disc: { type: 'BOOLEAN' }, same: { type: 'BOOLEAN' } }, required: ['one', 'disc', 'same'] }
            : { type: 'OBJECT', properties: { one: { type: 'BOOLEAN' }, disc: { type: 'BOOLEAN' } }, required: ['one', 'disc'] },
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const j = meteredGemini(model, await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const got = JSON.parse(j.candidates?.[0]?.content?.parts?.[0]?.text ?? 'null') as { one?: unknown; disc?: unknown; same?: unknown } | null;
    if (!got || typeof got.one !== 'boolean' || typeof got.disc !== 'boolean') return null;
    return { one: got.one, disc: got.disc, ...(typeof got.same === 'boolean' ? { same: got.same } : {}) };
  } catch {
    return null;
  }
}

/** おまかせ: the member colour nearest the look's main hue (its saturated pixels, the background left out) */
export async function colourOfLook(look: Buffer): Promise<string> {
  const { data, info } = await sharp(look).ensureAlpha().resize(64, 64, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
  const bins = new Array(36).fill(0) as number[];
  let n = 0;
  let light = 0;
  for (let i = 0; i < info.width * info.height; i++) {
    if (data[i * 4 + 3] < 128) continue;
    const [r, g, b] = [data[i * 4] / 255, data[i * 4 + 1] / 255, data[i * 4 + 2] / 255];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    n++;
    light += l;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (s < 0.25 || l < 0.15 || l > 0.9) continue;
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    bins[Math.floor(h / 10) % 36] += s;
  }
  const best = bins.indexOf(Math.max(...bins));
  const strong = bins[best] > Math.max(4, n * 0.04);
  if (!strong) return marsColourOfHsl(0, 0, n ? light / n : 0.5);
  return marsColourOfHsl(best * 10 + 5, 0.6, 0.5);
}
