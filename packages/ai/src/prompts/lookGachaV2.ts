import { gachaColour, gachaPaletteOf, v2Parts, type GachaKeyName, type LookLean } from '@obolo/shared';
import { LOOK_GACHA_PROMPT_MAX } from './lookGacha';

/**
 * Client 2026-12-08 — the own-look gacha, generation 2 (shared lookGachaV2.ts; LOOK_GEN=v2). One look of a pull:
 * the rules first (the painter weighs the start most and keeps ~3,000 characters), the flat key background, the
 * person (photo + a short identity caption written from the photo, so hair colour, glasses and the like survive), the
 * art direction (style bible: stylish anime figure ~4.5–5 heads, not chibi, not realistic), the nuance template in the
 * planet's flavour, the lean's cut, and the stylist's palette with the chosen colour as the key accent.
 */

const RULES =
  'Rules first: nothing sexual or revealing (modest outfit); no text, letters, numbers or logos (patches blank); an original design copying no existing character, costume or brand; no real-looking weapons, nothing scary. ' +
  'ONE character, FULL BODY from the top of the head to the shoes, empty space above and below, centred, front three-quarter view.';

const KEY_WORDS: Record<GachaKeyName, string> = {
  green: 'pure chroma-key green (#00FF00)',
  magenta: 'pure magenta (#FF00FF)',
  blue: 'pure chroma-key blue (#0000FF)',
  red: 'pure red (#FF0000)',
  cyan: 'pure cyan (#00FFFF)',
};
const background = (key: GachaKeyName) =>
  `Background: perfectly flat solid ${KEY_WORDS[key]}, one even colour edge to edge; no gradient, glow, particles, floor or shadow around the character (any magic stays inside the props); nothing on the character is that colour.`;

/** 似せ度 (client 2026-12-08): ふんわり / ちょうど (default) / そっくり — a caricaturist's likeness through signature cues, never photo-real */
export type LookLikeness = 'soft' | 'just' | 'close';
export const LOOK_LIKENESS: readonly LookLikeness[] = ['soft', 'just', 'close'];
const CUES =
  'their signature cues, most important first: hairstyle, fringe and HAIR COLOUR; glasses and signature accessories; skin tone (faithful, never lightened); face and eyebrow shape; eye shape and colour (stylised); their vibe. ' +
  'Stylise the rest (anime proportions, smooth skin, simple nose and mouth); never change their ethnicity or age. Not their clothes or background.';
const FROM_PHOTO: Record<LookLikeness, string> = {
  soft: 'Draw — never photograph — a character inspired by the person in the attached photo, like a gentle caricature: keep the main ' + CUES,
  just: "Draw — never photograph — the person in the attached photo the way a skilled caricature illustrator would, so friends say \"that's them\" at a glance, through " + CUES,
  close:
    "Draw — never photograph — the person in the attached photo as a close, faithful anime likeness (a portrait illustrator's level, still clearly an illustration, never photo-real): follow the photo closely for " +
    CUES,
};
const fromWords = (wish: string) =>
  `Draw an original person as they describe themselves: "${wish.replace(/["\n\r]/g, ' ').trim().slice(0, 120)}" — their own age and build as described (otherwise a friendly young person).`;

const STYLE =
  'Art: high-end Japanese anime character art, a STYLISH figure about 4.5–5 heads tall (like a rhythm-game character card), never babyish, realistic, 3D or photo; clean line art, cel shading with soft gradients, glossy eyes, warm key light and a cool rim light; a confident pose.';

const AVOID = 'Avoid: a head-to-toe single-colour costume, a cheap cosplay or party-costume look, clownish outfits, clutter.';

export interface LookGachaV2Input {
  /** a v2 archetype id (`<planet>-v2-<template>`) */
  archetype: string;
  colour: string;
  photo: boolean;
  wish?: string;
  lean: LookLean;
  /** the identity caption written from the photo (hair, glasses…); never stored */
  caption?: string;
  /** 似せ度 (default 'just') */
  likeness?: LookLikeness;
  /** index in the pull: rotates the palette's base */
  variant?: number;
}

/** the key the v2 look is painted on: far from the chosen colour and the planet's own colours */
export function lookGachaV2Key(colour: string, planetOwn: string): GachaKeyName {
  const c = gachaColour(colour);
  const keys = (c?.keys ?? []) as GachaKeyName[];
  if (keys.length) return keys[0];
  return /pink|magenta|crimson|rose|lilac|lavender|violet/i.test(planetOwn) ? 'green' : 'magenta';
}

export function lookGachaPromptV2(o: LookGachaV2Input): { prompt: string; key: GachaKeyName } {
  const parts = v2Parts(o.archetype);
  if (!parts) throw new Error(`unknown v2 archetype ${o.archetype}`);
  const { template: t, flavour: f } = parts;
  const key = lookGachaV2Key(o.colour, f.own);
  const palette = gachaPaletteOf(o.colour, t.keyOn, o.variant ?? 0, f.own);
  const who = o.photo ? FROM_PHOTO[o.likeness ?? 'just'] : fromWords(o.wish ?? '');
  const caption = o.photo && o.caption ? ` This person: ${o.caption.replace(/["\n\r]/g, ' ').slice(0, 220)}.` : '';
  const cut = t.unisex ? t.cut.mix : t.cut[o.lean];
  const prop = t.playful ? ` Playful touch: ${f.prop}.` : '';
  const design = `The design — unique yet attractive: ${t.design}, flavoured by this planet's world (${f.motif}; materials: ${f.materials}).${prop} ${cut}`;
  // the design and the palette straight after the rules (the painter weighs the start most), then the person and the art
  const prompt = [RULES, background(key), design, palette.line, who + caption, STYLE, AVOID].join(' ');
  return { prompt: prompt.length > LOOK_GACHA_PROMPT_MAX ? prompt.slice(0, LOOK_GACHA_PROMPT_MAX) : prompt, key };
}

/**
 * The identity caption (style bible §7) and the private style guess, in one cheap vision call. The guess is used only
 * to pick the lean of this pull — never shown, never stored.
 */
export const LOOK_CAPTION_PROMPT =
  'Look at the person in the photo and answer with JSON only: {"caption": "<one short English line for an illustrator: hair colour, hair length and style, fringe, glasses or piercings, facial hair if any>", ' +
  '"presentation": "masc" | "fem" | "neutral"}. "presentation" is only how their current style reads at a glance (use "neutral" when unsure). Never name or guess anything else about the person.';

export function parseLookCaption(raw: string): { caption: string; presentation: 'masc' | 'fem' | 'neutral' } {
  try {
    const j = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? '{}') as { caption?: unknown; presentation?: unknown };
    const caption = typeof j.caption === 'string' ? j.caption.trim().slice(0, 220) : '';
    const p = j.presentation === 'masc' || j.presentation === 'fem' ? j.presentation : 'neutral';
    return { caption, presentation: p };
  } catch {
    return { caption: '', presentation: 'neutral' };
  }
}
