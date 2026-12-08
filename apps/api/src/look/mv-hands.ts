import { geminiFetch, meteredGemini, runwareKeyFromEnv } from '@obolo/ai';
import type { MvHands } from '@obolo/shared';
import sharp from 'sharp';

/** the model that points at the hands (Gemini's own pointing: [y, x] on a 0..1000 grid) */
export const MV_HANDS_MODEL = 'gemini-2.5-flash';

/**
 * Client 2026-12-03 (the Saturn MV's 「土星が大好き」, option 1): where the two hands are in a member's pose cut-out, so the
 * pink pompom is drawn in each. Gemini points at them (a few hundredths of a yen a picture); the answer is checked: a
 * point must land on the figure (not on the transparent ground around it), or that hand is left out. Never throws:
 * nothing found → {} (the MV then draws no pompom for that hand).
 */
export async function findHands(png: Buffer, apiKey: string | undefined, model = MV_HANDS_MODEL): Promise<MvHands> {
  if (!apiKey && !runwareKeyFromEnv()) return {};
  try {
    const flat = await sharp(png).flatten({ background: '#ffffff' }).resize(512, 512, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
    const res = await geminiFetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey ?? '' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: 'image/jpeg', data: flat.toString('base64') } },
              {
                text: "Point to the centre of the character's LEFT hand and of the RIGHT hand (the character's own left and right; the palm or the fist, where something held would be). Leave out a hand that is not visible. Points as [y, x] normalised to 0-1000.",
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'ARRAY',
            items: { type: 'OBJECT', properties: { label: { type: 'STRING', enum: ['left hand', 'right hand'] }, point: { type: 'ARRAY', items: { type: 'NUMBER' } } }, required: ['label', 'point'] },
          },
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return {};
    const j = meteredGemini(model, await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const got = JSON.parse(j.candidates?.[0]?.content?.parts?.[0]?.text ?? '[]') as { label?: string; point?: number[] }[];
    // on the figure? (the alpha of the cut-out at that point, with a small search around it)
    const { data, info } = await sharp(png).ensureAlpha().extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
    const onFigure = (x: number, y: number) => {
      const r = Math.round(Math.max(info.width, info.height) * 0.02);
      const cx = Math.round(x * (info.width - 1));
      const cy = Math.round(y * (info.height - 1));
      for (let dy = -r; dy <= r; dy += 2)
        for (let dx = -r; dx <= r; dx += 2) {
          const px = cx + dx;
          const py = cy + dy;
          if (px >= 0 && py >= 0 && px < info.width && py < info.height && data[py * info.width + px] > 128) return true;
        }
      return false;
    };
    const out: MvHands = {};
    for (const g of got) {
      const p = g.point;
      if (!Array.isArray(p) || p.length !== 2 || !p.every((v) => typeof v === 'number' && v >= 0 && v <= 1000)) continue;
      const pt: [number, number] = [Math.round(p[1]) / 1000, Math.round(p[0]) / 1000];
      if (!onFigure(pt[0], pt[1])) continue;
      if (g.label === 'left hand' && !out.l) out.l = pt;
      if (g.label === 'right hand' && !out.r) out.r = pt;
    }
    return out;
  } catch {
    return {};
  }
}
