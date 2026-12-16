/**
 * Which rider sits on whose jelly, and in which pose (pure). A member's own picture(s) (the per-member mini job's
 * "no vehicle" variants, design/style-ac/jelly3/notes.md) when they have them; else a stable sample rider by their id,
 * so a home never shows an empty bell. The pose is a stable pick by id from a weighted list (the cheerful wave first and
 * most often, then the others), so a person always sits the same way.
 */
import { designFor, hash } from './jelly';

export const POSES = ['wave', 'cheer', 'peace', 'cross', 'hug', 'chin', 'lie'] as const;
export type Pose = (typeof POSES)[number];
/** the weighted list a member's pose is picked from (the plain cheerful wave twice as often) */
const POSE_BAG: Pose[] = ['wave', 'cheer', 'wave', 'peace', 'cross', 'hug', 'chin', 'lie'];
/** how lively each pose moves (hops, sway): 1 = the wave */
export const ENERGY: Record<Pose, number> = { wave: 1, cheer: 1.5, peace: 1, cross: 0.7, hug: 0.6, chin: 0.65, lie: 0.4 };

export interface RiderPick {
  /** the member's own picture url for the pose, or null for a sample */
  own: string | null;
  pose: Pose;
  /** index of the sample to use when `own` is null or fails to load */
  sample: number;
  /** the painted design (index) and the hue turn (degrees) of this member's jelly */
  design: number;
  hue: number;
}

const okUrl = (s: unknown): s is string => typeof s === 'string' && /^(https?:\/\/|\/)/.test(s) && !/\.(svg)(\?|$)/i.test(s);

export const poseFor = (memberId: string): Pose => POSE_BAG[hash(`${memberId}:pose`) % POSE_BAG.length];

/**
 * `own`: the member's seated, vehicle-free mini (author.mini.rider): one url (the cheerful wave) or `{ wave, cheer, … }`;
 * anything else is not used (a mini baked on its own boat would double the vehicle). A pose they do not have falls back to
 * their wave, then to a sample.
 */
export function pickRider(memberId: string, own: string | Partial<Record<Pose, string>> | null | undefined, sampleCount: number, designCount = 1): RiderPick {
  const want = poseFor(memberId);
  let url: string | null = null;
  let pose: Pose = want;
  if (okUrl(own)) { url = own; pose = 'wave'; }
  else if (own && typeof own === 'object') {
    if (okUrl(own[want])) url = own[want]!;
    else if (okUrl(own.wave)) { url = own.wave; pose = 'wave'; }
  }
  const h = hash(memberId);
  return {
    own: url,
    pose,
    sample: designFor(memberId, Math.max(1, sampleCount)),
    design: designFor(`${memberId}:jelly`, Math.max(1, designCount)),
    // a small turn of the master's colours (−36..+36°): neighbours of the same design are not twins
    hue: ((h >> 5) % 7 - 3) * 12,
  };
}
