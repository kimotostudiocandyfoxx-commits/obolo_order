/** words for the ears of each animal id (same table as the figure prompt, shortened for a head-only picture) */
const EARS: Record<string, string> = {
  dog: 'brown floppy dog ears', cat: 'pointed upright cat ears', bear: 'small round brown bear ears', rabbit: 'long upright white rabbit ears',
  sheep: 'small curly ram horns beside white sheep ears', wolf: 'pointed grey wolf ears', deer: 'large soft leaf-shaped fawn deer ears with pink insides',
  tiger: 'small round orange tiger ears', fox: 'pointed orange fox ears', squirrel: 'small red squirrel ears with tufts',
};
export const earsOf = (id: string): string => EARS[id] ?? `${id.replace(/-/g, ' ')} ears`;
const acc = (earsId: string) => `the SAME round dark sunglasses with a thin gold rim, lenses covering both eyes (the thin gold arms run back along the temples), and the SAME ${earsOf(earsId)}: EXACTLY TWO ears, one on the LEFT and one on the RIGHT side of the head, the same size, symmetrical, each where that animal's ear really grows (floppy ears hang beside the head, upright ears stand at the top corners, never in the middle); NOTHING in the middle of the top of the head, the forehead or the hairline: no third ear, no tuft, no extra ear shape (same places, size and colour as the reference)`;

/** long hair, braids and ponytails keep their FULL length (the old "picture ends at the neck" wording cut them at the chin, stage 3B round 3) */
export const ORTHO =
  'Orthographic turnaround reference for a 3D modeller: exactly one head with its hair, centred with a margin, camera level at the middle of the head, no perspective, even flat light, no shadow, NO text, on a plain flat pure white background. ' +
  'Below the head there is only the short bare neck and the HAIR: long hair, braids or ponytails keep their FULL length exactly as in the reference and hang down in front of and behind the shoulders to the chest or waist; the picture is tall enough for the lowest hair. ' +
  'NO robe, NO hood, NO collar, NO shoulders, NO body and NO clothing of any kind (a hijab or turban is not clothing and stays).';

const fixed = (fix: string) => (fix ? ' IMPORTANT, fix this from the last try: ' + fix : '');

/** the head-only FRONT view from the figure's head crop (the figure is already a stylised chibi: no photo is involved here) */
export const frontPrompt = (earsId: string, fix = ''): string =>
  `The reference picture is the upper part of a finished chibi character (a person in a red hooded robe). Draw ONLY this character's HEAD as a clean FRONT view for a 3D modeller: exactly the same face, skin tone (deep and dark skin stays as deep and dark), hair style, hair length, parting and hair colour, and any turban or hijab exactly as it is, with ${acc(earsId)}, and the same gentle small closed smile. ` +
  'NO hood, NO robe, NO collar, NO shoulders, NO body: only the head with its hair and a short bare neck. Long hair, braids or ponytails keep their FULL length and hang down with NOTHING behind them: no top, no shirt, no dark fabric. ' +
  `Keep the soft hand-painted storybook gouache style of the reference (visible brush strokes, matte colours, clean brown outlines), NOT a 3D render. Seen exactly from the FRONT. ${ORTHO}${fixed(fix)}`;

export const sidePrompt = (earsId: string, side: 'left' | 'back', fix = ''): string =>
  `The FIRST reference picture is the finished FRONT view of this exact chibi head; the SECOND is the upper part of the same character (use it for the hair at the side and back). Draw the SAME chibi head (identical face, skin, hair style, hair length and colour, painted style) with ${acc(earsId)}, ${
    side === 'left' ? 'rotated exactly 90 degrees: the LEFT side in full SIDE PROFILE, the nose pointing to the LEFT edge of the picture' : 'seen exactly from directly BEHIND (the back of the head, the hair, the ears from behind, the back of the short neck; NO face visible)'
  }. ${ORTHO}${fixed(fix)}`;

export const FRONT_Q = (earsId: string): string =>
  `Picture A is a finished chibi character with round dark sunglasses and ${earsOf(earsId)}; picture B should be ONLY the head of the same character. Check B strictly. Fields: "oneHead" (exactly one head, true/false), "clothes" (B shows robe, hood, collar, shoulders or any clothing below the neck, true/false), "glasses" (round dark sunglasses fully cover both eyes, true/false), "ears" (${earsOf(earsId)} are on the head, true/false), "earCount" (how many animal ears you can count on the head, an integer: exactly 2 is right, a third ear or ear-shaped tuft in the middle counts; tiny antler nubs, horns and curls are NOT ears), "same" (B is clearly the same character as A, true/false), "why" (one short sentence).`;

export const VIEWS_Q = (earsId: string): string =>
  `Pictures F, L and K are the front, left-side and back views of ONE chibi head for a 3D turnaround (round dark sunglasses, ${earsOf(earsId)}). Fields: "leftOk" (L is a true side profile with the nose pointing to the LEFT edge, true/false), "backOk" (K shows the back of the head with no face, true/false), "sameHair" (hair colour and style match across all three, true/false), "ears" (the ears are in all three views and the same, true/false), "earCount" (ears counted on the FRONT view F as an integer, 2 is right), "glasses" (the sunglasses are visible on F and L, true/false), "clothes" (any view shows clothing or shoulders, true/false), "why" (one short sentence).`;
