/** onboardingJson key of the member's 3D head (removeLook drops every look.* record and every file URL inside it) */
export const HEAD3D_KEY = 'look.head3d';

export type Head3dStatus = 'queued' | 'making' | 'ready' | 'flagged' | 'failed';

/** the member's 3D head (design/spec/user-head-pipeline.md §4) */
export type Head3dRecord = {
  /** head version: the folder of its files (random, never the look URL) */
  v: string;
  /** the look (worn picture URL) it was made from: a new look = a new head */
  look: string;
  status: Head3dStatus;
  /** paid calls so far, per step */
  tries: Partial<Record<'front' | 'left' | 'back' | 'critic' | 'tripo', number>>;
  /** yen spent on this head (estimates for pictures, Tripo's own cost) */
  yen: number;
  r?: string;
  m?: string;
  s?: string;
  cards?: string;
  cover?: 'hijab' | 'turban' | null;
  /** why it was flagged / failed (shown on the admin list) */
  why?: string;
  madeAt?: string;
  /**
   * where the head sits (computed by the job on R, used for every tier: e2e 2026-12-19 fix (a)): the neck line as a fraction
   * of the head's height (scripts/head3d/neck.mjs), the eye measure of the clean front view, the size factor of the fit loop
   */
  fit?: { neckY: number; eyeY?: number; eyeFrac?: number; k?: number; measure?: import('@obolo/shared').HeadMeasure };
  /** the head before this one, kept for plaza snapshots still holding its URLs; removed at the next head or after 7 days */
  prev?: { v: string; until: string };
};

/** how long the previous head version stays (spec §4): plaza snapshots may still hold its URLs */
export const HEAD3D_GRACE_MS = 7 * 24 * 3600 * 1000;

export function head3dRecordOf(j: Record<string, unknown> | null | undefined): Head3dRecord | null {
  const v = j?.[HEAD3D_KEY];
  if (typeof v !== 'string') return null;
  try {
    const r = JSON.parse(v) as Head3dRecord;
    return r && typeof r.v === 'string' && typeof r.look === 'string' ? r : null;
  } catch {
    return null;
  }
}
