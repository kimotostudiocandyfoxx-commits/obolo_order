import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { friendships, users } from '../src/db/schema';
import { scanOldTesters } from '../src/admin/testerScan';
import { castIdOf } from '../src/cast/roster';
import { makeWorld, type World } from './setup';

/** the read-only "old testers without a list" scan (SEED-PLAN.md section 7b): masks, owner marking, proposal = everyone else, and every safety stop */
let w: World;
const NOW = new Date('2026-12-30T00:00:00Z');
beforeAll(async () => { w = await makeWorld({ start: '2026-12-29T12:00:00Z' }); });
afterAll(async () => void (await w.close()));
const mk = async (name: string, created: string, x: Partial<typeof users.$inferInsert> = {}) => {
  const id = await w.user(name, { kind: 'member', test: false, createdAt: new Date(created), lastSeenAt: null, ...x });
  await w.db.update(users).set({ createdAt: new Date(created) }).where(eq(users.id, id));
  return id;
};
const scan = (o: { owners: string[]; cutoffDay?: string; maxOthers?: number }) => scanOldTesters(w.db, { ownerPrefixes: o.owners.map((i) => i.slice(0, 8)), cutoffDay: o.cutoffDay ?? '2026-12-28', maxOthers: o.maxOthers, now: NOW });

describe('the scan', () => {
  it('lists masked rows, marks the owner, proposes everyone else when every stop passes', async () => {
    const owner = await mk('owner', '2026-12-01T00:00:00Z');
    const t1 = await mk('old-tester-1', '2026-11-20T00:00:00Z');
    const t2 = await mk('old-tester-2', '2026-11-21T00:00:00Z', { avatarKind: 'animal', avatarId: 'cat', memberColor: 'sky', avatarLook: 'soft', avatarRobe: 'ombre' });
    const r = await scan({ owners: [owner] });
    expect(r.safe, r.stops.join('; ')).toBe(true);
    expect(r.owners).toBe(1);
    expect(r.proposed.sort()).toEqual([t1.slice(0, 8), t2.slice(0, 8)].sort());
    expect(r.counts).toMatchObject({ total: 3, owners: 1, proposed: 2 });
    const row = r.rows.find((x) => x.id8 === t2.slice(0, 8))!;
    expect(row).toMatchObject({ created: '2026-11-21', avatar: 'cat/sky/soft/ombre', owner: false });
    expect(r.rows.find((x) => x.owner)!.id8).toBe(owner.slice(0, 8));
    // masked: no name, no full id, no e-mail anywhere in the output
    const text = JSON.stringify(r);
    expect(text).not.toContain(t1); expect(text).not.toMatch(/old-tester|@/);
  });
  it('safety stops: no owner found, an account on or after the cutoff, recently seen, paid orders, two ordinary members who are friends, too many accounts', async () => {
    const owner = await mk('owner-b', '2026-12-01T00:00:00Z');
    expect((await scanOldTesters(w.db, { ownerPrefixes: ['ffffffff'], cutoffDay: '2026-12-28', now: NOW })).safe).toBe(false);
    const late = await mk('late', '2026-12-29T01:00:00Z');
    let r = await scan({ owners: [owner] });
    expect(r.safe).toBe(false); expect(r.proposed).toEqual([]);
    expect(r.stops.join(' ')).toContain(`${late.slice(0, 8)} was created on 2026-12-29`);
    await w.db.update(users).set({ status: 'deleted' }).where(eq(users.id, late)); // a closed account is not a proposal
    r = await scan({ owners: [owner] });
    expect(r.stops.join(' ')).not.toContain(late.slice(0, 8));
    const seen = await mk('seen-recently', '2026-11-01T00:00:00Z', { lastSeenAt: new Date('2026-12-29T09:00:00Z') });
    expect((await scan({ owners: [owner] })).stops.join(' ')).toContain(`${seen.slice(0, 8)} was last seen 2026-12-29`);
    await w.db.update(users).set({ lastSeenAt: null }).where(eq(users.id, seen));
    await w.sql.query(`INSERT INTO orders (id, user_id, provider, kind, amount_yen, mana_tenths, tax_rate_bps, tax_yen, status, idempotency_key, livemode, test) VALUES ($1, $2, 'fake', 'topup_gem', 100, 10, 1000, 9, 'paid', 'k1', false, true)`, ['11111111-1111-4111-8111-111111111111', seen]);
    expect((await scan({ owners: [owner] })).stops.join(' ')).toContain('paid order');
    await w.sql.query('DELETE FROM orders');
    const a = await mk('pal-a', '2026-11-02T00:00:00Z'), b = await mk('pal-b', '2026-11-03T00:00:00Z');
    await w.friends(a, b);
    expect((await scan({ owners: [owner] })).stops.join(' ')).toContain('friends with each other');
    await w.db.delete(friendships);
    expect((await scan({ owners: [owner] })).safe).toBe(true);
    expect((await scan({ owners: [owner], maxOthers: 2 })).stops.join(' ')).toContain('more than the limit 2');
  });
  it('the owner\'s friends and the demo cast are not proposed; a bad cutoff is refused; the scan writes nothing', async () => {
    const owner = await mk('owner-c', '2026-12-01T00:00:00Z');
    const castId = castIdOf('hina', 0);
    await w.db.insert(users).values({ id: castId, displayName: 'Hina', kind: 'member', test: false, createdAt: new Date('2026-12-10T00:00:00Z') }).onConflictDoNothing();
    await w.friends(owner, castId);
    const before = Number((await w.sql.query<{ n: string }>('SELECT count(*)::text n FROM users')).rows[0].n);
    const r = await scan({ owners: [owner] });
    expect(r.rows.find((x) => x.id8 === castId.slice(0, 8))!.cast).toBe(true);
    expect(r.proposed).not.toContain(castId.slice(0, 8));
    await expect(scanOldTesters(w.db, { ownerPrefixes: [owner.slice(0, 8)], cutoffDay: 'tomorrow', now: NOW })).rejects.toThrow(/cutoffDay/);
    expect(Number((await w.sql.query<{ n: string }>('SELECT count(*)::text n FROM users')).rows[0].n)).toBe(before);
  });
});
