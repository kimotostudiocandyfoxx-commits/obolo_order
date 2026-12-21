/**
 * The keyboard sticker strip: which sticker is chosen must be obvious (owner 12/21, real iPad). The chosen one is drawn bigger and raised with a painted ring,
 * the others a little smaller and calmer; every tap target stays at least 44 px. Pure sizes + the scroll position that brings the chosen one into view.
 */
export const STRIP_TAP = 44;
/** the chosen sticker's picture is this much bigger than the others' (1.3 to 1.4) */
export const STRIP_SEL_SCALE = 1.34;
/** the others are drawn a touch smaller (the tap target stays STRIP_TAP) */
export const STRIP_REST_SCALE = 0.92;
/** the chosen slot: its picture (scaled) plus room for the painted ring */
export const STRIP_SEL_SLOT = Math.ceil(STRIP_TAP * STRIP_SEL_SCALE) + 8;
/** the chosen sticker is lifted by this many px */
export const STRIP_RAISE = 3;
export const STRIP_GAP = 8;
export const STRIP_PAD = 4;
/** the strip's height: the chosen slot, its lift and a little air */
export const STRIP_H = STRIP_SEL_SLOT + STRIP_RAISE + STRIP_PAD * 2 + 2;

export function slotWidth(chosen: boolean): number {
  return chosen ? STRIP_SEL_SLOT : STRIP_TAP;
}

/** scrollLeft that puts the chosen slot fully inside the viewport (with a margin), or the current one when it is already inside */
export function scrollToChosen(index: number, count: number, view: number, current: number, margin = 10): number {
  if (index < 0 || index >= count) return current;
  const left = STRIP_PAD + index * (STRIP_TAP + STRIP_GAP);
  const w = STRIP_SEL_SLOT;
  const total = STRIP_PAD * 2 + (count - 1) * (STRIP_TAP + STRIP_GAP) + STRIP_SEL_SLOT;
  const max = Math.max(0, total - view);
  let next = current;
  if (left - margin < current) next = left - margin;
  else if (left + w + margin > current + view) next = left + w + margin - view;
  return Math.max(0, Math.min(max, next));
}
