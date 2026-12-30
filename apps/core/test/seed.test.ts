import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertSeedAllowed, SEED_USERS, seedId, seedTest } from '../src/seed/seed';
import { INSIDE_COUNT, flyingPlan } from '../src/seed/mockAlign';
import { makeWorld, type World } from './setup';

const publicDir = resolve(__dirname, '../../web/public');
let w: World;
let first: Awaited<ReturnType<typeof seedTest>>;
beforeAll(async () => {
  w = await makeWorld();
  first = await seedTest(w.db, { now: w.clock(), publicDir });
});
afterAll(async () => void (await w.close()));

const count = async (t: string, where = 'true') => Number((await w.sql.query<{ n: string }>(`SELECT count(*)::text n FROM ${t} WHERE ${where}`)).rows[0].n);

describe('seed', () => {
  it('refuses to run outside CORE_ENV=test', () => {
    expect(() => assertSeedAllowed(undefined)).toThrow();
    expect(() => assertSeedAllowed('real')).toThrow(/CORE_ENV=test/);
    expect(() => assertSeedAllowed('test')).not.toThrow();
  });
  it('fills the cast (6 named users, the viewer and the SEED-PLAN extras), every row flagged test = true', async () => {
    expect(await count('users')).toBe(SEED_USERS.length);
    expect(SEED_USERS.length).toBeGreaterThanOrEqual(28);
    for (const t of ['users', 'friendships', 'plazas', 'media', 'works', 'work_versions']) expect(await count(t, 'NOT test'), t).toBe(0);
    expect(await count('users', `kind = 'test'`)).toBe(SEED_USERS.length);
    expect(SEED_USERS.map((u) => u.name).slice(0, 6)).toEqual(['ミオ', 'ソラ', 'ハル', 'ミナ', 'ユキ', 'リク']);
  });
  it('works per plaza = the web mock (inside + flying + 3 hidden extras): Jupiter art, Mercury song; plazas with at most 8 oshi', async () => {
    const since = new Date(w.clock().getTime() - 88 * 3600_000).toISOString();
    for (const u of SEED_USERS.filter((x) => INSIDE_COUNT[x.key])) {
      const id = seedId(`user:${u.key}`);
      const expectInside = INSIDE_COUNT[u.key];
      const expectFlying = flyingPlan(u.key).length;
      for (const [planet, kind, has] of [['jupiter', 'art', !!u.oshi.jupiter], ['mercury', 'song', !!u.oshi.mercury]] as const) {
        const all = await count('works', `owner_id = '${id}' AND kind = '${kind}'`);
        if (!has) { expect(all, `${u.key} ${planet}`).toBe(0); continue; }
        expect(all, `${u.key} ${planet}`).toBe(expectInside + expectFlying + 3);
        const ins = await count('works', `owner_id = '${id}' AND kind = '${kind}' AND posted_at <= '${since}' AND taken_back_at IS NULL AND check_state = 'ok'`);
        expect(ins, `${u.key} ${planet} inside`).toBe(expectInside);
      }
    }
    expect(await count('works', `owner_id = '${seedId('user:viewer')}'`)).toBe(0);
    expect(await count('plazas', `jsonb_array_length(oshi) > 8`)).toBe(0);
  });
  it('is idempotent: a second run changes no row count and no id', async () => {
    const before = await Promise.all(['users', 'friendships', 'plazas', 'media', 'works', 'work_versions'].map((t) => count(t)));
    const again = await seedTest(w.db, { now: w.clock(), publicDir });
    const after = await Promise.all(['users', 'friendships', 'plazas', 'media', 'works', 'work_versions'].map((t) => count(t)));
    expect(after).toEqual(before);
    expect(again.works).toBe(first.works);
  });
  it('has works inside and flying, and hidden extras (private, taken back, held)', async () => {
    const since = new Date(w.clock().getTime() - 88 * 3600_000).toISOString();
    const flying = await count('works', `posted_at > '${since}'`);
    expect(flying).toBeGreaterThan(0);
    expect(await count('works', 'posted_at IS NULL')).toBeGreaterThan(0);
    expect(await count('works', 'taken_back_at IS NOT NULL')).toBeGreaterThan(0);
    expect(await count('works', `check_state = 'held'`)).toBeGreaterThan(0);
  });
  it('writes a media manifest: key -> public source file, deterministic keys under m/<shard>/<ownerId>/', () => {
    expect(first.manifest.length).toBeGreaterThan(0);
    for (const m of first.manifest) {
      expect(m.key).toMatch(/^m\/[0-9a-f]{2}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|mp3)$/);
      expect(m.bytes).toBeGreaterThan(0); // the source file exists in apps/web/public
      expect(m.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
  it('Saturn voices: 3 per member (not the viewer), every genre covered, short text, at most 60 s, some inside 88 h and some older', async () => {
    const mine = (await w.sql.query<{ n: string }>(`SELECT count(*)::text n FROM works WHERE kind = 'voice'`)).rows[0].n;
    expect(Number(mine)).toBe((SEED_USERS.length - 1) * 3);
    expect(await count('works', `kind = 'voice' AND owner_id = '${seedId('user:viewer')}'`)).toBe(0);
    const g = await w.sql.query<{ genre: string }>(`SELECT DISTINCT genre FROM works WHERE kind = 'voice'`);
    expect(g.rows.map((r) => r.genre).sort()).toEqual(['fan', 'food', 'game', 'murmur', 'pet', 'retire', 'vent', 'voiceplay']);
    const v = await w.sql.query<{ t: string | null; sec: number }>(`SELECT v.payload->>'text' t, (v.payload->>'sec')::int sec FROM work_versions v JOIN works x ON x.id = v.work_id WHERE x.kind = 'voice'`);
    for (const r of v.rows) {
      expect(r.t && r.t.length > 0 && [...r.t].length <= 140).toBe(true);
      expect(r.t).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(r.sec).toBeLessThanOrEqual(60);
    }
    const since = new Date(w.clock().getTime() - 88 * 3600_000).toISOString();
    expect(await count('works', `kind = 'voice' AND posted_at > '${since}'`)).toBeGreaterThan(0);
    expect(await count('works', `kind = 'voice' AND posted_at <= '${since}'`)).toBeGreaterThan(0);
  });
  it('uses fictional names only and no emoji or "AI" word in any visible text', async () => {
    const rows = await w.sql.query<{ t: string }>(`SELECT display_name t FROM users UNION ALL SELECT title FROM works UNION ALL SELECT (jsonb_array_elements(oshi)->>'word') FROM plazas`);
    for (const r of rows.rows) {
      expect(r.t).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(r.t).not.toMatch(/\bAI\b/i);
    }
  });
});
