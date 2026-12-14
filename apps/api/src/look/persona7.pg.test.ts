import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AC_PERSONA_KEY, COSMOS_AFTER_KEY, P7_KEY, P7_TYPES_KEY, acPersonaViewOf, p7RecordOf, type LookGachaCandidate } from '@obolo/shared';
import type { AppConfig } from '../config';
import { Database } from '../db/db';
import { fakeFaces } from './p7/fake-faces';
import { P7Pipeline } from './p7/pipeline';
import { p7FaceLayerReady } from './p7/assets';
import { Persona7Service } from './persona7.service';

/**
 * Persona v7 (client 2026-12-13) on a real Postgres with every migration applied, the 16 real bodies, stand-in painters
 * (no money) and a stand-in face model: the pull streams the set's 8, a picture that fails the QA gate is re-rolled
 * silently, personas made from the same photo come back without painting, 決定 paints the face item once (kept) and the
 * flying pose, the AC record follows. Skipped without a database:
 *   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:54329/obolo npx vitest run src/look/persona7.pg.test.ts
 */
const URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!URL)('persona v7 jobs and QA on Postgres', () => {
  let db: Database;
  let userId: string;
  const files = new Map<string, { id: string; data: Buffer }>();
  const media = {
    storeImage: async (_u: string, _k: string, _m: string, data: Buffer) => {
      const id = randomUUID();
      const url = `https://m/${id}.webp`;
      files.set(url, { id, data });
      return { id, url };
    },
    bytesByUrl: async (_u: string, url: string) => files.get(url)?.data ?? null,
    ownedAny: async (_u: string, id: string) => ([...files.values()].some((f) => f.id === id) ? { id } : null),
  } as never;
  const calls = { heads: 0, swaps: 0, items: 0 };
  /** each body's first swap repaints the whole crop (it leaks past the hood: the gate fails it), the next keeps it */
  const seen = new Set<string>();
  let loud: Buffer;
  const heads = { name: 'h', generate: async (_p: string, _s: number, refs: { data: Buffer; mime: string }[]) => (calls.heads++, refs[1]) } as never;
  const swaps = {
    name: 's',
    generate: async (_p: string, _s: number, refs: { data: Buffer; mime: string }[]) => {
      calls.swaps++;
      const key = refs[0].data.subarray(0, 4096).toString('base64') + refs[0].data.length;
      if (!seen.has(key)) {
        seen.add(key);
        return { data: loud, mime: 'image/png' };
      }
      return refs[0];
    },
  } as never;
  const items = {
    name: 'i',
    generate: async (_p: string, _s: number, refs: { data: Buffer; mime: string }[]) => {
      calls.items++;
      // a mask over the middle of the head crop
      const mask = await sharp({ create: { width: 360, height: 260, channels: 3, background: { r: 240, g: 240, b: 235 } } }).png().toBuffer();
      return { data: await sharp(refs[0].data).composite([{ input: mask, left: 332, top: 300 }]).png().toBuffer(), mime: 'image/png' };
    },
  } as never;
  let svc: Persona7Service;
  let noFace = false;
  const photo = async () => ({ data: await sharp({ create: { width: 600, height: 600, channels: 3, background: { r: 190, g: 150, b: 130 } } }).jpeg().toBuffer(), mime: 'image/jpeg' });

  beforeAll(async () => {
    db = new Database({ DATABASE_URL: URL!, DB_POOL_MAX: 2 } as AppConfig);
    await db.write.execute(sql`DELETE FROM users WHERE email LIKE '%@p7.test'`);
    const r = (await db.write.execute(
      sql`INSERT INTO users (email, handle, display_name, onboarding_json) VALUES ('a@p7.test', 'p7_a', 'A', ${JSON.stringify({ [COSMOS_AFTER_KEY]: 'true' })}::jsonb) RETURNING id`,
    )) as unknown as { rows: { id: string }[] };
    userId = r.rows[0].id;
    loud = await sharp({ create: { width: 1024, height: 1536, channels: 3, background: { r: 250, g: 20, b: 200 } } }).png().toBuffer();
    svc = new Persona7Service(db, media, { PERSONA7: 'off' } as AppConfig, heads, swaps, items);
    const f = fakeFaces({ like: () => 0.9, noFace: () => noFace });
    (svc as unknown as { pipe: P7Pipeline }).pipe = new P7Pipeline(f.faces, heads, swaps, items);
  });
  afterAll(async () => {
    await db.write.execute(sql`DELETE FROM users WHERE email LIKE '%@p7.test'`);
    await db.close();
  });
  const story = async () => ((await db.write.execute(sql`SELECT onboarding_json AS j FROM users WHERE id = ${userId}`)) as unknown as { rows: { j: Record<string, unknown> }[] }).rows[0].j;

  it('on in コスモス後 (production off by its switch)', async () => {
    expect(svc.on({ id: userId, email: 'a@p7.test', onboardingJson: await story() })).toBe(true);
    expect(svc.on({ id: userId, email: 'b@p7.test', onboardingJson: {} })).toBe(false);
  });

  it('a pull streams the 8 of the set; a picture the gate fails is re-rolled silently; the record is kept', async () => {
    const got: LookGachaCandidate[] = [];
    const r = await svc.pull(userId, 'https://api', await photo(), 'pretty', (c) => got.push(c));
    expect(r.set).toBe('pretty');
    expect(r.candidates.map((c) => c.archetype)).toEqual(['c01-f', 'c03-f', 'c05-f', 'c07-f', 'c09-f', 'c11-f', 'c13-f', 'c16-f']);
    expect(got).toHaveLength(8);
    expect(r.fresh).toBe(8);
    // every body: one failed try (leak) + one passing re-roll
    expect(calls.swaps).toBe(16);
    expect(calls.heads).toBeGreaterThanOrEqual(1);
    const rec = p7RecordOf((await story()) as Record<string, unknown>)!;
    expect(Object.keys(rec.made)).toHaveLength(8);
    expect(Object.keys(rec.ids ?? {})).toHaveLength(8);
    expect(rec.set).toBe('pretty');
    expect(Object.keys(rec.heads).length).toBe(calls.heads);
  }, 240_000);

  it('the same photo again paints nothing; the other set paints its 8', async () => {
    const before = { ...calls };
    const again = await svc.pull(userId, 'https://api', await photo(), 'pretty');
    expect(again.fresh).toBe(0);
    expect(again.candidates).toHaveLength(8);
    expect(calls.swaps).toBe(before.swaps);
    expect(calls.heads).toBe(before.heads);
    const cool = await svc.pull(userId, 'https://api', await photo(), 'cool');
    expect(cool.candidates.map((c) => c.archetype)).toEqual(['c04-m', 'c08-m', 'c15-m', 'c17-m', 'c18-m', 'c19-m', 'c20-m', 'c21-m']);
    const rec = p7RecordOf((await story()) as Record<string, unknown>)!;
    expect(Object.keys(rec.made)).toHaveLength(16);
  }, 240_000);

  it('決定: the face item painted once (kept), the flying pose made, the accent on; the AC record follows', async () => {
    const w = await svc.wear(userId, 'https://api', { body: 'c03-f', accent: 'teal', face: 'kitsune', photo: await photo() });
    expect(calls.items).toBe(2); // stand + fly
    expect(w.stand.url).toMatch(/^https:\/\/m\//);
    expect(w.fly).not.toBeNull();
    expect(w.stand.aspect).toBeGreaterThan(0.3);
    let rec = p7RecordOf((await story()) as Record<string, unknown>)!;
    expect(rec.wear).toMatchObject({ body: 'c03-f', accent: 'teal', face: 'kitsune' });
    expect(Object.keys(rec.faces ?? {}).sort()).toEqual(['c03-f.fly.kitsune', 'c03-f.stand.kitsune']);
    expect(rec.fly?.['c03-f']).toBeTruthy();
    // switching back to it later: nothing painted again (the face item and the flying pose are kept)
    const swapsBefore = calls.swaps;
    await svc.wear(userId, 'https://api', { body: 'c03-f', accent: 'rose', face: 'kitsune' });
    expect(calls.items).toBe(2);
    expect(calls.swaps).toBe(swapsBefore);
    rec = p7RecordOf((await story()) as Record<string, unknown>)!;
    expect(rec.wear?.accent).toBe('rose');
    // the AC persona record: what the homes and chats read
    await svc.recordAc(userId, w, 'c03-f');
    const j = (await story()) as Record<string, unknown>;
    expect(acPersonaViewOf(j, w.stand.url)?.stand.src).toBe(w.stand.url);
    expect(j[P7_KEY]).toBeTruthy();
    expect(j[AC_PERSONA_KEY]).toBeTruthy();
  }, 240_000);

  it('a persona not made cannot be worn; a photo without a face says so (P7_NO_FACE)', async () => {
    await expect(svc.wear(userId, 'https://api', { body: 'c99-x', accent: 'auto', face: null })).rejects.toMatchObject({ status: 404 });
    noFace = true;
    await expect(svc.pull(userId, 'https://api', await photo(), 'pretty')).rejects.toMatchObject({ status: 422, response: { error: { code: 'P7_NO_FACE' } } });
    noFace = false;
  });

  it('the start look (client 2026-12-14): one picture on KIMORIN’s hood; the face item laid over from its layer (nothing painted); the types once unlocked', async () => {
    const r2 = (await db.write.execute(
      sql`INSERT INTO users (email, handle, display_name, onboarding_json) VALUES ('s@p7.test', 'p7_s', 'S', ${JSON.stringify({ [COSMOS_AFTER_KEY]: 'true' })}::jsonb) RETURNING id`,
    )) as unknown as { rows: { id: string }[] };
    const sid = r2.rows[0].id;
    const row = async () => ((await db.write.execute(sql`SELECT onboarding_json AS j FROM users WHERE id = ${sid}`)) as unknown as { rows: { j: Record<string, unknown> }[] }).rows[0].j;
    const u = { id: sid, email: 's@p7.test', onboardingJson: await row() };
    expect(svc.startReady()).toBe(true);
    expect(svc.typesOn(u)).toBe(false);
    expect(svc.typesOn({ ...u, onboardingJson: { [P7_TYPES_KEY]: '1' } })).toBe(true);
    const got: LookGachaCandidate[] = [];
    const before = { ...calls };
    const r = await svc.pull(sid, 'https://api', await photo(), undefined, (c) => got.push(c), true);
    expect(r.candidates.map((c) => c.archetype)).toEqual(['kh']);
    expect(got).toHaveLength(1);
    expect(r.fresh).toBe(1);
    // one head angle for the hood (stand and fly share it); the standing and the flying pose painted side by side, each
    // one passing swap after the leak re-roll
    expect(calls.heads - before.heads).toBe(1);
    expect(calls.swaps - before.swaps).toBe(4);
    expect(p7RecordOf((await row()) as Record<string, unknown>)!.fly?.kh).toBeTruthy();
    // 決定 with a mask: laid over from the layer painted once on the body — no face item painted for the member
    expect(p7FaceLayerReady('kh', 'stand', 'oni')).toBe(true);
    const items0 = calls.items;
    const swaps0 = calls.swaps;
    const w = await svc.wear(sid, 'https://api', { body: 'kh', accent: 'cobalt', face: 'oni', photo: await photo() });
    expect(calls.items).toBe(items0);
    // the flying pose was ready: 決定 paints nothing at all
    expect(calls.swaps).toBe(swaps0);
    expect(w.stand.url).toMatch(/^https:\/\/m\//);
    expect(w.fly).not.toBeNull();
    const rec = p7RecordOf((await row()) as Record<string, unknown>)!;
    expect(rec.wear).toMatchObject({ body: 'kh', accent: 'cobalt', face: 'oni' });
    expect(rec.faces ?? {}).toEqual({});
  }, 240_000);
});
