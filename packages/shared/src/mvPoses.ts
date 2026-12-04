/**
 * M-R398 (client 2026-12-02): a member's pose pictures for the Saturn MV (day 3, D04-S002) — their persona (the look
 * decided on day 2) painted once in each pose on flat green, cut out (the green key of
 * design/mv-art/saturn-mv-production.md) and stored. The MV draws the user's six and, for the person they invited,
 * their inviter's four (the inviter's own pictures as a user: `cheer` is painted for that too). No pictures (not made
 * yet, or failed): the MV plays without them.
 */
// client 2026-12-04: 'dj' — the member at a turntable on their ship in Mercury's song player (components/player/MercuryPlayer)
export const MV_POSES = ['dance', 'jump', 'run', 'smile', 'surprised', 'wave', 'cheer', 'dj'] as const;
export type MvPose = (typeof MV_POSES)[number];
/** a member's cut-outs by pose (missing ones are simply not drawn) */
export type MvPoseSet = Partial<Record<MvPose, string>>;

/**
 * the painter: FLUX.2 [klein] 4B on Runware, the look pictures' cheap model (client 2026-12-04: the profile look's whole
 * making must stay within ¥30 — Seedream 5.0 Flash at ~¥3.1 a picture made the seven poses alone ~¥22; this one is ~¥0.4)
 */
export const MV_POSE_MODEL = 'runware:400@4';
/**
 * painted 9:16 at 864×1536 (both sides multiples of 16, as FLUX.2 wants; ~1.3 megapixels — the MV shows a pose at most
 * ~44% of the screen's height, and klein's price grows with the pixels). Seedream painted them at 1080×1920.
 */
export const MV_POSE_SIZE: readonly [number, number] = [864, 1536];
/** how many times one pose may be painted in all (a failed cut-out or a provider error paints it again once) */
export const MV_POSE_TRIES = 2;
/** where they are kept: users.onboarding_json under this key, a JSON {of, poses, tries, failed} */
export const MV_POSES_KEY = 'look.mvposes';

export interface MvPoseRecord {
  /** the look (avatar URL) they were painted from */
  of: string;
  poses: MvPoseSet;
  /** paintings spent per pose */
  tries?: Partial<Record<MvPose, number>>;
  /** poses given up on (every try failed) */
  failed?: MvPose[];
  /** client 2026-12-03: where the hands are in the cut-out of a pose (MV_HAND_POSES), found once after it is made */
  hands?: Partial<Record<MvPose, MvHands>>;
}

/**
 * Client 2026-12-03 (the Saturn MV's 「土星が大好き」): the hands of a pose picture, as fractions (0..1) of its cut-out from
 * the left and the top — the pink pompoms are drawn there. A hand not found (behind the body, out of sight) is left out.
 */
export interface MvHands {
  l?: [number, number];
  r?: [number, number];
}
/** the poses whose hands are found (the ones that hold the pompoms: the user's smile, the inviter's dance) */
export const MV_HAND_POSES: readonly MvPose[] = ['smile', 'dance'];

/** the hands found so far, by pose (null when none) */
export function mvHandsOf(json: Record<string, unknown> | null | undefined): Partial<Record<MvPose, MvHands>> | null {
  const r = mvPoseRecordOf(json);
  const h = r?.hands;
  if (!h) return null;
  const ok = (p: unknown): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && v >= 0 && v <= 1);
  const out: Partial<Record<MvPose, MvHands>> = {};
  for (const pose of MV_HAND_POSES) {
    const x = h[pose];
    if (!x) continue;
    out[pose] = { ...(ok(x.l) ? { l: x.l } : {}), ...(ok(x.r) ? { r: x.r } : {}) };
  }
  return Object.keys(out).length ? out : null;
}

/** the record kept in onboarding_json (null when none or unreadable) */
export function mvPoseRecordOf(json: Record<string, unknown> | null | undefined): MvPoseRecord | null {
  const raw = json?.[MV_POSES_KEY];
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const r = JSON.parse(raw) as MvPoseRecord;
    return r && typeof r.of === 'string' && r.poses && typeof r.poses === 'object' ? r : null;
  } catch {
    return null;
  }
}

/** the cut-outs to show (only known poses with a URL), null when there are none */
export function mvPosesOf(json: Record<string, unknown> | null | undefined): MvPoseSet | null {
  const r = mvPoseRecordOf(json);
  if (!r) return null;
  const out: MvPoseSet = {};
  for (const p of MV_POSES) {
    const u = r.poses[p];
    if (typeof u === 'string' && u) out[p] = u;
  }
  return Object.keys(out).length ? out : null;
}

/** the poses still to paint for a record (none made, tries left, not given up) */
export function mvPosesToMake(r: MvPoseRecord | null, look: string): MvPose[] {
  const same = r && r.of === look ? r : null;
  return MV_POSES.filter((p) => !same?.poses[p] && (same?.tries?.[p] ?? 0) < MV_POSE_TRIES && !same?.failed?.includes(p));
}
