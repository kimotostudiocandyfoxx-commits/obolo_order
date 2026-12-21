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

// ---- the keyboard carousel (owner 12/21, 2nd round): on the RIGHT, the centre sticker is the chosen one (big, red ring), the neighbours half visible; swipe sideways, snap
/** centre-to-centre distance of the centre sticker and its neighbour (px); beyond the neighbour the spacing is CAR_STEP */
export const CAR_NEAR = 56;
/** the spacing from the inner neighbour to the outer one */
export const CAR_STEP = 39;
/** the window: the centre slot, a neighbour half visible on each side */
export const CAR_W = 232;
/** how far (px) the finger must travel before it counts as a swipe rather than a tap */
export const CAR_SLOP = 6;
/** where the momentum carries the carousel after release: this many seconds of the release speed (index per second) */
export const CAR_COAST = 0.14;
/** at most this many stickers can fly past in one flick */
export const CAR_MAX_JUMP = 4;

export const clampIdx = (v: number, count: number) => Math.max(0, Math.min(count - 1, v));

/** horizontal offset (px from the window centre) of the sticker o places (fractional) from the centre */
export function carX(o: number): number {
  const a = Math.abs(o);
  return Math.sign(o) * (a <= 1 ? a * CAR_NEAR : CAR_NEAR + (a - 1) * CAR_STEP);
}
/** the picture scale at offset o: the centre 1.34x, the inner neighbours 0.92x, the outer ones 0.72x (a gentle falloff) */
export const CAR_OUTER_SCALE = 0.72;
export function carScale(o: number): number {
  const a = Math.min(2, Math.abs(o));
  return a <= 1 ? STRIP_SEL_SCALE + (STRIP_REST_SCALE - STRIP_SEL_SCALE) * a : STRIP_REST_SCALE + (CAR_OUTER_SCALE - STRIP_REST_SCALE) * (a - 1);
}
/** opacity at offset o: 1, 0.85, 0.6 */
export function carOpacity(o: number): number {
  const a = Math.min(2, Math.abs(o));
  return a <= 1 ? 1 - 0.15 * a : 0.85 - 0.25 * (a - 1);
}
/** the sticker that is in the centre now (nearest to the centre) */
export function nearestIdx(pos: number, count: number): number {
  return clampIdx(Math.round(pos), count);
}
/** the sticker the carousel settles on after a release: the position carried on by the release velocity (index per second, positive = towards higher indexes), snapped and clamped */
export function settleIdx(pos: number, velocity: number, count: number): number {
  const carry = Math.max(-CAR_MAX_JUMP, Math.min(CAR_MAX_JUMP, velocity * CAR_COAST));
  return clampIdx(Math.round(pos + carry), count);
}
/** a tap dx px from the window centre while the carousel is at `pos`: the sticker under the finger (the nearest one on screen) */
export function tapIdx(pos: number, dx: number, count: number, scale = 1): number {
  dx /= scale;
  let best = nearestIdx(pos, count);
  let bd = Infinity;
  for (let i = Math.max(0, Math.floor(pos) - 3); i <= Math.min(count - 1, Math.ceil(pos) + 3); i++) {
    const d = Math.abs(carX(i - pos) - dx);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
/** dragging dx px moves the carousel by dx / CAR_NEAR places (the finger and the stickers go the same way) */
export function dragPos(startPos: number, dx: number, count: number, scale = 1): number {
  return clampIdx(startPos - dx / (CAR_NEAR * scale), count);
}

/** a short screen (the visible part above an open on-screen keyboard, under 460 px): the carousel is drawn at CAR_SMALL of its size and its row is lower, so the bubble and both faces keep their room */
export const CAR_SMALL = 0.84;
export const SHORT_SCREEN = 460;
export const isShortScreen = (h: number): boolean => h < SHORT_SCREEN;
export const carRowH = (h: number): number => (isShortScreen(h) ? Math.round(STRIP_H * CAR_SMALL) : STRIP_H);
