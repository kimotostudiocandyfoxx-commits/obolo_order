import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertSeedAllowed, SEED_USERS, seedId, seedTest } from '../src/seed/seed';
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
  it('fills 6 named users + 1 viewer, every row flagged test = true', async () => {
    expect(await count('users')).toBe(7);
    for (const t of ['users', 'friendships', 'plazas', 'media', 'works', 'work_versions']) expect(await count(t, 'NOT test'), t).toBe(0);
    expect(await count('users', `kind = 'test'`)).toBe(7);
    expect(SEED_USERS.map((u) => u.name).slice(0, 6)).toEqual(['ミオ', 'ソラ', 'ハル', 'ミナ', 'ユキ', 'リク']);
  });
  it('12-20 works per user per planet (Jupiter art, Mercury song), plazas with at most 8 oshi', async () => {
    for (const u of SEED_USERS.filter((x) => x.works)) {
      const id = seedId(`user:${u.key}`);
      const j = await count('works', `owner_id = '${id}' AND kind = 'art'`);
      expect(j, u.key).toBeGreaterThanOrEqual(12);
      expect(j).toBeLessThanOrEqual(20);
      if (u.oshi.mercury) {
        const m = await count('works', `owner_id = '${id}' AND kind = 'song'`);
        expect(m, u.key).toBeGreaterThanOrEqual(12);
        expect(m).toBeLessThanOrEqual(20);
      } else expect(await count('works', `owner_id = '${id}' AND kind = 'song'`)).toBe(0);
    }
    expect(await count('plazas', `jsonb_array_length(oshi) > 8`)).toBe(0);
  });
  it('is idempotent: a second run changes no row count and no id', async () => {
    const before = await Promise.all(['users', 'friendships', 'plazas', 'media', 'works', 'work_versions'].map((t) => count(t)));
    const again = await seedTest(w.db, { now: w.clock(), publicDir });
    const after = await Promise.all(['users', 'friendships', 'plazas', 'media', 'works', 'work_versions'].map((t) => count(t)));
    expect(after).toEqual(before);
    expect(again.works).toBe(first.works);
  });
  it('has works inside and flying, a boundary work, and hidden extras (private, taken back, held)', async () => {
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
      expect(m.key).toMatch(/^m\/[0-9a-f]{2}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|mp3)$/);
      expect(m.bytes).toBeGreaterThan(0); // the source file exists in apps/web/public
      expect(m.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });
  it('uses fictional names only and no emoji or "AI" word in any visible text', async () => {
    const rows = await w.sql.query<{ t: string }>(`SELECT display_name t FROM users UNION ALL SELECT title FROM works UNION ALL SELECT (jsonb_array_elements(oshi)->>'word') FROM plazas`);
    for (const r of rows.rows) {
      expect(r.t).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(r.t).not.toMatch(/\bAI\b/i);
    }
  });
});
