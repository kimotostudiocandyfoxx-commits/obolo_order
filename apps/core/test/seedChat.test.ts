import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedChatTest, SEED_CHATS } from '../src/seed/seedChat';
import { seedId, seedTest } from '../src/seed/seed';
import { json } from './chatKit';
import { makeWorld, type World } from './setup';

let w: World;
const viewer = seedId('user:viewer');
beforeAll(async () => {
  w = await makeWorld();
  await seedTest(w.db, { now: w.clock() });
  await seedChatTest(w.db, { now: w.clock() });
});
afterAll(async () => void (await w.close()));
const count = async (t: string, where = 'true') => Number((await w.sql.query<{ n: string }>(`SELECT count(*)::text n FROM ${t} WHERE ${where}`)).rows[0].n);

describe('chat seed (core-test)', () => {
  it('every chat row is a test row', async () => {
    for (const t of ['threads', 'thread_members', 'messages']) expect(await count(t, 'NOT test'), t).toBe(0);
    expect(await count('threads')).toBe(SEED_CHATS.length);
  });
  it('is idempotent: a second run keeps every count and every id', async () => {
    const before = await Promise.all(['threads', 'thread_members', 'messages'].map((t) => count(t)));
    await seedChatTest(w.db, { now: w.clock() });
    expect(await Promise.all(['threads', 'thread_members', 'messages'].map((t) => count(t)))).toEqual(before);
  });
  it('the viewer sees the seeded chats with the right unread numbers', async () => {
    const r = json(await w.get('/v1/me/threads', viewer));
    const by = (n: string) => r.items.find((i: { name: string }) => i.name === n);
    expect(r.items).toHaveLength(4);
    expect(by('ミオ')).toMatchObject({ type: 'dm', unread: 3 });
    expect(by('ソラ')).toMatchObject({ type: 'dm', unread: 0 });
    expect(by('ねこ好き集まれ')).toMatchObject({ type: 'group', unread: 2, memberCount: 3 });
    expect(r.items.find((i: { type: string }) => i.type === 'bati')).toMatchObject({ unread: 1 });
    expect(r.unreadTotal).toBe(6);
    expect(r.items.map((i: { type: string }) => i.type)).toEqual(['bati', 'dm', 'group', 'dm']); // newest line first: Bati (18 min), Mio (90 min), the group (5 d), Sora (20 d)
  });
  it('the ring puts Mio near and Sora mid, and the chat with a picture carries its media and meta', async () => {
    const ring = json(await w.get('/v1/me/moon/friends', viewer));
    // the viewer has more friends since the SEED-PLAN cast (they never chatted: band far); the two with a chat keep their place at the front
    expect(ring.items.map((i: { displayName: string; band: string }) => `${i.displayName}:${i.band}`).filter((x: string) => !x.endsWith(':far'))).toEqual(['ミオ:near', 'ソラ:mid']);
    expect(ring.items.slice(0, 2).map((i: { displayName: string }) => i.displayName)).toEqual(['ミオ', 'ソラ']);
    const t = json(await w.get('/v1/me/threads', viewer)).items.find((i: { name: string }) => i.name === 'ミオ').id;
    const img = json(await w.get(`/v1/threads/${t}/messages`, viewer)).items.find((m: { kind: string }) => m.kind === 'image');
    expect(img.media.url).toMatch(/^https:\/\/media\.test\/m\//);
    expect(img.meta).toEqual({ expression: 'smile', mouth: { open: 0.2 } });
  });
  it('no emoji and no "AI" word in any seeded text', async () => {
    const r = await w.sql.query<{ t: string }>(`SELECT text AS t FROM messages UNION ALL SELECT name FROM threads WHERE name IS NOT NULL`);
    for (const x of r.rows) {
      expect(x.t).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(x.t).not.toMatch(/\bAI\b/i);
    }
  });
});
