/**
 * Client 2026-12-12 (AC art, step 3): a member's AC persona — their look painted as one of the 8 approved heroic
 * personas in the AC world touch (design/style-ac/LOOK_AC.md ②, the ad film's people-free location frames as the style
 * references), one palm up and empty, nothing held in the hands, on flat grey (cut out after). References: 1 = the
 * member's look (the person), 2–3 = the style frames; the flying pose adds the standing persona as the 4th (the same
 * outfit). Shared persona outfits: @obolo/shared AC_PERSONA_TYPES.
 */

/** LOOK_AC ② verbatim (characters / model sheets) */
export const LOOK_AC_CHARACTER =
  'Painterly animated feature film look, exactly like the style reference frames: a moving oil/gouache painting with clearly visible brush strokes and canvas texture, simplified bold shapes, minimal line art, rich warm-cool painterly colour, warm golden key light with soft bounce. Clearly an illustration, never a photograph.';

const REFS =
  'The FIRST reference picture is the person: keep this exact person — their face, age, gender presentation, skin tone, hair style and hair colour — so they are clearly recognisable as the same person; never younger, older or another gender. The SECOND and THIRD reference pictures are ONLY for the painting style (brushwork, canvas texture, colour, light) — never copy their places, buildings or anything in them. ';
/** no photo (the look described in words): the two references are the style only */
const REFS_STYLE_ONLY =
  'The FIRST and SECOND reference pictures are ONLY for the painting style (brushwork, canvas texture, colour, light) — never copy their places, buildings or anything in them. ';

const HAND_RULE =
  'HAND RULE (most important): the character\'s LEFT hand (it appears on the RIGHT side of the picture) is held out to the side and slightly forward at about waist-to-chest height, elbow gently bent, the OPEN PALM FACING STRAIGHT UP like presenting something, fingers relaxed and together, the whole palm clearly visible, well away from the body, the face and the outfit — never covered, never cropped. The palm is EMPTY: nothing held, nothing floating above it, no glow, no object (an item is added later). The OTHER hand (right) is EMPTY too and rests naturally (at the side, on the hip or on a belt strap) — the character holds NOTHING in either hand: no staff, no weapon, no book, no flask, no instrument; anything they carry is worn, on the belt or slung across the back. Both hands simple and clean with five natural fingers. ';

const FRAME =
  'Full-body figure from head to feet, the whole figure inside the frame with a small empty margin. Camera: a slightly low heroic angle (about hip height looking a little up), dignified and tasteful, never looking up under clothing. One person only. ';
const GREY = 'Plain flat light-grey background (#C8C8C8), nothing else in the picture, no floor, no cast shadow, no scenery.';
const END = ' No text, no labels, no letters, no numbers, no logos.';

/**
 * a persona pose. `background`: the words of the flat background (the gacha's key colour: keyedBackground); missing: flat
 * light grey (the persona pipeline's cut-out). `who`: the person — `photo` (the first reference), else the member's own
 * words for their look (`wish`, the gacha without a photo).
 */
export function acPersonaPrompt(outfit: string, pose: 'stand' | 'fly', o: { background?: string; wish?: string } = {}): string {
  const body =
    pose === 'stand'
      ? 'POSE: standing tall and confident, a heroic but relaxed stance. '
      : 'POSE: the person is FLYING through the air by magic toward the RIGHT side of the picture, body gently diagonal, feet off any ground; the cape, coat, robe and hair stream BEHIND to the LEFT side of the picture (never past the open hand on the right), graceful and heroic, not comical. The FOURTH reference picture is this same character standing: the same person and EXACTLY the same outfit, colours and worn items. ';
  const who = o.wish ? REFS_STYLE_ONLY + `The person: ${o.wish.trim()} — ` : REFS;
  return who + LOOK_AC_CHARACTER + ` The person as a heroic character, wearing ${outfit}. ` + body + HAND_RULE + FRAME + (o.background ? `On ${o.background}.` : GREY) + END;
}
