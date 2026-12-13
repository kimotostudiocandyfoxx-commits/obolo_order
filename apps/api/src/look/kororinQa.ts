import type { GeneratedImage, LlmProvider } from '@obolo/ai';
import sharp from 'sharp';
import type { Rgb } from '../media/keying';

/**
 * Client report 2026-12-13: some Saturn kororin balls showed part of a HUMAN FACE peeking out (the member's look was the
 * first reference picture and the ball prompt asked for "their signature features sticking out"). Since prompt version 7
 * the look is not sent at all; every painted ball is also checked here before it may be cut and shown:
 *  - the cheap vision model (the LLM chain's perceive, about ¥0.1) is asked whether ANY human face, head or skin is in it
 *    (the mascot's own dot eyes and ω mouth do not count) — its answer decides;
 *  - without a vision model, a skin-tone share of the picture (YCbCr skin range, key colour and white ignored) decides,
 *    with a high bar so a peach or pink ball of the member's colours is not refused.
 * A refused ball is painted again (the figure's tries); after that a code-tinted K1 ball in the member's colour is used
 * (`tintedKororin`) — never a person.
 */
export const KORORIN_HUMAN_PROMPT =
  'This picture should show ONE round crystal-glass ball mascot with a tiny cute face (two small black dot eyes, a small ω-shaped mouth, pink blush) and maybe small ornaments on top. ' +
  'Look carefully: is there ANY human in it — a human face, a human head, a person, human eyes, a nose or lips, a portrait inside or behind the glass, or human skin (hands, arms, neck, a face peeking out)? ' +
  "The mascot's own two dot eyes, ω mouth and blush do NOT count. Answer with ONLY 'OK' when there is no human at all, or 'NG: <what human part you see>'.";

export interface KororinVerdict {
  ok: boolean;
  /** 'vision' (the model's answer decided), 'skin' (no model: the skin share decided) */
  by: 'vision' | 'skin';
  reason: string;
  /** the share of the picture in the human skin-tone range (0–1) */
  skin: number;
}

/** kept beside the look's figures by the scan (POST /admin/kororin-scan): why the stored ball was refused ('' = it passed) */
export const HUMAN_KEY = 'saturnBall#human';

/** without a vision model: a picture at least this much skin-toned is refused (a peach ball's highlights stay well under) */
export const SKIN_ONLY_LIMIT = 0.22;

/** the share of the picture (transparent pixels, the key colour and near-white ignored) in the human skin-tone range */
export async function skinShare(data: Buffer, key?: Rgb): Promise<number> {
  const { data: px, info } = await sharp(data).resize(96, 96, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let seen = 0;
  let skin = 0;
  for (let i = 0; i < info.width * info.height; i++) {
    const r = px[i * 4];
    const g = px[i * 4 + 1];
    const b = px[i * 4 + 2];
    const a = px[i * 4 + 3];
    if (a < 128) continue;
    if (key && Math.abs(r - key[0]) + Math.abs(g - key[1]) + Math.abs(b - key[2]) < 120) continue;
    if (r > 235 && g > 235 && b > 235) continue;
    seen++;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    // the classic skin cluster (Chai & Ngan), with the brightness a painted face has; red > green > blue
    if (y > 60 && cb >= 77 && cb <= 127 && cr >= 137 && cr <= 173 && r > g && g > b) skin++;
  }
  return seen ? skin / seen : 0;
}

/** checks one painted ball; `llm` may be missing (tests, a dev server) — the skin share decides then */
export async function checkKororin(img: GeneratedImage, llm: Pick<LlmProvider, 'perceive'> | null | undefined, key?: Rgb): Promise<KororinVerdict> {
  const skin = await skinShare(img.data, key).catch(() => 0);
  if (llm?.perceive) {
    const jpeg = await sharp(img.data).flatten({ background: '#808080' }).resize(512, 512, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer().catch(() => img.data);
    const text = (await llm.perceive({ mime: 'image/jpeg', data: jpeg }, KORORIN_HUMAN_PROMPT).catch(() => '')).trim();
    if (/^OK\b/i.test(text)) return { ok: true, by: 'vision', reason: '', skin };
    const ng = /^NG\b[:：\s]*(.*)$/is.exec(text);
    if (ng) return { ok: false, by: 'vision', reason: ng[1].trim().slice(0, 160) || 'human', skin };
    // an unclear answer: the skin share decides, as without a model
  }
  const ok = skin < SKIN_ONLY_LIMIT;
  return { ok, by: 'skin', reason: ok ? '' : `skin-toned ${(skin * 100).toFixed(0)}%`, skin };
}

/** the first colour named in the member's words, as RGB (null: none named) */
const COLOURS: [RegExp, Rgb][] = [
  [/\b(crimson|scarlet|red|ruby|wine|burgundy)\b/i, [214, 58, 72]],
  [/\b(orange|amber|copper|rust)\b/i, [235, 140, 60]],
  [/\b(gold|golden|yellow|mustard|honey)\b/i, [232, 190, 70]],
  [/\b(lime|olive|green|emerald|mint|jade|forest)\b/i, [70, 178, 110]],
  [/\b(teal|turquoise|cyan|aqua)\b/i, [52, 178, 186]],
  [/\b(navy|cobalt|blue|sapphire|indigo|azure)\b/i, [70, 110, 220]],
  [/\b(purple|violet|lavender|lilac|plum)\b/i, [150, 96, 210]],
  [/\b(magenta|fuchsia|pink|rose|coral)\b/i, [230, 110, 170]],
  [/\b(brown|chocolate|tan|beige|khaki|caramel)\b/i, [170, 120, 80]],
  [/\b(silver|grey|gray|white|ivory|cream|pearl)\b/i, [190, 200, 220]],
  [/\b(black|charcoal|ebony)\b/i, [80, 80, 110]],
];
export function colourOfWords(words: string | null | undefined): Rgb | null {
  if (!words) return null;
  let best: { at: number; rgb: Rgb } | null = null;
  for (const [re, rgb] of COLOURS) {
    const m = re.exec(words);
    if (m && (!best || m.index < best.at)) best = { at: m.index, rgb };
  }
  return best?.rgb ?? null;
}

/**
 * The safe ball: the K1 master (a transparent PNG) recoloured in code to the member's colour, laid on the key colour so
 * the cut-out ladder cuts it like a painting. Never a person; no provider call.
 */
export async function tintedKororin(master: Buffer, colour: Rgb | null, key: Rgb, side = 1024): Promise<GeneratedImage> {
  const [r, g, b] = colour ?? [120, 140, 230];
  const ball = await sharp(master).ensureAlpha().tint({ r, g, b }).resize(Math.round(side * 0.7), Math.round(side * 0.7), { fit: 'inside' }).png().toBuffer();
  const data = await sharp({ create: { width: side, height: side, channels: 3, background: { r: key[0], g: key[1], b: key[2] } } })
    .composite([{ input: ball, gravity: 'center' }])
    .png()
    .toBuffer();
  return { data, mime: 'image/png' };
}
