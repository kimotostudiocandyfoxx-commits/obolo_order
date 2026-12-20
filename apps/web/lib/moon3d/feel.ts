import { HOVER_Y, SPEED } from '@/lib/meadow/world';
import { PLANETS, PLAZA_FRIEND_R } from '@/lib/planet/planets';
import { fovFor } from '@/lib/screen/screenClass';

/**
 * THE JUPITER FEEL, in one place (owner 12/20: the Moon plaza must behave like My Jupiter / My Mercury: same size, height, appear-from-below,
 * speed, camera, tap behaviour, input). The Moon plaza runs its gameplay maths in JUPITER UNITS (hero = HERO_H = 2.9 units tall) through the
 * real lib/meadow/world.ts (stepMeadow, dashTo, the Friend type, SPEED, HOVER_Y) and converts to avatar heights (1 = hero) only to draw: `U`.
 * Values not exported by the Jupiter code (they are file-level consts of components/meadow/MeadowCanvas.tsx / MeadowLab.tsx) are copied EXACTLY, each
 * with its source line below. Nothing here is a Moon-only number.
 */
export { HOVER_Y, SPEED };
/** MeadowCanvas.tsx L126: the hero's height in world units */
export const HERO_H = 2.9;
/** MeadowCanvas.tsx L128: a friend's height in world units */
export const FIG = 2.5;
/** MeadowCanvas.tsx L112-114: camera pitch (deg), distance, vertical fov (fovFor widens it with the aspect) */
export const CAM_J = { pitchDeg: 33, dist: 30, fov: 38 } as const;
/** MeadowCanvas.tsx L119: how far ahead (north) of the player the camera looks; the follow rate is MeadowCanvas.tsx L1316 (6, times max(1, speedMul)) */
export const AHEAD = 8.6;
export const FOLLOW_RATE = 6;
/** MeadowCanvas.tsx L1088: the globe bend of the Jupiter plaza (BEND0 = QP('bend', 0.011)); the ground drops 0.011 * d^2 units at d units from the camera focus */
export const JUP_BEND = 0.011;
/** MeadowCanvas.tsx L1484-1495: a friend rises in over 1 / RISE_RATE s from FIG-based depth SINK_Y, bobs BOB, sits FIG_DROP below its centre */
export const RISE_RATE = 2.2, SINK_Y = 1.6, BOB = 0.15, FIG_DROP = 0.42, BOB_RATE = 2;
/** MeadowCanvas.tsx L1643: the friend notices the player inside NOTICE (lets go past NOTICE_OUT) and turns to them */
export const NOTICE = 11, NOTICE_OUT = 13;
/** MeadowCanvas.tsx L850: how many of the nearest friends wear the real 3D head */
export const FULL_HEADS = 1;
/** the Moon friend is bigger (1.276x) so two of the nearest wear the real head (the chat friend is always one of them) */
export const FULL_HEADS_MOON = 2;
/** the friends' draw radius: Jupiter's PlanetConfig.friendRadius (14), hysteresis +3 (MeadowCanvas.tsx L852) */
export const FR_IN: number = PLANETS.jupiter.friendRadius ?? PLAZA_FRIEND_R;
export const FR_OUT = FR_IN + 3;
/** MeadowLab.tsx L383-475: the pointer rules. A tap = shorter than 260 ms and under 12 px; a hold steers after 140 ms; the dead zone is 14 px, full speed at 110 px;
 *  a friend is picked within 46 px of its projected centre (MeadowCanvas.tsx pick); the same friend tapped again within 450 ms counts as the second tap */
export const TAP = { maxMs: 260, maxPx: 12, holdMs: 140, dead: 14, full: 110, pickPx: 46, doubleMs: 450 } as const;
/** lib/meadow/world.ts stepMeadow: the preview (the shown card) ends when the player is farther than 7 units from the friend */

/**
 * The Moon-bodied hero glides faster than Jupiter's walker (owner 12/20: the figures are 2.4x bigger, so the same 7.5 units/s felt slow): MOON_SPEED_MULT is Jupiter's own
 * speed multiplier (MeadowState.speedMul: speed, acceleration, turning, dashes and the camera follow all scale with it) applied on top of SPEED. Jupiter's SPEED is unchanged.
 */
export const MOON_SPEED_MULT = 1.4;
/** Bati beside the player is at most this fraction of the player's height (owner 12/20) */
export const BATI_CAP = 0.8;

/** Jupiter units -> avatar heights (the Moon scene's unit: 1 = the player's height) */
export const U = 1 / HERO_H;
export const aspectFov = (aspect: number) => fovFor(aspect, CAM_J.fov);
