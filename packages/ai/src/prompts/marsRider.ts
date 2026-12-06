/**
 * Client 2026-12-06 (火星を GPT-Image-2.5 Sunburst で一から): a member's Mars rider — THEM (their look's standee as the one
 * reference: never the chibi) drawn near-realistic in a polished semi-realistic illustration, their own outfit kept,
 * standing on a THIN semi-transparent circular disc with a crisp glowing rim in their member colour, the camera clearly
 * from below (the home's low angle), on plain light grey (cut afterwards; the rim is kept from the painting). The same
 * words as the residents' riders (scripts/planet-home/mars4-queue.py RIDER).
 */
export const MARS_RIDER_COLOUR_WORDS: Record<string, string> = {
  red: 'bright strawberry red',
  orange: 'warm tangerine orange',
  yellow: 'sunny lemon yellow',
  green: 'fresh leaf green',
  sky: 'clear sky blue',
  blue: 'deep royal blue',
  purple: 'rich violet purple',
  pink: 'soft candy pink',
  white: 'pure snowy white',
  black: 'obsidian black with cool silver-white edge light',
};

/** client 2026-12-06 (mars5): the first riders read almost straight-on — a worm's-eye camera, clearly from below */
export const MARS_RIDER_LOW_CAMERA =
  "a dramatic WORM'S-EYE VIEW: the camera is BELOW the disc, looking steeply UP at the performer (about 30-40 " +
  'degrees upward). We see the UNDERSIDE of the disc as a glowing ellipse seen from beneath (its bottom face, not ' +
  'its top), strong upward perspective and foreshortening: the boots and legs large and close, the head smaller and ' +
  'higher, the figure TOWERING heroically against the sky, three-quarter view.';

const STYLE =
  'Polished semi-realistic anime key-art illustration, high-end anime film / game cinematic quality, rich painterly ' +
  'lighting, intricate detail, NOT photoreal, NOT a 3D render. No text, no letters, no logos, no watermark, no UI.';

/** the rider of a member in a colour (a MARS_COLOURS id) */
export function marsRiderPrompt(colour: string): string {
  const c = MARS_RIDER_COLOUR_WORDS[colour] ?? MARS_RIDER_COLOUR_WORDS.red;
  return (
    'Draw THE CHARACTER from the reference picture as a stylish performer standing confidently on a THIN, SMART, ' +
    'SEMI-TRANSPARENT CIRCULAR DISC that floats in the air: a slim glass disc only a few centimetres thick with a ' +
    `CRISP, BRIGHT, GLOWING ${c} RIM (a clear unbroken glowing ellipse) and a faint ${c} glow inside and underneath, ` +
    'minimal and elegant, NOT a big saucer. A NEAR-REALISTIC ADULT (about 7-8 heads tall, tall and slim, NOT chibi). ' +
    "Keep the character's identity exactly: the same face, hood, ears, sunglasses, hair, AND their OWN OUTFIT and its " +
    'colours from the reference (do not turn it into a generic suit); add only small near-future touches (thin glowing ' +
    `seams in ${c}). One arm raised, a cool stage pose. CAMERA: ` +
    MARS_RIDER_LOW_CAMERA +
    ' Full body and the whole disc in frame, centred, empty margin all around. Plain flat ' +
    'light-grey background (#C8C8C8), nothing else in the picture, no shadow on the background. ' +
    STYLE
  );
}
