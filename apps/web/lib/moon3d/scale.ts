import { MOON_FLOAT, MOON_FRIEND, MOON_FRIEND_HEIGHT_UNITS } from '@/lib/trip3d/moonFriendKits';
import { WALK } from '@/lib/trip3d/moonWalk';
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
export const MIN_FEET_J = 0.45;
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

/**
 * ?fscale=N (owner 12/20: the player and the friends feel too small): ONE uniform multiplier on every size-derived number above (figure scale, hit circle,
 * rise offsets, hover, spacing, dome clearance, dash stop, keep-off, hero glide, eye height); Jupiter's camera, speed and the world are unchanged, so figures simply
 * appear bigger on screen. fscale 1 gives exactly the constants above. `?cam=near` additionally shortens the camera distance by the same factor (feel.ts CAM_J.dist / fs).
 */
export type FScale = {
  fs: number; S_J: number; S_U: number; FRIEND_H_J: number; FRIEND_H_U: number; MOON_DROP: number; MIN_FEET_J: number; MOON_SINK_J: number;
  FIGURE_R: number; HERO_R: number; DASH_STOP: number; KEEP_OFF: number; DOME_CLEAR: number; HERO_FLOAT_J: number; HERO_BOB_J: number; HERO_H_J: number; HERO_H_U: number;
  /** the body: 'float' (the floating Moon body) or 'walk' (the standing walk / run body, lib/trip3d/moonWalk.ts) */
  body: 'float' | 'walk'; bodyH: number; headTop: number; /** the boots' height above the kit's y (figure units): hover + feet for the floating body, 0 for the standing one */ feetOff: number; eyeFig: number; floatS_U: number;
  anchorGap: (a: number, b: number) => number; groundY: (k: number) => number; friendY: (fy: number, bobT: number, k: number) => number; hitOf: (y: number, s: number) => { cy: number; r: number }; headAnchorY: (y: number, s: number) => number;
};
/** 1.8 (owner 12/20, after trying 2.4 on the iPad: too big to see the plaza; 1.6 was closest, "a little bigger"): the Moon figure is 0.698 avatar heights at fscale 1, so 1.256; a lying figure is 45% of sofa B's mattress (2.8 along the slope: 1.3 flat + 1.5 up the pillows) and 33% of its width: it fits with room for a second person */
export const FSCALE_DEFAULT = 1.8;
/** sofa B's lying surface, measured with down rays (avatar heights): along the slope ~2.8 (the flat bowl x 1.3 .. -0.05, then the rising pillows to the horn, 32 deg), across ~1.9 between the walls */
export const MATTRESS = { length: 2.8, width: 1.9 } as const;
/** the Moon figure's arm span over its height (body GLB 0.407 wide, 0.81 tall) */
export const FIGURE_WIDTH_PER_HEIGHT = 0.5;
export const fscaleFrom = (q: string | null): number => { const n = Number(q); return q != null && Number.isFinite(n) && n >= 0.5 && n <= 3 ? n : FSCALE_DEFAULT; };
export function scaleFor(fs: number, body: 'float' | 'walk' = 'float'): FScale {
  // the standing body is 0.78 figure units tall against the floating one's 0.81: the per-figure scale is raised by 0.81 / 0.78 so a walking Moon friend is exactly as tall as the floating one
  // (and as tall as the hero, who is the same body): the Moon-wide fscale look is kept
  const bodyK = body === 'walk' ? MOON_FRIEND.height / WALK.height : 1;
  const SJ = FIG * fs * bodyK, SU = SJ * U;
  const H0 = body === 'walk' ? WALK.height : MOON_FRIEND.height, hitCy = body === 'walk' ? WALK.hitCy : MOON_FRIEND.hitCy, hitR = body === 'walk' ? WALK.hitR : MOON_FRIEND.hitR;
  const headTop0 = body === 'walk' ? WALK.height : MOON_FRIEND.headTop, feetOff = body === 'walk' ? 0 : MOON_FLOAT.hover + MOON_FLOAT.feet;
  const eyeFig = body === 'walk' ? WALK.neck + MOON_FRIEND.headH * 0.5 : MOON_FLOAT.hover + MOON_FLOAT.neck + MOON_FRIEND.headH * 0.5;
  const FIGR = 0.2 * SJ, HR = FIGR;
  // the ground-level numbers that are not about the figure itself (the 0.26 J centre match, the 0.3 J boot clearance, the bob) scale with it too
  const drop = (hitCy * SJ + 0.26 * fs) / SJ;
  const minFeet = MIN_FEET_J * fs, sink = MOON_SINK_J * fs;
  return {
    fs, S_J: SJ, S_U: SU, FRIEND_H_J: H0 * SJ, FRIEND_H_U: H0 * SU, body, bodyH: H0, headTop: headTop0, feetOff, eyeFig, floatS_U: FIG * fs * U, MOON_DROP: drop, MIN_FEET_J: minFeet, MOON_SINK_J: sink,
    FIGURE_R: FIGR, HERO_R: HR, DASH_STOP: FIGR + HR + 1.35 * fs, KEEP_OFF: FIGR + HR + 0.25 * fs, DOME_CLEAR: 1.2 + FIGR,
    HERO_FLOAT_J: HERO_FLOAT_J * fs, HERO_BOB_J: HERO_BOB_J * fs, HERO_H_J: H0 * SJ * HERO_K, HERO_H_U: H0 * SU * HERO_K,
    anchorGap: (a, b) => Math.max(3.2, a + b + 2 * FIGR + 0.9 * fs),
    friendY: (fy, bobT, k) => Math.max(fy - drop * SJ, minFeet - (MOON_FLOAT.hover + MOON_FLOAT.feet) * SJ) + Math.max(0, fy - 1.6) * 0.6 * fs + bobT * BOB * fs - (1 - k) * (1 - k) * sink,
    // the walking body stands on the ground: its boots are at 0, no hover; the rise from below is the same
    groundY: (k) => -feetOff * SJ - (1 - k) * (1 - k) * sink,
    hitOf: (y, s) => ({ cy: y + hitCy * s, r: hitR * s }),
    headAnchorY: (y, s) => y + (headTop0 + 0.05) * s,
  };
}
