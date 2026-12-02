import { gachaArchetype, gachaColour, gachaKey, OMAKASE, type GachaKeyName } from '@obolo/shared';
import { GACHA_COSTUMES } from './lookGachaCostumes';

/**
 * Client 2026-12-01: one look of the own-look planet gacha (shared lookGacha.ts) on Seedream 5.0 Flash, from the photo
 * (or, when no photo may be used, from the look said in words).
 *
 * The prototype's prompt (scripts/look-lab/flash-queue.mjs, variant `soft` = 「命令文A」) was about 3,400 characters and the
 * painter keeps only the first 3,000 — the rules at its end were cut off. Here the RULES COME FIRST (nothing sexual or
 * revealing, no text / logos, no copying existing characters, full body head to toe with space above and below), then
 * the likeness (the person's own age, facial hair and build), the art direction of 命令文A in short (semi-real ~6 heads,
 * softly painted skin with no pores, gentle cel-like face shading, an anime-film finish), the archetype's costume with
 * the colour slot, and the flat key background (M-R370) — the whole well under LOOK_GACHA_PROMPT_MAX.
 */
// client 2026-12-02: 2600 (the background words grew, for a clean cut-out); still well under the painter's 3,000
export const LOOK_GACHA_PROMPT_MAX = 2600;

const RULES =
  'Rules first: nothing sexual or revealing (a fully covered, modest costume); no text, letters, numbers, logo or watermark (signs and labels blank); ' +
  'an original design that never copies a character, costume or logo from an existing anime, game, film or brand; nothing scary or gory, no blood, no weapons (props are magical or everyday). ' +
  'ONE character in a FULL-BODY shot: from the top of the head (and anything above it) to the soles of the shoes, small in the frame with clear empty background above the head and below the feet (about three quarters of the height), centred, facing the viewer.';

const FROM_PHOTO =
  'Draw — never photograph — the person in the attached photo so friends know them at once: face shape, eyes, nose, mouth, brows, hairline, hair colour and style, skin tone, ' +
  'and their OWN age, facial hair and build (a teenager stays a teenager, an adult an adult). Not their clothes or background: they wear the costume below.';
const fromWords = (wish: string) =>
  `Draw an original person as they describe themselves: "${wish.replace(/["\n\r]/g, ' ').trim().slice(0, 120)}" — their own age, facial hair and build as described (otherwise a friendly young person).`;

/** 命令文A (the flash tuning's `soft` variant), in short */
const STYLE =
  'Style: a semi-realistic illustration tuned slightly toward anime, about 6 heads tall, only lightly deformed (never chibi); slightly larger, gently stylised anime eyes with soft highlights; ' +
  'smooth, softly painted skin with NO pores and NO skin texture, gentle cel-like shading on the face (a few soft, clean shadow shapes, a light blush), an anime-film finish; clean, delicate outlines; ' +
  'warm key light, a soft cool rim light. A painted illustration, never a photo or a 3D render; flattering, with comic timing (an expressive face that sells the joke) and a characterful dynamic pose.';

const KEY_WORDS: Record<GachaKeyName, string> = {
  green: 'pure chroma-key green (#00FF00)',
  magenta: 'pure magenta (#FF00FF)',
  blue: 'pure chroma-key blue (#0000FF)',
  red: 'pure red (#FF0000)',
  cyan: 'pure cyan (#00FFFF)',
};
// client 2026-12-02 (「背景エフェクトやグラデーションがかかっていると、切り抜きが雑」): the background straight after the rules
// (the painter weighs the start most), as a sticker on a flat sheet, every effect kept inside the character's outline
const background = (key: GachaKeyName) =>
  `Background: perfectly flat solid ${KEY_WORDS[key]}, one even colour edge to edge and in every gap; no gradient, glow, aura, sparkles, particles, smoke, floor or shadow around the character (magic only inside the props); nothing on the character is that colour.`;

export interface LookGachaPromptInput {
  /** the archetype (shared GACHA_PLANETS) */
  archetype: string;
  /** the favourite colour (shared GACHA_PALETTE; 'omakase': the archetype's own) */
  colour: string;
  /** painted from the attached photo; otherwise from `wish` */
  photo: boolean;
  wish?: string;
  /** the key colour (default: gachaKey for the archetype and the colour) */
  key?: GachaKeyName;
}

/** the prompt of one gacha look, and the key it is painted on */
export function lookGachaPrompt(o: LookGachaPromptInput): { prompt: string; key: GachaKeyName } {
  const a = gachaArchetype(o.archetype);
  const c = GACHA_COSTUMES[o.archetype];
  if (!a || !c) throw new Error(`unknown archetype ${o.archetype}`);
  const col = gachaColour(o.colour);
  const key = o.key ?? gachaKey(a, o.colour);
  const main = !col || col.id === OMAKASE || !col.words ? `its own colours (${c.own})` : `${col.words} (${col.hex})`;
  const colour = `The main colour is ${main}: the costume's main colour and the props in it${c.accents ? `, with its own accents (${c.accents})` : ''}; skin, hair and eyes stay natural.`;
  const who = o.photo ? FROM_PHOTO : fromWords(o.wish ?? '');
  const prompt = [RULES, background(key), who, STYLE, `The character: ${c.costume}`, colour].join(' ');
  return { prompt, key };
}
