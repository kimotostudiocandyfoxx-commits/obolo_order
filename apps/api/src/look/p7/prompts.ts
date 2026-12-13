import type { P7Angle, P7Face } from '@obolo/shared';

/**
 * Persona v7's painting words (client 2026-12-13), from the approved lab (design/style-ac/persona-system/concepts7/tools/
 * build.py: canon + swap_prompt7 for the hooded bodies; concepts8/tools/mask9.py: the face items painted in). The person
 * is described only by the photo's short illustrator caption (hair, glasses, facial hair) — never anything else.
 */
export const P7_HEAD_MODEL = 'openai:gpt-image@2.5-sunburst';
export const P7_SWAP_MODEL = 'bytedance:seedream@5.0-pro';
export const P7_STYLE =
  'the painterly animated feature-film touch of the reference: visible brush strokes, simplified bold shapes, minimal line art, warm golden light against cool blue-violet shadows';
const ANGLE: Record<P7Angle, string> = {
  r: "turned about 30 degrees toward the viewer's RIGHT (a three-quarter view: the face's left cheek is the far side), eyes looking at the viewer",
  l: "turned about 30 degrees toward the viewer's LEFT (a three-quarter view: the face's right cheek is the far side), eyes looking at the viewer",
  f: 'facing the viewer straight on',
};

/** a kept head covering, read from the caption (the member keeps it: hijab under the hood, a turban with the hood back) */
export function p7CoverOf(caption: string): 'hijab' | 'turban' | null {
  if (/\b(hijab|headscarf|head scarf|khimar)\b/i.test(caption)) return 'hijab';
  if (/\b(turban|dastar|pagri)\b/i.test(caption)) return 'turban';
  return null;
}
const COVER_HOOD = {
  hijab: 'HEAD COVERING (keep it): the hijab is worn UNDER the hood — the hijab fabric frames the face and covers the hair and neck completely; no hair shows.',
  turban: 'HEAD COVERING (keep it): the turban stays on; the hood sits pushed back around and behind the turban, which shows clearly inside the hood opening. Keep any beard.',
} as const;

const who = (caption: string) => (caption ? ` The person: ${caption}.` : '');

/** the member's painted head at one angle (GPT, from the photo; the first reference = the style only) */
export function p7HeadPrompt(angle: P7Angle, caption: string): string {
  const cover = p7CoverOf(caption);
  return (
    `Paint a portrait of the person in the SECOND picture (a photo), ${ANGLE[angle]}, from the top of the head down to the chest so their FULL hair length and volume (and any beard) shows, calm, plain softly lit dark background, in ${P7_STYLE}. ` +
    `The FIRST picture is only the STYLE reference — do NOT copy its face, hood or clothes.${who(caption)} ${cover === 'hijab' ? 'Keep the hijab exactly (same colour, covering all hair and the neck). ' : cover === 'turban' ? 'Keep the turban exactly (same colour and shape). ' : ''}` +
    'Likeness is the most important thing: their exact face shape, eye shape, nose, mouth, jaw, age, skin tone (exactly as dark or as fair as in the photo, with any freckles, patches or marks kept) and hairstyle must be clearly recognisable; do not make them younger, slimmer, lighter-skinned or prettier, no generic anime face. One person only.'
  );
}

/** the swap on a hooded body's head crop (refs: the crop, the photo, the painted head at the body's angle) */
export function p7SwapPrompt(angle: P7Angle, caption: string): string {
  const cover = p7CoverOf(caption);
  return (
    'Edit the FIRST picture, a crop of a finished character painting. Paint the face, hair and any beard of the real person below into it; the template face must disappear completely. ' +
    `The SECOND picture is a photo of that person, and the LAST picture is that same person already painted in this style, ${ANGLE[angle]} — match its face, skin tone and angle.${who(caption)} ` +
    'Their exact face shape, eye shape, nose, mouth, jaw, age and skin tone (exactly as dark or as fair as in the photo, with every freckle, patch, mark, wrinkle and any makeup kept) must be clearly recognisable; do not make them younger, lighter or prettier, no generic anime face. ' +
    (cover ? `${COVER_HOOD[cover]} ` : '') +
    'HAIR, true to its real length and texture: short hair stays inside the hood opening framing the face; LONG hair (straight, wavy, curly, braids, dreadlocks) comes out of the hood opening and falls naturally FORWARD over the front of the shoulders and down the chest (hair longer than the chest disappears naturally inside the front of the cloak), never cut off abruptly, never crossing the hood rim at the sides or top; very voluminous hair (an afro) is gently compressed inside the hood with its volume filling the opening; a ponytail or bun stays inside the hood; any beard keeps its full length over the chest. No stray strands of another colour. ' +
    'Keep the HOOD exactly (shape, rim, lining, shadow) and every part of the outfit not covered by hair unchanged. ' +
    `Keep the head angle, tilt, size and position and the light direction, and paint in ${P7_STYLE} — simplified painted planes on the face, not a realistic photographic face — one seamless painting.`
  );
}

const ITEM_COMMON =
  'Edit this picture, a close crop of a finished painted character. Keep EVERYTHING else exactly as it is: the same person, face shape, skin tone, hair, hood, clothing, pose, background and the same bold painterly brush strokes. ' +
  'Do NOT add a hood, hat or headwear that is not already there. Paint the item ON the face as part of the same painting, in the SAME painterly brush touch as the hood and clothes: visible bold brush strokes on the item surface, painted not glossy, no smooth plastic or 3D-render look, the same light: ' +
  'it wraps the 3D shape of the face, takes the scene light with a highlight on the lit side, casts a soft shadow onto the skin, and sits UNDER any hood edge and in front of / behind hair strands naturally. It must not look pasted on. A stylish, respectful festival / theatre piece, not a sacred object. No text, no logo. ';

/** a face item painted into the finished persona's head crop (Seedream pro, the crop as the only reference) */
export const p7FacePrompt = (f: P7Face): string => `${ITEM_COMMON}The item: ${f.item}`;
