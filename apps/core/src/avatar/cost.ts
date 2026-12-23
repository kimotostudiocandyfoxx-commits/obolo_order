import { eq, sql } from 'drizzle-orm';
import type { Db } from '../db/db';
import { figureJobs, head3dJobs, users } from '../db/schema';

/**
 * WHAT ONE MEMBER'S AVATAR HAS COST SO FAR, from the providers' own cost fields (stage 3B round 4; the settlement of the avatar charge reads this).
 * Every job that spent money counts, FAILED ONES AND RE-ROLLS INCLUDED (a re-roll inside an adapter is summed into its job; a failed job keeps what it paid before failing), so the member's
 * charge can be actual cost x 1.08 and a failure can be refunded automatically by whoever settles: `totalYen` is what was really spent, `chargeableYen` only what a SUCCESSFUL job cost.
 * All values in yen (the jobs store hundredths of a yen).
 */
export interface AvatarCost {
  figureYen: number;
  head3dYen: number;
  /** the robe repaint (users.robe_figure.yen) */
  robeYen: number;
  totalYen: number;
  /** the yen spent by jobs that ended 'ready' (the settlement's base when failures are refunded) */
  chargeableYen: number;
  /** per job, newest first: what each cost and how it ended, for the audit log */
  jobs: Array<{ kind: 'figure' | 'head3d'; id: string; state: string; yen: number; attempts: number; at: Date }>;
}

export async function avatarCost(db: Db, userId: string): Promise<AvatarCost> {
  const [fj, hj, [u]] = await Promise.all([
    db.select({ id: figureJobs.id, state: figureJobs.state, c: figureJobs.costCents, a: figureJobs.attempts, at: figureJobs.createdAt }).from(figureJobs).where(eq(figureJobs.userId, userId)),
    db.select({ id: head3dJobs.id, state: head3dJobs.state, c: head3dJobs.costCents, a: head3dJobs.attempts, at: head3dJobs.createdAt }).from(head3dJobs).where(eq(head3dJobs.userId, userId)),
    db.select({ r: sql<number>`coalesce(((${users.robeFigure}->>'yen'))::numeric, 0)::float` }).from(users).where(eq(users.id, userId)).limit(1),
  ]);
  const jobs = [
    ...fj.map((j) => ({ kind: 'figure' as const, id: j.id, state: j.state, yen: (j.c ?? 0) / 100, attempts: j.a ?? 0, at: j.at })),
    ...hj.map((j) => ({ kind: 'head3d' as const, id: j.id, state: j.state, yen: (j.c ?? 0) / 100, attempts: j.a ?? 0, at: j.at })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  const sum = (f: (j: (typeof jobs)[number]) => boolean) => +jobs.filter(f).reduce((s, j) => s + j.yen, 0).toFixed(2);
  const robeYen = +(u?.r ?? 0).toFixed(2);
  const figureYen = sum((j) => j.kind === 'figure'), head3dYen = sum((j) => j.kind === 'head3d');
  return { figureYen, head3dYen, robeYen, totalYen: +(figureYen + head3dYen + robeYen).toFixed(2), chargeableYen: +(sum((j) => j.state === 'ready') + robeYen).toFixed(2), jobs };
}

/** how much more this member's avatar may still spend: the shared per-person cap (AVATAR_USER_CAP_YEN, figure + head + robe together) minus what it has cost */
export async function avatarRoomYen(db: Db, cap: number, userId: string): Promise<number> {
  return Math.max(0, +(cap - (await avatarCost(db, userId)).totalYen).toFixed(2));
}
