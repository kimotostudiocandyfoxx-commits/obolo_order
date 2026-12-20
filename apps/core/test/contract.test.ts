import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HeadDto, MeDto, PlazaDto, PlazaListDto, WorkDto, WorksPageDto, FlyingDto, ApiErrorBody, FLY_MS } from '@obolo/core-types';
import { seedId, seedTest } from '../src/seed/seed';
import { makeWorld, type World } from './setup';

/**
 * Response contract of the M1 read API: every body is parsed with the zod schema of @obolo/core-types (the SAME schemas the web adapter
 * uses), over the seeded database, as the seeded viewer. The web's mock-side run of the same cases comes with the adapter (T8/T9).
 */
let w: World;
const id = (k: string) => seedId(`user:${k}`);
const viewer = id('viewer');
beforeAll(async () => {
  w = await makeWorld();
  await seedTest(w.db, { now: w.clock(), publicDir: null });
});
afterAll(async () => void (await w.close()));

describe('response schemas', () => {
  it('GET /v1/me', async () => {
    const r = await w.get('/v1/me', viewer);
    expect(r.statusCode).toBe(200);
    expect(MeDto.parse(r.json())).toMatchObject({ displayName: 'テスト・ミツキ', kind: 'test', test: true });
  });
  it.each(['jupiter', 'mercury'] as const)('GET /v1/plazas/:userId/%s for every seeded user', async (planet) => {
    for (const k of ['mio', 'sola', 'haru', 'mina', 'riku']) {
      const r = await w.get(`/v1/plazas/${id(k)}/${planet}`, viewer);
      expect(r.statusCode, `${k} ${planet}`).toBe(200);
      const p = PlazaDto.parse(r.json());
      expect(p.userId).toBe(id(k));
      expect(p.oshi.length).toBeLessThanOrEqual(8);
      expect(p.worksCount).toBeLessThanOrEqual(88);
      expect(p.stage).toBeGreaterThanOrEqual(0);
    }
  });
  it('the viewer: dachi of ミオ and ソラ (even though ソラ is locked), a guest of ハル', async () => {
    expect(PlazaDto.parse((await w.get(`/v1/plazas/${id('mio')}/jupiter`, viewer)).json()).relation).toBe('dachi');
    const sola = PlazaDto.parse((await w.get(`/v1/plazas/${id('sola')}/jupiter`, viewer)).json());
    expect(sola).toMatchObject({ relation: 'dachi', lock: 'friends', locked: false });
    expect(PlazaDto.parse((await w.get(`/v1/plazas/${id('haru')}/jupiter`, viewer)).json()).relation).toBe('guest');
  });
  it('a locked plaza of a non-friend: 403 FRIENDS_ONLY with the stable error body', async () => {
    const r = await w.get(`/v1/plazas/${id('yuki')}/jupiter`, viewer);
    expect(r.statusCode).toBe(403);
    expect(ApiErrorBody.parse(r.json()).code).toBe('FRIENDS_ONLY');
    // the same plaza is open to ミオ? no: ミオ is not yuki's dachi either
    expect((await w.get(`/v1/plazas/${id('yuki')}/jupiter`, id('mio'))).statusCode).toBe(403);
    // yuki herself
    expect((await w.get(`/v1/plazas/${id('yuki')}/jupiter`, id('yuki'))).statusCode).toBe(200);
  });
  it('GET /v1/plazas?planet=&near=me: friends first, locked shell for ユキ', async () => {
    for (const planet of ['jupiter', 'mercury']) {
      const list = PlazaListDto.parse((await w.get(`/v1/plazas?planet=${planet}&near=me`, viewer)).json());
      expect(list.planet).toBe(planet);
      expect(list.items.slice(0, 2).map((x) => x.userId)).toEqual([id('mio'), id('sola')]);
      const yuki = list.items.find((x) => x.userId === id('yuki'))!;
      expect(yuki).toMatchObject({ locked: true, relation: 'guest', oshi: [] });
      expect(list.items.find((x) => x.userId === viewer)).toBeUndefined();
    }
  });
  it('works (inside), flying, and one work parse as WorkDto; flying ones are inside their 88 h', async () => {
    for (const [planet, kind] of [['jupiter', 'art'], ['mercury', 'song']] as const) {
      const inside = WorksPageDto.parse((await w.get(`/v1/plazas/${id('mio')}/${planet}/works?limit=88`, viewer)).json());
      expect(inside.items.length).toBeGreaterThan(0);
      for (const it of inside.items) {
        expect(it).toMatchObject({ kind, planet, authorId: id('mio'), flying: false });
        expect(it.publishedAt! + FLY_MS).toBeLessThanOrEqual(w.clock().getTime());
      }
      const flying = FlyingDto.parse((await w.get(`/v1/plazas/${id('mio')}/${planet}/flying`, viewer)).json());
      expect(flying.items.length).toBeGreaterThanOrEqual(3);
      for (const it of flying.items) {
        expect(it.flying).toBe(true);
        expect(it.publishedAt! + FLY_MS).toBeGreaterThan(w.clock().getTime());
      }
      expect(flying.items.some((x) => x.flyUntil! - w.clock().getTime() === 30 * 60_000)).toBe(true); // the 87.5 h boundary work
      const one = WorkDto.parse((await w.get(`/v1/works/${flying.items[0].id}`, viewer)).json());
      expect(one.id).toBe(flying.items[0].id);
    }
  });
  it('GET /v1/users/:id/head parses (status none: the seed makes no heads)', async () => {
    expect(HeadDto.parse((await w.get(`/v1/users/${id('mio')}/head`, viewer)).json())).toMatchObject({ status: 'none', tiers: {} });
  });
  it('every error body has the stable shape {code, message}', async () => {
    const bad = [
      await w.get('/v1/me'),
      await w.get(`/v1/plazas/${id('mio')}/venus`, viewer),
      await w.get(`/v1/plazas/${id('yuki')}/jupiter`, viewer),
      await w.get('/v1/works/00000000-0000-4000-8000-000000000000', viewer),
      await w.get('/v1/plazas/zzz/jupiter', viewer),
    ];
    for (const r of bad) {
      expect(r.statusCode).toBeGreaterThanOrEqual(400);
      expect(Object.keys(ApiErrorBody.parse(r.json())).sort()).toEqual(['code', 'message']);
    }
  });
  it('no response anywhere carries age, e-mail or keeper data', async () => {
    const urls = [
      `/v1/plazas/${id('mio')}/jupiter`, `/v1/plazas/${id('sola')}/mercury`, '/v1/plazas?planet=jupiter&near=me',
      `/v1/plazas/${id('haru')}/jupiter/works?limit=88`, `/v1/plazas/${id('haru')}/mercury/flying`, '/v1/me', `/v1/users/${id('yuki')}/head`,
    ];
    for (const u of urls) expect((await w.get(u, viewer)).body, u).not.toMatch(/ageClass|age_?band|birth|e-?mail|keep|collector|"u15"|15-17/i);
  });
  it('hidden extras of the seed (private, taken back, held) never reach another user', async () => {
    const mine = await w.sql.query<{ id: string }>(`SELECT id FROM works WHERE owner_id = $1 AND (posted_at IS NULL OR taken_back_at IS NOT NULL OR check_state = 'held')`, [id('mio')]);
    expect(mine.rows.length).toBeGreaterThan(3);
    for (const r of mine.rows) expect((await w.get(`/v1/works/${r.id}`, viewer)).statusCode).toBe(404);
    const inside = WorksPageDto.parse((await w.get(`/v1/plazas/${id('mio')}/jupiter/works?limit=88`, viewer)).json());
    const flying = FlyingDto.parse((await w.get(`/v1/plazas/${id('mio')}/jupiter/flying`, viewer)).json());
    const shown = new Set([...inside.items, ...flying.items].map((x) => x.id));
    for (const r of mine.rows) expect(shown.has(r.id)).toBe(false);
  });
});
