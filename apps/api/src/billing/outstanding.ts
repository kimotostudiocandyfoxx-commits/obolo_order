import { sql } from 'drizzle-orm';
import type { Database } from '../db/db';

/**
 * Client 2026-11-29: the owner watches the ¥10M prepaid-instrument threshold (資金決済法: unused prepaid value at the
 * base dates, 1 yen = 1 mana). Admin only (GET /admin/mana/outstanding).
 *  - purchased: mana bought with money (reason 'purchase': the gems, through Stripe or KOMOJU);
 *  - monthly: the months' mana that came with a paid subscription or a pass (reason 'monthly_grant');
 *  - granted: everything else still held (the inviter's gem, tester / admin grants, refunds …).
 * A balance is one number, so how much of it is still "purchased" is an assumption: spending is taken from the free
 * mana first, then the monthly mana, then the purchased mana — the purchased figure is the upper bound (conservative
 * for the threshold). purchased + monthly + granted = the sum of all balances.
 */
export interface OutstandingMana {
  at: string;
  members: number;
  total: number;
  purchased: number;
  monthly: number;
  granted: number;
  /** purchased + monthly: what was paid for */
  paid: number;
}

export async function outstandingMana(db: Database, now = new Date()): Promise<OutstandingMana> {
  const r = await db.read.execute(sql`
    with t as (
      select user_id,
             greatest(sum(case when reason = 'purchase' then delta else 0 end), 0) as bought,
             greatest(sum(case when reason = 'monthly_grant' then delta else 0 end), 0) as monthly
        from mana_ledger group by user_id
    ), b as (
      select w.mana_balance as bal,
             least(w.mana_balance, coalesce(t.bought, 0)) as p,
             coalesce(t.monthly, 0) as m
        from wallets w left join t on t.user_id = w.user_id
       where w.mana_balance > 0
    )
    select count(*)::int as members,
           coalesce(sum(bal), 0)::bigint as total,
           coalesce(sum(p), 0)::bigint as purchased,
           coalesce(sum(least(bal - p, m)), 0)::bigint as monthly
      from b`);
  const row = (r.rows[0] ?? {}) as Record<string, unknown>;
  const total = Number(row.total ?? 0);
  const purchased = Number(row.purchased ?? 0);
  const monthly = Number(row.monthly ?? 0);
  return { at: now.toISOString(), members: Number(row.members ?? 0), total, purchased, monthly, granted: total - purchased - monthly, paid: purchased + monthly };
}
