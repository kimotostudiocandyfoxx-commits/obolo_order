import { FRIEND_IDS } from '@/lib/moonchat/faceBoxes';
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
  /** the first-person vertical fov (the plaza's own is Jupiter's, ~38 widened by the aspect) */
  fov: 46,
  /** the flat chat's cross-fade starts when the 3D friend is hidden: ms after the chat view mounted (it is half opaque by then) */
  hideFriendMs: 420,
  /** the flat chat's own hand-over time (MoonChatView CUTOVER_MS) and the fade of the chat view when leaving */
  cutoverMs: 700,
  fadeOutMs: 380,
  /** the hero shrinks away between these chat progress values (the camera comes inside the hero) */
  heroGone: [0.05, 0.3] as const,
} as const;

/** the flat chat's pictures exist for the 12 test friends (lib/moonchat/faceBoxes FRIEND_IDS): a plaza friend shows as one of them, by a stable hash of its id */
export function chatFigureId(userId: string): string {
  let h = 2166136261 >>> 0;
  for (const c of userId) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return FRIEND_IDS[h % FRIEND_IDS.length];
}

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

/** MoonChatView's own layout (components/moonchat/MoonChatView.tsx): where the figure rests, so the 2D figure can start exactly on the 3D friend */
export function restRect(size: { w: number; h: number }): { cx: number; top: number; h: number; ox: number; oy: number } {
  const compact = size.w < 760;
  const figH = compact ? Math.min(size.h * 0.46, 430) : size.h * 0.9;
  const figW = (figH * 512) / 768;
  const left = compact ? (size.w - figW) / 2 : size.w * 0.1;
  const top = compact ? 70 : size.h - size.h * 0.01 - figH;
  return { cx: left + figW / 2, top, h: figH, ox: left + figW / 2, oy: top + figH * 0.6 };
}
/**
 * `enterFrom` for MoonChatView ({x, y} as fractions of the view's width / height, scale): the figure's transform-origin is 50% 60% of its rest box, so the figure
 * lands with its top at the 3D friend's head top and its height equal to the friend's on screen. `rect` = the 3D friend on screen: head-top y, feet y, centre x (px).
 */
export function enterFrom(rect: { cx: number; top: number; bottom: number }, size: { w: number; h: number }): { x: number; y: number; scale: number } {
  const rest = restRect(size);
  const hpx = Math.max(8, rect.bottom - rect.top);
  const scale = hpx / rest.h;
  return { x: (rect.cx - rest.ox) / size.w, y: (rect.top + 0.6 * hpx - rest.oy) / size.h, scale };
}
