/**
 * The per-user 3D head's painting words (design/spec/user-head-pipeline.md §2 steps 2-3; e2e test 2026-12-19,
 * scripts/head3d/e2e.mjs, 15 fictional people). The source is ALWAYS the member's painted head (never the photo).
 * One fixed gentle face (§0: 3D shows no expressions); hats off, hijab / turban kept (owner OK 2026-12-19).
 */
const ORTHO =
  'Orthographic turnaround reference for a 3D modeller: exactly one head, centred with a margin, camera level, no perspective, even flat light, no shadow, NO text, on a plain flat pure white background. The picture ends at the bottom of the short neck: NO t-shirt, NO shoulders, NO clothing of any kind below the neck (a hijab or head covering is not clothing and stays).';
const HAT_RULE =
  'If the person wears a hat, cap, beanie or any other non-religious headwear, draw them WITHOUT it, with natural hair of the same colour and style; if they wear a hijab, turban or other religious head covering, KEEP it exactly (same colour and wrap).';
const fix = (extra: string) => (extra ? ` IMPORTANT, fix this from the last try: ${extra}` : '');

/** refs: [the member's painted head, the chibi style picture] */
export function head3dFrontPrompt(extra = ''): string {
  return (
    'Draw a cute super-deformed CHIBI version of the head of the person in the FIRST reference picture (their painted portrait): keep them clearly recognisable - the same face shape, age, skin tone, eye shape and eye colour, eyebrows, freckles or moles, beard or moustache, glasses if any, and EXACTLY the same hair style, hair length, parting and hair colour - but in chibi proportions like the face in the SECOND reference: a round soft head, big friendly eyes with a small highlight, a small simple nose. ' +
    'SKIN TONE exactly as in the first reference: deep and dark skin stays exactly as deep and dark (never lighter, never more orange, red or grey), fair skin stays fair. ONE FIXED GENTLE EXPRESSION: soft relaxed open eyes and a small CLOSED gentle smile (no open mouth, no teeth, no wink). NO animal ears and NO hood. ' +
    `${HAT_RULE} Only the head with its hair and a short neck: NO shoulders, NO body, NO clothes, NO collar. Long hair, braids or locs simply END below the chin, hanging on the white background with NOTHING behind or between them: no top, no shirt, no neckline, no dark fabric. ` +
    'Painted in the soft hand-painted storybook gouache style of the SECOND reference picture (visible brush strokes, matte colours, soft painted shading, clean brown-black outlines), NOT a 3D render, no glow. Seen exactly from the FRONT, looking straight at the viewer. ' +
    ORTHO +
    fix(extra)
  );
}

/** refs: [the chibi front, the member's painted head] */
export function head3dSidePrompt(side: 'left' | 'back', extra = ''): string {
  const view =
    side === 'left'
      ? 'rotated exactly 90 degrees: the LEFT side in full SIDE PROFILE, the nose pointing to the LEFT edge of the picture'
      : 'seen exactly from directly BEHIND (back of the head and the hair, the back of the short neck; NO face visible)';
  return (
    'The FIRST reference picture is the finished FRONT view of this exact chibi head; the SECOND is the same person\'s painted portrait (use it for the hair at the side and back, but keep the chibi proportions, NO animal ears, NO hat or cap; a hijab or turban stays exactly as in the front). ' +
    `Draw the SAME chibi head (identical face, skin, hair style, hair length and colour, painted style, no ears) ${view}. ${ORTHO}${fix(extra)}`
  );
}

/** the front critic: ONE picture, the painted head (left half) and the chibi (right half) side by side */
export const HEAD3D_FRONT_QUESTION =
  'The LEFT half is a painted portrait of a person (A); the RIGHT half is a chibi head that should be the SAME person (B). Check B strictly. Answer ONE JSON object: ' +
  '{"cover": "hijab" | "turban" | null (the religious head covering A wears, if any), "oneHead": bool, "hat": bool (B wears a hat, cap, beanie or other non-religious headwear), ' +
  '"coverKept": bool (B keeps A\'s hijab/turban; true when A has none), "clothes": bool (B shows shirt, collar, shoulders or clothing below the neck), "gentle": bool (soft open eyes, small closed-mouth smile), ' +
  '"glassesKept": bool (true when A has no glasses), "likeness": 0-10, "why": "one short sentence"}';

/** the views critic: ONE picture, front | left | back side by side */
export const HEAD3D_VIEWS_QUESTION =
  'The picture shows three views of ONE chibi head side by side: front (left third), left side (middle), back (right third). Answer ONE JSON object: ' +
  '{"leftOk": bool (the middle view is a true side profile with the nose pointing LEFT), "backOk": bool (the right view shows the back of the head, no face), ' +
  '"sameHair": bool, "hat": bool (any view shows a hat, cap or beanie), "clothes": bool (any view shows clothing or shoulders), "why": "one short sentence"}';

