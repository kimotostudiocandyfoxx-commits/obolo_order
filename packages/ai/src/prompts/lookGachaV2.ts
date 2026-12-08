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
  'Rules: modest, nothing sexual; no text, letters or logos; an original design copying no character, costume or brand; no real weapons, nothing scary. ' +
  'ONE character, FULL BODY head to shoes with space above and below, centred, front three-quarter view.';

const KEY_WORDS: Record<GachaKeyName, string> = {
  green: 'pure chroma-key green (#00FF00)',
  magenta: 'pure magenta (#FF00FF)',
  blue: 'pure chroma-key blue (#0000FF)',
  red: 'pure red (#FF0000)',
  cyan: 'pure cyan (#00FFFF)',
};
const background = (key: GachaKeyName) =>
  `Background: flat solid ${KEY_WORDS[key]} edge to edge; no gradient, glow, floor, scenery or shadow (magic stays inside the props); nothing on the character is that colour.`;

/**
 * The likeness (client 2026-12-08): a caricaturist's likeness through signature cues, never photo-real. 似せ度 was tried at
 * three levels and looked the same in the samples, so it is one level only (ちょうど).
 */
const CUES =
  'hairstyle, fringe and HAIR COLOUR; glasses and accessories; skin tone (faithful, never lightened); face and eyebrow shape; eye shape and colour (stylised). ' +
  'Stylise the rest; never change ethnicity or age; not their clothes or background.';
const FROM_PHOTO = "Draw (never photograph) the person in the attached photo like a skilled caricature illustrator, so friends say \"that's them\" at a glance, through their signature cues: " + CUES;
const fromWords = (wish: string) =>
  `Draw an original person as they describe themselves: "${wish.replace(/["\n\r]/g, ' ').trim().slice(0, 120)}" — their own age and build as described (otherwise a friendly young person).`;

const STYLE =
  'Art: high-end Japanese anime character art, a STYLISH figure about 4.5–5 heads tall (rhythm-game card), never babyish, realistic, 3D or photo; clean lines, cel shading, glossy eyes, warm key and cool rim light; a confident pose.';

const AVOID = 'Avoid: a one-colour outfit, a cheap cosplay or party-costume look, clownish clothes, clutter.';

export interface LookGachaV2Input {
  /** a v2 archetype id (`<planet>-v2-<template>`) */
  archetype: string;
  colour: string;
  photo: boolean;
  wish?: string;
  lean: LookLean;
  /** the identity caption written from the photo (hair, glasses…); never stored */
  caption?: string;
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
  const who = o.photo ? FROM_PHOTO : fromWords(o.wish ?? '');
  const caption = o.photo && o.caption ? ` This person: ${o.caption.replace(/["\n\r]/g, ' ').slice(0, 200)}.` : '';
  const cut = t.unisex ? t.cut.mix : t.cut[o.lean];
  const prop = t.playful ? ` Playful touch: ${f.prop}.` : '';
  // round 2 (client 2026-12-08): the nuance must be BOLD, readable at phone size — never a plain outfit with a timid hint
  const design =
    `Design, unique yet attractive, the nuance bold: ${t.design}; in this planet's world (${f.motif}; ${f.materials}).${prop} ` +
    `SIGNATURE, big and readable even as a small phone thumbnail: ${t.signature}. ${cut}`;
  // round 2: the person (and the caption) right after the rules, so the cap can never cut the likeness; then the design,
  // the palette, the art and the avoid line
  const prompt = [RULES, background(key), who + caption, design, palette.line, STYLE, AVOID].join(' ');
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
