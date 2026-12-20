import { MOON_FLOAT, MOON_FRIEND, MOON_FRIEND_HEIGHT_UNITS } from '@/lib/trip3d/moonFriendKits';
import { BOB, FIG, SINK_Y, U } from './feel';

/**
 * Everything in the Moon plaza that depends on the SIZE of a Moon friend, in one place. The Moon friend (lib/trip3d/moonFriendKits.ts) is
 * MOON_FRIEND_HEIGHT_UNITS (1.276) times taller than the Jupiter friend it replaces: the same KitDraw.s (= FIG, 2.5 Jupiter units per figure unit),
 * but the figure is 0.81 figure units tall instead of 0.635. All numbers below are derived from the kit's exported constants; none is guessed.
 * Jupiter units (J) unless a name says avatar heights (U = 1 / HERO_H).
 */
/** the figure scale (KitDraw.s) in Jupiter units, as Jupiter's friends use it */
export const S_J = FIG;
export const S_U = FIG * U;
/** a Moon friend's whole height, tallest point to lowest boot, in Jupiter units / avatar heights */
export const FRIEND_H_J = MOON_FRIEND.height * S_J;
export const FRIEND_H_U = MOON_FRIEND.height * S_U;
export { MOON_FRIEND_HEIGHT_UNITS };

/** where the kit's y puts the figure: the Jupiter friend's CENTRE was at f.y - 0.26 J; the Moon figure's centre (hitCy) is put there too, so the bigger figure grows up and down about the same middle */
export const MOON_DROP = (MOON_FRIEND.hitCy * S_J + 0.26) / S_J;
/** the lowest boot above the ground at f.y = 1.6 (the lowest orbit height) is never under 0.3 J */
export const MIN_FEET_J = 0.3;
/** the rise from below: the whole figure (not only Jupiter's 1.6) must start under the ground */
export const MOON_SINK_J = SINK_Y * MOON_FRIEND_HEIGHT_UNITS;

/** the kit's y for a friend (J): its orbit height f.y, the bob, the drop, and the rise offset (k 0 = under the ground .. 1 = risen) */
export function friendY(fy: number, bobT: number, k: number): number {
  const base = Math.max(fy - MOON_DROP * S_J, MIN_FEET_J - (MOON_FLOAT.hover + MOON_FLOAT.feet) * S_J);
  return base + bobT * BOB - (1 - k) * (1 - k) * MOON_SINK_J;
}

/** the hit circle of a friend whose kit y is y (J), at figure scale s (a scale of S_J * rise scale): centre height and radius */
export const hitOf = (y: number, s: number) => ({ cy: y + MOON_FRIEND.hitCy * s, r: MOON_FRIEND.hitR * s });
/** where the bubble / badge hangs: just above the head top */
export const headAnchorY = (y: number, s: number) => y + (MOON_FRIEND.headTop + 0.05) * s;

/** the physical radius of a Moon figure (body and head, not the tap circle), figure units -> J */
export const FIGURE_R = 0.2 * S_J;
/** the player's own radius (the Moon-bodied hero is the same figure) */
export const HERO_R = FIGURE_R;
/** the dash to a tapped friend stops this far from the friend's centre (Jupiter's stops 1.6): the two figures never touch, with a gap to talk across */
export const DASH_STOP = FIGURE_R + HERO_R + 1.35;
/** the nearest the player may come to a friend while walking (the push-out distance) */
export const KEEP_OFF = FIGURE_R + HERO_R + 0.25;

/** two friends' anchors must be at least this far apart: both circles (each friend sweeps a circle of radius rad round its anchor) plus two figures and a gap, never under Jupiter's 3.2 */
export const anchorGap = (radA: number, radB: number) => Math.max(3.2, radA + radB + 2 * FIGURE_R + 0.9);
/** the glass dome clearance beyond the friend's circle: Jupiter's 1.2 plus the figure's own radius */
export const DOME_CLEAR_MOON = 1.2 + FIGURE_R;

/** how far the Moon hero floats (J): a glide a little under the friends' lowest hover; the kit adds MOON_FLOAT.hover on top */
export const HERO_FLOAT_J = 0.1;
/** the hero's slow bob (J) and the lean into the move (rad at full speed) */
export const HERO_BOB_J = 0.1;
export const HERO_LEAN = 0.2;
/** the Moon hero is the same figure at the same scale (HERO_K = 1): its whole height (J / U) */
export const HERO_K = 1;
export const HERO_H_J = FRIEND_H_J * HERO_K;
export const HERO_H_U = FRIEND_H_U * HERO_K;
/** the eye of the Moon hero / friend above the kit's y (figure units): the middle of the face */
export const EYE_FIG = MOON_FLOAT.hover + MOON_FLOAT.neck + MOON_FRIEND.headH * 0.5;
