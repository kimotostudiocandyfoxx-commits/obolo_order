import type { ChatPoseLevel, ChatPoseStyle } from '@obolo/shared';

/**
 * client 2026-12-13 — the chat's 演出 styles: a member's pose for a line (the lab's prompts, design/style-ac-chatstyle2-*
 * queues), painted from their own look (the first reference). Their outfit is never described here — it is the look's.
 * Painted on flat pure green so the figure is cut by the green key (look/mv-poses.ts greenKeyCut).
 */
const KEEP =
  'The reference picture is this exact character: keep the same face, age, gender presentation, skin tone, hair style and colour, and exactly the same outfit and colours so they are clearly recognisable as the same person. Change ONLY the pose, the expression and the camera framing. ';

/**
 * client 2026-12-13 (pose rules): nothing in the hands — a held prop is where the hands fail; a signature item may be worn
 * (on the belt, on the back) or float near them, never held. Simple, clean hands.
 */
const HANDS =
  'BOTH HANDS ARE EMPTY: the character holds nothing at all (no weapon, no microphone, no wand, no staff, no phone, no cup, no item of any kind). If the reference shows a signature item, it may be worn (hanging on the belt, strapped on the back) or float in the air near them, but never in a hand. Hands are simple and anatomically clean: five fingers each, natural proportions, clear open or relaxed shapes, no tangled or overlapping fingers. ';

const TOUCH: Record<ChatPoseStyle, string> = {
  divine:
    'Painterly animated feature film look (like a moving oil/gouache painting: thick, clearly visible painterly brush strokes and canvas texture across the whole figure, not a smooth digital render, simplified bold shapes, minimal line art, rich painterly colour). ',
  manga:
    'Bold BATTLE MANGA illustration style: thick confident black ink outlines with strong line weight variation, heavy dramatic black shadows (high-contrast chiaroscuro), cross-hatching and screentone dot shading, sharp angular folds in the clothes, intense manga eyes, a hand-inked graphic look like a legendary 1990s–2000s battle manga cover in full colour (flat vivid colours under the inks), NOT painterly, NOT soft, NOT 3D. ',
};

const POSE: Record<ChatPoseLevel, string> = {
  1: 'POSE (signature stand, everyday talk — already absurdly stylish): a bizarre, iconic, ultra-stylised fashion-magazine stand in the spirit of legendary manga posing — the whole body twisted into a strong S-curve, hips thrust to one side, shoulders turned the other way, head tilted back looking down the nose at the viewer, one open hand raised beside the face (fingers together, not covering the eyes), the other arm bent behind the head with the elbow high, one leg crossed in front of the other on tiptoe, clothes and hair swept by a wind, a cool, superior, faintly smug expression, mouth slightly open as if speaking. Strange, elegant and unforgettable. ',
  2: 'POSE (dramatic reaction, excitement and laughter): an EXTREME gravity-defying manga stand — the torso twisted almost 180 degrees, back deeply arched, one arm pointing straight at the viewer with a foreshortened index finger very close to the camera, the other hand flared open behind the head, one knee lifted high, clothes and hair exploding upward, eyes wide, a huge laughing shout. Absurdly grand and funny in its seriousness. ',
  3: "POSE (ultimate special move, climax cut-in): lunging hard toward the camera with EXTREME foreshortening — one open palm (five clean fingers, nothing in it) thrust toward the lens, unleashing a blazing burst of energy in the character's main colour, the other arm pulled far back, feet planted wide, the outfit and hair blasted outward, teeth bared shouting the name of the move, eyes blazing, an aura erupting around the whole body. ",
};

/**
 * client 2026-12-13: dignified framing — a low camera at most at knee height looking slightly up, never from below the
 * clothes (no view up a skirt or a dress, the hem stays closed); the lab's worm's-eye divine L1 broke this
 */
const MODEST =
  'Dignified, modest framing: the camera is never below knee height and never looks up under a skirt, dress or coat; hems hang closed and nothing under the clothing is visible. ';
const CAMERA: Record<ChatPoseStyle, string> = {
  divine: 'Slightly low heroic camera at knee height looking a little up, mild wide-angle lens, movie-poster heroics. Warm rim light from behind, neutral key light on the front so the outfit keeps its own colours. ',
  manga: 'Slightly low camera at knee height looking a little up, mild wide-angle lens, strong perspective, battle-manga cover composition, hard rim light. ',
};

const END =
  'Full body from head to feet inside the frame with a small margin, the face clearly visible. One person only. ISOLATED character on a perfectly flat, plain, pure bright green (#00ff00) background with nothing else: no scenery, no floor, no cast shadow, no glow on the background, no green anywhere on the character, no text, no speech bubbles, no sound-effect letters. Safe for children.';

export function chatPosePrompt(style: ChatPoseStyle, level: ChatPoseLevel): string {
  return KEEP + TOUCH[style] + POSE[level] + HANDS + CAMERA[style] + MODEST + END;
}
