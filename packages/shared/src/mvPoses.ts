/**
 * M-R398 (client 2026-12-02): a member's pose pictures for the Saturn MV (day 3, D04-S002) — their persona (the look
 * decided on day 2) painted once in each pose on flat green, cut out (the green key of
 * design/mv-art/saturn-mv-production.md) and stored. The MV draws the user's six and, for the person they invited,
 * their inviter's four (the inviter's own pictures as a user: `cheer` is painted for that too). No pictures (not made
 * yet, or failed): the MV plays without them.
 */
export const MV_POSES = ['dance', 'jump', 'run', 'smile', 'surprised', 'wave', 'cheer'] as const;
export type MvPose = (typeof MV_POSES)[number];
/** a member's cut-outs by pose (missing ones are simply not drawn) */
export type MvPoseSet = Partial<Record<MvPose, string>>;

/** the painter: Seedream 5.0 Flash on Runware (the production notes; ~3 yen a picture) */
export const MV_POSE_MODEL = 'bytedance:seedream@5.0-flash';
/** painted 9:16 (the samples were 1080x1920) */
export const MV_POSE_SIZE: readonly [number, number] = [1080, 1920];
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
