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
};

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
