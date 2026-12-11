import type { AcStage } from './stages';

/**
 * Client 2026-12-11 (design/style-ac/LAYOUT.md): where the members stand on an AC home, in rank order —
 *  - 3 on the floor in depth: very large in front (cut at the bottom, the body — not the face — behind the mic dock),
 *    medium, small; never two of one size side by side;
 *  - 2–3 flying in the sky, smaller the further;
 *  - with 4 or more, the last one shown is the special member, in the planet's portrait form (AcStage.portraitBox).
 * At most 7 are shown (3 + 3 + 1); the rest stay for the places that list everyone. `portrait: false` — no portrait
 * (the 4th and on fly).
 * Fractions of the stage box: `cx` the figure's centre, `top` its top, `h` its height (of the box's height).
 * `mirror`: shown flipped so its open palm (the picture's right) faces the centre.
 */
export type AcSlot =
  | { role: 'stand' | 'fly'; tier: number; cx: number; top: number; h: number; mirror: boolean; z: number }
  | { role: 'portrait'; tier: number; box: AcStage['portraitBox']; z: number };

export const AC_MAX_SHOWN = 7;

/** the floor's three tiers, front to back (feet below the box's bottom for the nearest) */
const STAND = [
  { cx: 0.27, feet: 1.05, h: 0.62, mirror: false },
  { cx: 0.75, feet: 0.8, h: 0.31, mirror: true },
  { cx: 0.46, feet: 0.66, h: 0.165, mirror: false },
] as const;

/** the flyers, nearest first: centre and size (of the box's height), on the side away from the portrait */
const FLY = [
  { cx: 0.7, cy: 0.39, h: 0.2 },
  { cx: 0.56, cy: 0.27, h: 0.14 },
  { cx: 0.85, cy: 0.22, h: 0.1 },
] as const;

/** how many of `n` members (in rank order) an AC home shows; `lastHasPersona`: the one who would be the special one has an AC persona */
export const acShownCount = (n: number, lastHasPersona: boolean) => Math.max(0, Math.min(n, lastHasPersona ? AC_MAX_SHOWN : AC_MAX_SHOWN - 1));

export function acLayout(n: number, stage: Pick<AcStage, 'portraitBox'>, opts: { portrait?: boolean } = {}): AcSlot[] {
  // without a portrait (the special one has no AC persona yet: a window of a look of before reads badly) one fewer is shown
  const canPortrait = opts.portrait ?? true;
  const shown = Math.max(0, Math.min(n, canPortrait ? AC_MAX_SHOWN : AC_MAX_SHOWN - 1));
  const portrait = canPortrait && shown >= 4;
  const flyers = Math.max(0, shown - 3 - (portrait ? 1 : 0));
  // the portrait on the left: the flyers keep to the right (mirrored ones on the right face the centre)
  const left = stage.portraitBox.x + stage.portraitBox.w / 2 < 0.5;
  const out: AcSlot[] = [];
  for (let i = 0; i < Math.min(shown, 3); i++) {
    const t = STAND[i];
    out.push({ role: 'stand', tier: i, cx: t.cx, top: t.feet - t.h, h: t.h, mirror: t.mirror, z: 30 - i * 10 });
  }
  for (let i = 0; i < flyers; i++) {
    const f = FLY[i];
    const cx = left ? f.cx : 1 - f.cx;
    out.push({ role: 'fly', tier: i, cx, top: f.cy - f.h / 2, h: f.h, mirror: cx > 0.5, z: 15 - i * 5 });
  }
  if (portrait) out.push({ role: 'portrait', tier: 0, box: stage.portraitBox, z: 1 });
  return out;
}

/**
 * The size of a pose in the box: a standing figure by its height; a flying one (often wider than tall) so its area
 * matches a figure of that height — a wide flyer is not drawn huge.
 */
export function poseSize(slot: { role: 'stand' | 'fly'; h: number }, aspect: number, W: number, H: number): { w: number; h: number } {
  const h = slot.role === 'fly' ? (slot.h * H) / Math.sqrt(Math.max(1, aspect)) : slot.h * H;
  return { w: h * aspect, h };
}
