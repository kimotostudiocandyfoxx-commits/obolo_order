import { loadAdminConfig } from '../config';
import { connect } from '../db/db';
import { sweepAll } from './expiry';

/**
 * ADMIN JOB: expires mana that passed its date (the same sweep as POST /v1/admin/mana/sweep). Nothing schedules it today; the owner can add a Cloud Scheduler entry later
 * (Cloud Run job obolo-core-admin, `--args=dist/money/sweepCli.js`). Safe to run any number of times.
 */
export async function sweepMain(env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const cfg = loadAdminConfig(env);
  const h = connect(cfg.DATABASE_URL, 2);
  try {
    const months = Math.min(6, Math.max(1, Number(env.EXPIRY_MONTHS ?? 6) || 6));
    let total = { lots: 0, tenths: 0 };
    for (let i = 0; i < 20; i++) {
      const r = await sweepAll(h.db, { test: cfg.CORE_ENV === 'test', now: new Date(), monthlyBuysWorks: true, expiryMonths: months }, 500);
      total = { lots: total.lots + r.lots, tenths: total.tenths + r.tenths };
      if (!r.more) break;
    }
    console.log(JSON.stringify(total));
  } finally {
    await h.close();
  }
}
if (require.main === module) sweepMain().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
