import { HALF_TRIALS, type HalfTrial } from '@obolo/shared';
import { eq, sql } from 'drizzle-orm';
import type { Database } from '../db/db';
import { users } from '../db/schema';

/**
 * 半月編: the tutorial's once-keys (onboarding_json.half_made, a JSON string list) — each 中級 making is made once (no
 * 作り直す, M-R498/M-R502). Kept apart from the services (no Nest imports) so the job runner can give a key back when
 * a background making it paid for fails for good (the movie's MV, its cuts) without importing the half services.
 */
export const HALF_MADE_KEY = 'half_made';

export function readHalfMade(raw: string | undefined): HalfTrial[] {
  if (!raw) return [];
  try {
    const j = JSON.parse(raw) as unknown;
    return Array.isArray(j) ? (j.filter((x) => (HALF_TRIALS as readonly string[]).includes(x as string)) as HalfTrial[]) : [];
  } catch {
    return [];
  }
}

/** the once-key `trial` given back (the making failed: the member may make it again); never throws */
export async function releaseHalfTrial(db: Database, userId: string, trial: HalfTrial): Promise<void> {
  await db.write.transaction(async (tx) => {
    const [u] = await tx.select({ j: users.onboardingJson }).from(users).where(eq(users.id, userId)).for('update');
    const left = readHalfMade(u?.j?.[HALF_MADE_KEY]).filter((x) => x !== trial);
    await tx
      .update(users)
      .set({ onboardingJson: sql`jsonb_set(coalesce(${users.onboardingJson}, '{}'::jsonb), ARRAY[${HALF_MADE_KEY}]::text[], to_jsonb(${JSON.stringify(left)}::text), true)` })
      .where(eq(users.id, userId));
  });
}
