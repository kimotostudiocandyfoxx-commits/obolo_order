import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../config';
import { PLANET_FIGURE_PROMPT_VERSION } from '@obolo/ai';
import { PAINTED_PLANET_FIGURES } from '@obolo/shared';
import { Database } from '../db/db';
import { ChibiBackfillController } from './chibi-backfill.controller';
import { versionKey } from './figures';

/**
 * The planets' readiness report and the figure backfills' own SQL, on a real Postgres with every migration applied.
 * Skipped without one:  TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/obolo npx vitest run src/look/readiness.pg.test.ts
 * (an empty database made from apps/api/drizzle/*.sql; the test only writes rows it removes again).
 */
const URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!URL)('GET /admin/planets-readiness on Postgres (M-R326)', () => {
  let db: Database;
  const ids: string[] = [];
  const cfg = { ADMIN_TOKEN: 't' } as unknown as AppConfig;
  const kv = { incr: async () => 1, get: async () => null, set: async () => undefined } as never;
  const calls: string[] = [];
  const figures = {
    recut: async (id: string) => (calls.push(`recut:${id}`), { checked: 1, changed: 1, holes: 1, failed: 0, eaten: 0 }),
    repaintOld: async (id: string) => (calls.push(`repaint:${id}`), { repainted: 1, failed: 0, painted: 1 }),
  } as never;
  const req = { protocol: 'https', get: () => 'api' } as never;
  let c: ChibiBackfillController;

  const user = async (name: string, look: string | null, figuresJson: unknown, voice: string | null = null) => {
    const r = (await db.write.execute(
      sql`INSERT INTO users (email, handle, display_name, avatar_url, planet_figures, voice_self_id) VALUES (${`${name}@readiness.test`}, ${`rd_${name}`}, ${name}, ${look}, ${figuresJson ? JSON.stringify(figuresJson) : null}::jsonb, ${voice}) RETURNING id`,
    )) as unknown as { rows: { id: string }[] };
    ids.push(r.rows[0].id);
    return r.rows[0].id;
  };
  const ALL = (extra: Record<string, string> = {}) => ({
    ...Object.fromEntries(['saturnChibi', 'saturnBall', 'jupiter', 'mercury', 'mars', 'venus', 'uranus', 'pluto', 'neptune'].flatMap((f) => [[f, `https://x/${f}.png`], [`${f}#cut`, '3:colour']])),
    'jupiter#wings': '20,76',
    // the figures painted on the prompt of now carry its version (PLANET_FIGURE_PROMPT_VERSION; since the Seedream minis of
    // 2026-12-12 every painted figure has one, so a member painted before them counts as an old prompt)
    ...Object.fromEntries(Object.entries(PLANET_FIGURE_PROMPT_VERSION).map(([f, v]) => [versionKey(f as never), String(v)])),
    ...extra,
  });

  beforeAll(async () => {
    db = new Database({ DATABASE_URL: URL!, DB_POOL_MAX: 2 } as AppConfig);
    await db.write.execute(sql`DELETE FROM users WHERE email LIKE '%@readiness.test'`);
    c = new ChibiBackfillController(db, {} as never, cfg, kv, figures, {} as never, {} as never, {} as never);
  });
  afterAll(async () => {
    for (const t of ['planet_posts', 'songs', 'games']) await db.write.execute(sql`DELETE FROM ${sql.raw(t)} WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@readiness.test')`);
    await db.write.execute(sql`DELETE FROM users WHERE email LIKE '%@readiness.test'`);
    await db.close();
  });

  it('counts what is not ready, and the backfills pick exactly those members', async () => {
    const before = await c.readiness('t', '1.1.1.1');
    // ready: every figure of the look worn now, cut by the checked cut, wings measured, Mars on the prompt of now
    await user('ready', 'https://x/a.png', { 'https://x/a.png': ALL() });
    // a look but no figures at all
    await user('none', 'https://x/b.png', null);
    // figures of before: no cut mark, no wing cut, the Saturn chibi on the prompt of before; and an older look kept the same way
    const old = await user('old', 'https://x/c.png', {
      'https://x/c.png': Object.fromEntries(['saturnChibi', 'saturnBall', 'jupiter', 'mercury', 'mars', 'venus', 'uranus', 'pluto', 'neptune'].map((f) => [f, `https://x/${f}.png`])),
      'https://x/c0.png': { saturnChibi: 'https://x/s0.png', 'saturnChibi#cut': 'r2' },
    });
    // a re-cut that failed its checks, a painting whose cut failed every retry (not shown), a Saturn chibi repaint that failed
    await user('marked', 'https://x/d.png', { 'https://x/d.png': ALL({ 'venus#cut': 'x2:area+shape', 'pluto#cutfail': 'colour:shape|model:area', 'saturnChibi#v': '2x' }) });
    // client 2026-11-29: Uranus and Mercury cut before the paper-gap check (CUT_VERSION 3) are cut again
    const gapOld = await user('gapold', 'https://x/f.png', { 'https://x/f.png': ALL({ 'uranus#cut': '2:colour', 'mercury#cut': 'r2', 'pluto#cut': '2:colour' }) });
    const noPluto = ALL({ 'pluto#cutfail': 'colour:shape|model:area|repaint:vision|repaint2:area' });
    delete (noPluto as Record<string, string>).pluto;
    await user('hidden', 'https://x/e.png', { 'https://x/e.png': noPluto });
    // a game without tags; a Mercury song of a member with a voice, its title not read
    const voiced = await user('voiced', null, null, 'voice-1');
    await db.write.execute(sql`INSERT INTO games (user_id, title) VALUES (${voiced}, 'g')`);
    const s = (await db.write.execute(
      sql`INSERT INTO songs (user_id, title, phrases_json, mix_json, direction_json, mix_url, seconds, design_json, instrumental_url) VALUES (${voiced}, 'うた', '[]', '{}', '{}', 'https://x/s.m4a', 60, '{}', 'https://x/i.m4a') RETURNING id`,
    )) as unknown as { rows: { id: string }[] };
    await db.write.execute(sql`INSERT INTO planet_posts (user_id, planet, kind, url, title, source_id) VALUES (${voiced}, 'mercury', 'song', 'https://x/s.m4a', 'うた', ${s.rows[0].id})`);

    const r = await c.readiness('t', '1.1.1.1');
    const d = (k: keyof typeof r.figures) => r.figures[k] - before.figures[k];
    expect(r.ready).toBe(false);
    expect(r.membersWithLook - before.membersWithLook).toBe(6);
    expect(d('membersMissing')).toBe(2); // none, hidden (its Pluto)
    expect(d('membersWithNone')).toBe(1);
    // client 2026-11-29: the figures missing (none: every painted one; hidden: its Pluto), who would come without a face, the cost
    // (client 2026-12-04: Mercury and Mars are no longer painted figures — their ship and rider are their own jobs — so seven, not nine)
    const N = PAINTED_PLANET_FIGURES.length;
    expect(d('figuresMissing')).toBe(N + 1);
    expect(d('membersWithoutFace')).toBe(2);
    expect(d('paintEstimateYen')).toBe(Math.round((before.figures.membersWithNone + 1) * 19 + Math.max(0, before.figures.figuresMissing + N + 1 - (before.figures.membersWithNone + 1) * N) * 2.4) - before.figures.paintEstimateYen);
    expect(d('membersToRecut')).toBe(2); // old, gapold (its Uranus and Mercury; Pluto has no gap check)
    expect(d('figuresToRepaint')).toBe(1); // marked: venus x2
    expect(d('cutFailures')).toBe(1); // hidden's Pluto (marked's Pluto is shown: an older failure)
    expect(d('oldPrompt')).toBe(1); // old's Saturn chibi and ball (marked's '2x' was tried)
    expect(d('oldPromptOtherLooks')).toBe(1); // old's other look
    expect(d('wingsNotMeasured')).toBe(1);
    expect(r.worksWithoutTags.game - before.worksWithoutTags.game).toBe(1);
    expect(r.worksWithoutTags.planet_post - before.worksWithoutTags.planet_post).toBe(1);
    expect(r.songsWithoutTitleVoice - before.songsWithoutTitleVoice).toBe(1);

    // the backfills' own picks (the service is a stand-in: only who is picked matters here)
    const recut = await c.recut('t', '1.1.1.1', req, '200');
    expect(calls.filter((x) => x.startsWith('recut:') && ids.includes(x.slice(6)))).toEqual([`recut:${old}`, `recut:${gapOld}`]);
    expect(recut.members).toBeGreaterThanOrEqual(1);
    await c.repaint('t', '1.1.1.1', req, '100');
    expect(calls.filter((x) => x.startsWith('repaint:') && ids.includes(x.slice(8)))).toEqual([`repaint:${old}`]);
  });
});
