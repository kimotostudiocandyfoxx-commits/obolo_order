import ANGLES from './acAngles.json';

/**
 * Client 2026-12-11 (背景を全部 AC の絵のタッチに / 喋るキャラが替わるたびに、そのキャラがいて自然なアングルの背景に):
 * the story's places repainted in the AC touch, each as a base plate plus one camera angle per speaker (shot /
 * reverse shot), all people-free (the figures are composited). A still listed here is drawn as its place's plate —
 * the one for whoever speaks now, else the base. design/style-ac/bg/angles.json is the plan; acAngles.json is what
 * was painted (scripts/bg-plates.py writes it with the pictures, public/onboarding/ac/<id>.jpg).
 */
type Place = { base: string; by?: Record<string, string> };
const A = ANGLES as unknown as { stills: Record<string, string | { place: string; angle?: string }>; places: Record<string, Place>; speakers: Record<string, string> };

/** off with NEXT_PUBLIC_AC_STORY_BG=off (the old stills) */
const ON = process.env.NEXT_PUBLIC_AC_STORY_BG !== 'off';

/** the speaker's angle key: KIMORIN → kimorin, バティ → bati, a joint line or an unknown one → none (the base) */
export function speakerKey(who: string | undefined | null): string | null {
  if (!who) return null;
  return A.speakers[who] ?? null;
}

/** the AC plate for a story still (a still name like `ac/moonhall-kimorin`, drawn by stillUrl), or null: not repainted */
export function acBackdrop(still: string | null | undefined, who?: string | null): string | null {
  if (!ON || !still) return null;
  const s = A.stills[still];
  if (!s) return null;
  const { place, angle } = typeof s === 'string' ? { place: s, angle: undefined } : s;
  const p = A.places[place];
  if (!p) return null;
  const k = speakerKey(who);
  const id = (k && p.by?.[k]) || angle || p.base;
  return `ac/${id}`;
}

/** every still that has an AC plate (tests, the review page) */
export const AC_STILLS: readonly string[] = ON ? Object.keys(A.stills) : [];
