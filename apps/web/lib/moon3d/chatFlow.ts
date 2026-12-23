import { KIT_CHIBI, KIT_MEMBERS, whoOf } from './friendSource';
import { HERO_FLOAT_J, HERO_H_U, EYE_FIG, S_U, type FScale } from './scale';
import { U } from './feel';

/**
 * The tap-to-chat flow on the 3D plaza (pure maths, tested). The camera goes slowly to the player's first-person view; the tapped friend comes to a spot 2-3
 * hero heights in front of it, frontal; the flat chat takes over; leaving reverses it.
 */
export const CHAT = {
  /** the camera move, ms (ease in-out); light mode: shorter */
  moveMs: 1400,
  moveMsLight: 700,
  /** the friend's spot, in hero heights in front of the eye (2-3) */
  dist: 2.6,
  /** the camera swings sideways by this many hero heights at the middle of the dolly (0 at both ends), so the tapped friend is not half hidden by the hero */
  sideSwing: 1.6,
  /** wide screens: where the friend ends, as a fraction of the width (the flat chat's figure column; the lines go to its right) */
  feetX: 0.26,
  /** the first-person vertical fov (the plaza's own is Jupiter's, ~38 widened by the aspect) */
  fov: 46,
  /** the 3D friend is hidden this many ms after the flat figure is up and loaded (one frame is enough: they are drawn on the same spot, so there is no cross-fade) */
  hideFriendMs: 50,
  /** the flat chat's own hand-over time (MoonChatView CUTOVER_MS) and the fade of the chat view when leaving */
  cutoverMs: 700,
  fadeOutMs: 380,
  /** the hero shrinks away between these chat progress values (the camera comes inside the hero) */
  heroGone: [0.05, 0.3] as const,
} as const;

/** the flat chat's picture of a plaza friend: the chibi that goes with the friend's 3D kit head (friendSource.ts KIT_CHIBI), so the 3D friend and the flat chat are the same person */
export const chatFigureId = (userId: string): string => figureResolver?.(userId) ?? KIT_CHIBI[KIT_MEMBERS[whoOf(userId)]];
/**
 * Stage 5A (?core=1, real friends): a real friend's flat picture is the SAME stand-in the Dachi list and the Moon chat page draw (lib/profile/look.ts standInFor), not the demo kit's partner chibi.
 * The plaza sets this resolver while it shows the core's ring and clears it when it goes; absent = exactly what it was.
 */
let figureResolver: ((userId: string) => string) | null = null;
export const setChatFigureResolver = (f: ((userId: string) => string) | null): void => { figureResolver = f; };

export type V2 = { x: number; z: number };
/**
 * The chat pose, in avatar heights: the eye is the player's eye where the player stands; the view looks toward the plaza centre (so the dome and the sofa stay in the
 * background; if the player is at the centre, toward the friend); the friend's spot is `dist` hero heights ahead along it, the friend faces the eye.
 */
export function chatPose(hero: V2, friend: V2, centre: V2 = { x: 0, z: 0 }, dist = CHAT.dist * HERO_H_U): { dir: V2; spot: V2; yaw: number } {
  let dx = centre.x - hero.x, dz = centre.z - hero.z;
  if (Math.hypot(dx, dz) < 2.2) { dx = friend.x - hero.x; dz = friend.z - hero.z; }
  const l = Math.hypot(dx, dz) || 1;
  const dir = { x: dx / l, z: dz / l };
  return { dir, spot: { x: hero.x + dir.x * dist, z: hero.z + dir.z * dist }, yaw: Math.atan2(-dir.x, -dir.z) };
}
/** the eye height (avatar heights above the ground) of the Moon-bodied hero floating at its glide, and of the walking avatar (0.9 of its height) */
export const eyeY = (moonHero: boolean, sc?: Pick<FScale, 'HERO_FLOAT_J' | 'S_U' | 'HERO_H_U'>) => (moonHero ? (sc?.HERO_FLOAT_J ?? HERO_FLOAT_J) * U + EYE_FIG * (sc?.S_U ?? S_U) : 0.9 * (sc?.HERO_H_U ?? 1));
/** the friend's kit y (its origin) that puts ITS eyes at the camera's eye height: level, face to face */
export const spotKitY = (eye: number, scale = S_U, eyeFig = EYE_FIG) => eye - eyeFig * scale;
/** the eye height of the hero by kind: the floating Moon body (glides), the standing Moon body (on the ground), the avatar (0.9 of its height) */
export const eyeYOf = (kind: 'moon' | 'moonBody' | 'avatar', sc: Pick<FScale, 'HERO_FLOAT_J' | 'S_U' | 'floatS_U' | 'HERO_H_U' | 'eyeFig' | 'body'>) =>
  kind === 'moon' ? sc.HERO_FLOAT_J * U + EYE_FIG * sc.floatS_U : kind === 'moonBody' ? sc.eyeFig * sc.S_U : 0.9 * sc.HERO_H_U;

