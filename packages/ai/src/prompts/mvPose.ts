import type { MvPose } from '@obolo/shared';

/**
 * M-R398 (client 2026-12-02): one pose picture of a member's persona for the Saturn MV, on Seedream 5.0 Flash — the
 * sample prompts of design/mv-art-queue.json (mvs16/cut-user-*, mvs16/inv-*) with the sample character's description
 * replaced by "the character of the FIRST reference picture" (their look decided on day 2). The references: the look
 * first, the style example (a Sushimon roll-call frame, apps/api/assets/mv-pose-style.jpg) last. The rules the
 * production notes require: eye-level camera, margins so nothing is cut at the edge, bare hands, no light or sparkles
 * around the body, a perfectly flat #00FF00 background (cut out by the green key, apps/api/src/look/mv-poses.ts).
 */
export const MV_POSE_WORDS: Record<MvPose, string> = {
  dance: 'dancing a silly fun move, one arm pointing up, knees bent, laughing',
  jump: 'LEAPING toward the camera with both arms up, shouting with joy, clothes flying',
  run: 'running toward the camera with a surprised laugh, one arm stretched forward as if being pulled',
  smile: 'standing facing the camera with a big happy smile, relaxed natural standing pose (like a character standee)',
  surprised: 'facing the camera, frozen in over-the-top SHOCK: mouth wide open, hands raised, sweat drops',
  wave: 'seen from the side and slightly behind, waving goodbye with one hand raised, a gentle emotional smile',
  // client 2026-12-04: it came out sitting cross-legged — a standing cheer
  cheer: 'STANDING upright on both feet (not sitting, not kneeling, not crouching), both fists raised high above the head, cheering loudly with a wide open smile',
  // client 2026-12-04: Mercury's song player puts them at a turntable on their ship (the turntable is drawn by the app)
  dj: 'performing as a DJ, standing facing the camera, one hand reaching forward and down at waist height as if scratching a record on a turntable in front of them (do NOT draw the turntable or any table), the other hand raised high in the air, big headphones around the neck, a happy excited face',
};

export function mvPosePrompt(pose: MvPose): string {
  return [
    'Japanese anime feature-film style (premium theatrical anime, exactly like the STYLE reference picture): soft clean line art, luminous light, rich emotional colour gradients. Lively, over-the-top facial expression full of energy. Vertical 9:16 frame. No text, no letters, no numbers, no logo, no watermark, no border.',
    '(The LAST reference picture is only the STYLE example - never copy its character.)',
    'CHARACTER CUT-OUT for compositing: EXACTLY ONE character, full body, centred, on a perfectly FLAT PURE GREEN (#00FF00) background - no floor, no shadow, no scenery, no effects, no other objects.',
    'The character keeps EXACTLY the look of the FIRST reference picture (the same face, hair, body, outfit, colours and accessories) as an anime character, drawn in the anime film style of the STYLE reference.',
    // client 2026-12-04 (the cheap model simplified the clothes): the outfit exactly as in the look
    'OUTFIT RULE: the clothes are copied EXACTLY from the FIRST reference picture - the same garments with the same shape, length, layers, hood, trim, patterns and colours. Do not simplify, shorten, restyle or replace any garment (a cloak stays a cloak, a cape stays a cape with its trim). Only the pose changes.',
    `Pose: ${MV_POSE_WORDS[pose]}.`,
    'CAMERA: straight-on, eye-level, normal lens, NO low angle, NO high angle, NO fisheye, NO perspective distortion - the body proportions look natural, like a clean character sheet pose, because the background picture gives the camera angle later.',
    'FRAMING RULE (most important): the WHOLE character is inside the picture with a wide empty margin of flat background on every side (at least 10% of the picture width on the left and right, and above the head and below the feet). Nothing touches or crosses the picture edge: both hands with all fingers, both feet, the hair, tails, tentacles and anything the character holds are fully visible. If a pose would not fit, make the character smaller - never crop it.',
    'BARE HANDS: natural skin-coloured hands, NO gloves (unless the character of the first reference has no human hands). No sparkles, no light effects, no glow.',
    // client 2026-12-04 (the cheap model drew a thin white sticker outline): the edge goes straight onto the green
    'EDGE RULE: NO white outline, NO sticker border, NO halo, NO rim light and NO light-coloured edge around the character - the character\'s own colours and dark line art meet the flat green background directly.',
  ].join(' ');
}
