import sharp from 'sharp';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../config';
import { Database } from '../db/db';
import { KEPT_KEY, keptOf } from './kept';
import { clearDerived, paintedStandee, REPAINT_R75_KEY, RepaintR75Service } from './repaint-r75';

/**
 * The one-time repair of the looks picked between R74 and R75 (client 2026-12-10), on a real Postgres with every
 * migration applied. Skipped without one:
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/obolo npx vitest run src/look/repaint-r75.pg.test.ts
 */
const URL = process.env.TEST_DATABASE_URL;

describe('clearDerived / paintedStandee (pure)', () => {
  const look = 'https://m/look.png';
  const j = {
    'gacha.self': '1',
    'look.standee': 'https://m/neo-standee.png',
    'look.standee.of': look,
    'look.chibi': 'https://m/neo-chibi.png',
    'look.chibi.of': look,
    'look.back': 'https://m/neo-back.png',
    'look.back.of': look,
    'talk.me': JSON.stringify({ of: look, faces: {} }),
    [KEPT_KEY]: JSON.stringify({ [look]: { standee: 'a', chibi: 'b', back: 'c', talk: 'd', tries: { standee: 1, chibi: 1, back: 1, talk: 1 } }, 'https://m/old.png': { standee: 'keep' } }),
    other: 'x',
  };
  it('clears only the worn look’s derived pictures, their kept copies and tries; other looks stay', () => {
    const out = clearDerived(j, look);
    for (const k of ['look.standee', 'look.standee.of', 'look.chibi', 'look.chibi.of', 'look.back', 'look.back.of', 'talk.me']) expect(out[k]).toBeUndefined();
    expect(out.other).toBe('x');
    const kept = keptOf(out);
    expect(kept[look]).toEqual({ tries: {} });
    expect(kept['https://m/old.png']).toEqual({ standee: 'keep' });
  });
  it('a painted standee of the worn look, a gacha pull: the repair is for it; the look as its own standee is not', () => {
    expect(paintedStandee(j, look)).toBe('https://m/neo-standee.png');
    expect(paintedStandee({ ...j, 'look.standee': look }, look)).toBeNull();
    expect(paintedStandee({ ...j, 'gacha.self': '' }, look)).toBeNull();
    expect(paintedStandee({ ...j, 'look.standee.of': 'https://m/other.png' }, look)).toBeNull();
  });
});

describe.skipIf(!URL)('the R74–R75 look repair on Postgres', () => {
  let db: Database;
  const enq: string[] = [];
  let tall: Buffer;
  let wide: Buffer;
  const bytes = new Map<string, Buffer>();
  const media = { bytesByUrl: async (_u: string, url: string) => bytes.get(url) ?? null } as never;
  const queue = { enqueue: async (_n: string, p: { userId: string }) => void enq.push(p.userId) } as never;
  const kv = { incr: async () => 1 } as never;
  const cfg = { PUBLIC_API_URL: 'https://api' } as unknown as AppConfig;
  const at = (iso: string) => new Date(iso);

  const make = async (name: string, look: string, standeeAt: string, o: { gacha?: boolean; full?: boolean } = {}) => {
    bytes.set(look, o.full === false ? wide : tall);
    const j: Record<string, string> = {
      ...(o.gacha === false ? {} : { 'gacha.self': '1' }),
      'look.standee': `${look}-standee`,
      'look.standee.of': look,
      'look.chibi': `${look}-chibi`,
      'look.chibi.of': look,
      'look.back': `${look}-back`,
      'look.back.of': look,
      'talk.me': JSON.stringify({ of: look }),
    };
    const r = (await db.write.execute(
      sql`INSERT INTO users (email, handle, display_name, avatar_url, onboarding_json) VALUES (${`${name}@r75.test`}, ${`r75_${name}`}, ${name}, ${look}, ${JSON.stringify(j)}::jsonb) RETURNING id`,
    )) as unknown as { rows: { id: string }[] };
    const id = r.rows[0].id;
    await db.write.execute(
      sql`INSERT INTO media_objects (user_id, kind, mime, size_bytes, storage, key, url, created_at, updated_at) VALUES (${id}, 'avatar', 'image/png', 1, 'db', ${`k-${name}`}, ${`${look}-standee`}, ${at(standeeAt)}, ${at(standeeAt)})`,
    );
    return id;
  };
  const story = async (id: string) => ((await db.write.execute(sql`SELECT onboarding_json AS j FROM users WHERE id = ${id}`)) as unknown as { rows: { j: Record<string, string> }[] }).rows[0].j;

  beforeAll(async () => {
    db = new Database({ DATABASE_URL: URL!, DB_POOL_MAX: 2 } as AppConfig);
    await db.write.execute(sql`DELETE FROM media_objects WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@r75.test')`);
    await db.write.execute(sql`DELETE FROM users WHERE email LIKE '%@r75.test'`);
    // a full-body cut-out (taller than wide, transparent around) and a square portrait
    tall = await sharp({ create: { width: 400, height: 1000, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: await sharp({ create: { width: 200, height: 900, channels: 4, background: { r: 200, g: 40, b: 40, alpha: 1 } } }).png().toBuffer(), left: 100, top: 50 }])
      .png()
      .toBuffer();
    wide = await sharp({ create: { width: 1000, height: 1000, channels: 3, background: { r: 120, g: 120, b: 200 } } }).png().toBuffer();
  });
  afterAll(async () => {
    await db.write.execute(sql`DELETE FROM media_objects WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@r75.test')`);
    await db.write.execute(sql`DELETE FROM users WHERE email LIKE '%@r75.test'`);
    await db.close();
  });

  it('fixes exactly the full-body gacha looks whose standee was painted in the window; once only', async () => {
    const inWin = await make('inwin', 'https://m/a.png', '2026-12-09T23:40:00Z');
    const before = await make('before', 'https://m/b.png', '2026-12-09T20:00:00Z');
    const after = await make('after', 'https://m/c.png', '2026-12-10T00:10:00Z');
    const neo = await make('neo', 'https://m/d.png', '2026-12-09T23:40:00Z', { gacha: false });
    const portrait = await make('portrait', 'https://m/e.png', '2026-12-09T23:40:00Z', { full: false });
    const svc = new RepaintR75Service(db, media, queue, kv, cfg);

    expect(await svc.run({ dry: true })).toMatchObject({ fixed: 1 });
    expect(enq).toEqual([]);
    expect((await story(inWin))['look.standee']).toBeDefined();

    const r = await svc.run();
    expect(r.fixed).toBe(1);
    expect(enq).toEqual([inWin]);
    const j = await story(inWin);
    expect(j['look.standee']).toBeUndefined();
    expect(j['look.chibi']).toBeUndefined();
    expect(j['look.back']).toBeUndefined();
    expect(j['talk.me']).toBeUndefined();
    expect(j[REPAINT_R75_KEY]).toBe('1');
    for (const id of [before, after, neo, portrait]) expect((await story(id))['look.standee']).toBeDefined();

    // idempotent: the account is marked, nothing more happens
    expect((await svc.run()).fixed).toBe(0);
    expect(enq).toEqual([inWin]);
  });
});