/** how far through the chat move we are: -1 / 1 direction, dt in s, move time in ms; clamps 0..1 */
export const stepProgress = (k: number, dir: 1 | -1, dt: number, moveMs: number) => Math.min(1, Math.max(0, k + (dir * dt) / (moveMs / 1000)));
/** 0 = the hero is whole .. 1 = gone, from the chat progress */
export function heroGone(k: number): number {
  const [a, b] = CHAT.heroGone;
  const x = Math.min(1, Math.max(0, (k - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

/**
 * THE HAND-OVER GEOMETRY (owner 12/20: the flat figure appeared far from the 3D friend, and a tall 3D body overlapped the fading flat one).
 * Nobody is moved (owner 12/20): the friend stays where it stands and turns to the camera in place; the camera goes to it (chatCam.ts picks the open side). At the end of the dolly the
 * camera is CHAT.dist hero heights from the friend, level with its eyes, looking at it; its boots are on the ground. On a wide screen the picture is shifted sideways by `chatViewShift` (a camera view offset, 0 at the start of the
 * dolly) so the friend ends at x = CHAT.feetX of the width, where the flat chat keeps its figure and leaves the right side for the lines.
 * The flat figure is NOT slid in from somewhere: MoonChatView `align` gets moonWorld.chatRect (the friend's projected head-top y, boots y, centre x) and sizes / places the
 * picture so its PAINTED height (first to last opaque row, lib/moonchat/layout.ts alignedFigure) spans exactly head-top..boots and its centre is the friend's centre.
 * So the flat figure's grounded feet line is the 3D friend's boots line, its height is the friend's height on screen, and the swap is one frame (the 3D friend is hidden the frame
 * the flat figure is up; the flat figure is already opaque: no two bodies are ever drawn half-transparent on top of each other).
 */
export const chatViewShift = (w: number, kc: number): number => (w >= 760 ? (0.5 - CHAT.feetX) * w * Math.min(1, Math.max(0, kc)) : 0);

/**
 * The Bati chat has NO ground shadow (owner 12/21: the flat shadow under the 2D Bati and the 3D plaza's own Bati shadow looked unnatural).
 * Set true to bring both back. While false, the 3D Bati's blob shadow fades out over `fadeMs` as the camera arrives (so none is visible at the cutover to
 * the flat Bati) and fades back in over the same stretch when the chat is left: a function of the chat camera progress (0 = plaza .. 1 = chat), symmetric.
 */
export const BATI_CHAT_SHADOW = false;
export const BATI_SHADOW_FADE_MS = 250;
export function batiShadowK(chatK: number, moveMs: number, o: { fadeMs?: number; enabled?: boolean } = {}): number {
  if (o.enabled ?? BATI_CHAT_SHADOW) return 1;
  const f = Math.min(1, Math.max(0.02, (o.fadeMs ?? BATI_SHADOW_FADE_MS) / Math.max(1, moveMs)));
  const t = Math.min(1, Math.max(0, (chatK - (1 - f)) / f));
  return 1 - t * t * (3 - 2 * t);
}
