/** words for the ears of each animal id; an id without an entry falls back to its own name */
const EARS: Record<string, string> = {
  dog: 'a brown dog (floppy puppy ears)',
  cat: 'a cat (pointed upright ears)',
  bear: 'a brown bear (small round ears)',
  rabbit: 'a white rabbit (long upright ears)',
  sheep: 'a white sheep (small curly ram horns beside the ears, plus sheep ears)',
  wolf: 'a grey wolf (pointed ears)',
  deer: 'a fawn deer (large soft leaf-shaped ears with pink insides, tiny antler nubs optional)',
  tiger: 'a tiger (small round ears, orange with a darker rim)',
  fox: 'an orange fox (pointed ears)',
  squirrel: 'a red squirrel (small ears with tufts)',
};
export const earsWords = (id: string): string => EARS[id] ?? `a ${id.replace(/-/g, ' ')}`;

/** the sunglasses + ears clause (the same words as the lab method B, scripts/chibi2d/make-glasses.mjs) */
export const accessoryWords = (earsId: string): string =>
  `round dark sunglasses with a thin gold rim (a secret-society emblem) worn on the eyes: the lenses must fully cover both eyes, and the ears of ${earsWords(earsId)}: EXACTLY TWO ears, one on the LEFT side and one on the RIGHT side of the head, the same size and shape, symmetrical, each sitting where that animal's ear really grows (floppy ears hang down beside the head; upright ears stand up at the top corners of the head, never in the middle). NOTHING stands in the middle of the top of the head, the forehead or the hairline: no third ear, no tuft, no horn, no extra ear shape (animal ears only, no animal nose or whiskers)`;

/**
 * DIRECT: the member's photo (first reference) + the approved robe chibi (second reference) -> the finished figure in ONE picture.
 * Same model, same robe words as method B; only the first reference is a photo, so the head has to be redrawn as a chibi from it.
 */
export function directPrompt(earsId: string, fix = ''): string {
  return (
    'Draw ONE cute full-body chibi character, standing perfectly UPRIGHT and STRICTLY FRONTAL: facing the camera head-on, the head, shoulders, hips and feet all square to the viewer (NO three-quarter turn, NO head tilt, NO lean, NO contrapposto), left and right sides symmetrical, on a plain white background. ' +
    'The FIRST reference picture is a photo of the person this character must be. Redraw that person\'s HEAD as a cute chibi head (round soft head, big friendly eyes, small simple nose, ' +
    'ONE fixed gentle expression: a small closed smile) painted in the same soft storybook style, keeping them clearly recognisable: the same face shape, age, skin tone ' +
    '(deep and dark skin stays exactly as deep and dark, fair skin stays fair), eyebrows, freckles, beard or moustache, and EXACTLY the same hair style, hair length, parting and hair colour; ' +
    'a hijab or turban stays exactly as in the photo (same colour and wrap); any hat, cap or beanie is NOT drawn (the hair under it is shown); real glasses in the photo are replaced by the sunglasses below. ' +
    'The figure wears ' + accessoryWords(earsId) + '. The sunglasses are painted in the same soft storybook style; the two ears sit naturally on the hair or head, one each side, and the hair between them is just hair. ' +
    'The BODY, OUTFIT and PAINTING follow the SECOND reference picture: the same deep red hooded robe with the cream patterned trim and the small ' +
    'blue round clasp with two tassels at the collar, dark trousers, small brown boots, the same soft painted storybook style with a thin warm brown ' +
    'ink outline. Proportions: about 4.3 heads tall in total (the head is about a quarter of the whole height; longer legs and body than the ' +
    'second reference), arms relaxed at the sides with small mitten-like hands, feet together. NO wings, NO balloons, NO props, ' +
    'NO hat, NO text, NO ground shadow, NO frame, never a photograph or a 3D render. The whole figure fits inside the picture with a small margin.' + fix
  );
}

/**
 * The critic WITHOUT the photo: it sees only the finished picture, so the photo goes to the generator and nowhere else.
 * (The lab runner uses a second critic with the photo to measure likeness; production never sends the photo twice.)
 */
export const CRITIC_NO_PHOTO =
  'Check this picture strictly. Answer ONE JSON object: {"oneFigure": true if it shows exactly one full standing figure from head to boots, ' +
  '"glassesOnEyes": true if round dark sunglasses fully cover both eyes, "ears": true if animal ears are on the head, "earCount": the number of animal ears you can count on the head as an integer (a normal head has exactly 2, one on each side; a third ear or ear-shaped tuft in the middle of the head counts; tiny antler nubs, horns and curls are NOT ears and are not counted), ' +
  '"robe": true if the figure wears a red hooded robe with cream trim, "extras": true if there are wings, props, hats, text or a second character, ' +
  '"photoreal": true if the face looks like a photograph or a 3D render instead of a painted chibi, "why": a short reason}. ONE JSON object only.';

export const CRITIC_WITH_PHOTO = (earsWordsText: string): string =>
  `Picture A is a photo of a person; picture B is a painted chibi that should be the SAME person wearing round sunglasses and ${earsWordsText} ears. Check B strictly. Answer ONE JSON object: ` +
  '{"sameHair": hair colour, style and length match A (ignore hats) true/false, "sameSkin": skin tone matches A true/false, "facial": beard / moustache / freckles / hijab / turban match A true/false, ' +
  '"likeness": 0-10, "glassesOnEyes": round dark sunglasses fully cover both eyes true/false, "ears": animal ears on the head true/false, "earCount": the number of animal ears you can count as an integer (2 is right; tiny antler nubs, horns and curls are NOT ears), ' +
  '"robe": red hooded robe with cream trim true/false, "oneFigure": exactly one full standing figure true/false, "extras": wings, props, hat, text true/false, "why": a short reason}. ONE JSON object only.';
