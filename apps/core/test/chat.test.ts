import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CHAT_LIMITS } from '@obolo/core-types';
import { chatKit, DAY, json } from './chatKit';
import { idOf, makeWorld, type World } from './setup';

let w: World;
let k: ReturnType<typeof chatKit>;
let ann: string, bob: string, cat: string, dan: string, eve: string, gone: string, kid: string;
beforeAll(async () => {
  w = await makeWorld();
  k = chatKit(w);
  [ann, bob, cat, dan, eve, gone] = await Promise.all(['ann', 'bob', 'cat', 'dan', 'eve', 'gone'].map((n) => w.user(n)));
  kid = await w.user('kid', { birthYear: 2016 });
  await w.friends(ann, bob);
  await w.friends(ann, cat);
  await w.friends(bob, cat);
  await w.friends(ann, kid);
  await w.friends(ann, gone);
  // dan: a stranger to everybody; eve is blocked by ann but still a ダチ on paper
  await w.friends(ann, eve);
  await w.block(ann, eve);
  await w.db.execute((await import('drizzle-orm')).sql`UPDATE users SET status = 'deleted' WHERE id = ${gone}::uuid`);
});
afterAll(async () => void (await w.close()));

describe('authorization matrix: who may open a chat', () => {
  it('needs a login', async () => {
    expect((await w.get('/v1/me/threads')).statusCode).toBe(401);
    expect((await w.app.inject({ method: 'POST', url: '/v1/threads/dm', payload: { friendId: bob } })).statusCode).toBe(401);
  });
  it('a stranger: FRIENDS_ONLY; yourself, an unknown id, a deleted person, a blocked person: 404', async () => {
    const r = await w.send('POST', '/v1/threads/dm', ann, { friendId: dan });
    expect(r.statusCode).toBe(403);
    expect(json(r).code).toBe('FRIENDS_ONLY');
    for (const id of [ann, idOf('nobody'), gone, eve]) {
      const x = await w.send('POST', '/v1/threads/dm', ann, { friendId: id });
      expect(x.statusCode, id).toBe(404);
    }
    // the blocked person gets the same 404 the other way round
    expect((await w.send('POST', '/v1/threads/dm', eve, { friendId: ann })).statusCode).toBe(404);
  });
  it('a one-to-one chat is made once for the pair, from either side', async () => {
    const a = await k.dm(ann, bob);
    const b = await k.dm(bob, ann);
    expect(b).toBe(a);
    const t = json(await w.get(`/v1/threads/${a}`, ann));
    expect(t).toMatchObject({ type: 'dm', name: 'bob', memberCount: 2, unread: 0, retentionDays: 400 });
    expect(json(await w.get(`/v1/threads/${a}`, bob)).name).toBe('ann');
  });
  it('a non-member, a stranger and a blocked person can neither read, send, mark read nor mute', async () => {
    const t = await k.dm(ann, bob);
    await k.say(ann, t, 'secret');
    for (const who of [cat, dan, eve]) {
      expect((await w.get(`/v1/threads/${t}`, who)).statusCode, who).toBe(404);
      expect((await w.get(`/v1/threads/${t}/messages`, who)).statusCode).toBe(404);
      expect((await k.send(who, t, { kind: 'text', text: 'hi' })).statusCode).toBe(404);
      expect((await w.send('POST', `/v1/threads/${t}/read`, who, {})).statusCode).toBe(404);
      expect((await w.send('PUT', `/v1/threads/${t}/mute`, who, { muted: true })).statusCode).toBe(404);
      expect((await w.send('POST', '/v1/reports', who, { messageId: (await k.msgs(ann, t)).items[0].id, reason: 'spam' })).statusCode).toBe(404);
    }
    expect((await w.get(`/v1/threads/${idOf('no-thread')}`, ann)).statusCode).toBe(404);
  });
  it('a deleted person cannot sign in (401) and cannot be written to', async () => {
    expect((await w.get('/v1/me/threads', gone)).statusCode).toBe(401);
  });
});

describe('blocking hides both sides', () => {
  it('the chat disappears for both people and comes back when unblocked; the friendship is untouched', async () => {
    const t = await k.dm(bob, cat);
    await k.say(bob, t, 'before the block');
    expect((await k.list(cat)).items.some((x: { id: string }) => x.id === t)).toBe(true);
    expect((await w.send('POST', '/v1/blocks', cat, { userId: bob })).statusCode).toBe(204);
    for (const who of [bob, cat]) {
      expect((await k.list(who)).items.some((x: { id: string }) => x.id === t), who).toBe(false);
      expect((await w.get(`/v1/threads/${t}`, who)).statusCode).toBe(404);
      expect((await k.send(who, t, { kind: 'text', text: 'x' })).statusCode).toBe(404);
    }
    expect((await w.send('POST', '/v1/threads/dm', bob, { friendId: cat })).statusCode).toBe(404);
    expect(json(await w.get('/v1/me/blocks', cat)).items.map((x: { userId: string }) => x.userId)).toEqual([bob]);
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/blocks/${bob}`, headers: { 'x-dev-user': cat } })).statusCode).toBe(204);
    expect((await w.get(`/v1/threads/${t}`, bob)).statusCode).toBe(200);
    expect((await k.msgs(bob, t)).items.map((m) => m.text)).toEqual(['before the block']);
  });
  it('an unfriended pair can still read but not write (chat is only between mutual ダチ)', async () => {
    const x = await w.user('x1');
    const y = await w.user('y1');
    await w.friends(x, y);
    const t = await k.dm(x, y);
    await k.say(x, t, 'hello');
    await w.db.execute((await import('drizzle-orm')).sql`DELETE FROM friendships WHERE user_id IN (${x}::uuid, ${y}::uuid)`);
    const r = await k.send(x, t, { kind: 'text', text: 'again' });
    expect(r.statusCode).toBe(403);
    expect(json(r).code).toBe('FRIENDS_ONLY');
    expect((await k.msgs(y, t)).items).toHaveLength(1);
  });
});

describe('sending: idempotency, shapes, limits', () => {
  let t: string;
  beforeAll(async () => void (t = await k.dm(ann, bob)));
  it('needs an Idempotency-Key (428) of a sane shape (400)', async () => {
    const no = await w.app.inject({ method: 'POST', url: `/v1/threads/${t}/messages`, payload: { kind: 'text', text: 'x' }, headers: { 'x-dev-user': ann } });
    expect(no.statusCode).toBe(428);
    expect((await k.send(ann, t, { kind: 'text', text: 'x' }, 'short')).statusCode).toBe(400);
    expect((await k.send(ann, t, { kind: 'text', text: 'x' }, 'has space in key!')).statusCode).toBe(400);
  });
  it('a retry with the same key returns the first message once (200 replay); a different body is a 409', async () => {
    const before = (await k.msgs(ann, t)).items.length;
    const a = await k.send(ann, t, { kind: 'text', text: 'once' }, 'idem-key-0001');
    const b = await k.send(ann, t, { kind: 'text', text: 'once' }, 'idem-key-0001');
    expect(a.statusCode).toBe(201);
    expect(b.statusCode).toBe(200);
    expect(b.headers['idempotent-replay']).toBe('true');
    expect(json(b).id).toBe(json(a).id);
    expect((await k.msgs(ann, t)).items.length).toBe(before + 1);
    const c = await k.send(ann, t, { kind: 'text', text: 'twice' }, 'idem-key-0001');
    expect(c.statusCode).toBe(409);
    expect(json(c).code).toBe('IDEMPOTENCY_CONFLICT');
    // the same key from another person or in another thread is a different message
    const other = await k.send(bob, t, { kind: 'text', text: 'once' }, 'idem-key-0001');
    expect(other.statusCode).toBe(201);
  });
  it('two parallel sends with one key make one message', async () => {
    const before = (await k.msgs(ann, t)).items.length;
    const rs = await Promise.all([1, 2, 3].map(() => k.send(ann, t, { kind: 'text', text: 'race' }, 'idem-race-0001')));
    expect(new Set(rs.map((r) => json(r).id)).size).toBe(1);
    expect((await k.msgs(ann, t)).items.length).toBe(before + 1);
  });
  it('text: trimmed, not empty, at most 2000 characters (emoji count as one), unknown fields refused', async () => {
    expect((await k.send(ann, t, { kind: 'text', text: '   ' })).statusCode).toBe(400);
    expect((await k.send(ann, t, { kind: 'text', text: 'x'.repeat(CHAT_LIMITS.textMax + 1) })).statusCode).toBe(400);
    expect((await k.send(ann, t, { kind: 'text', text: 'x'.repeat(CHAT_LIMITS.textMax) })).statusCode).toBe(201);
    expect((await k.send(ann, t, { kind: 'text', text: '😀'.repeat(CHAT_LIMITS.textMax) })).statusCode).toBe(201);
    expect((await k.send(ann, t, { kind: 'text', text: 'hi', sender: bob })).statusCode).toBe(400);
    expect((await k.send(ann, t, { kind: 'sticker' })).statusCode).toBe(400);
    const r = await k.send(ann, t, { kind: 'text', text: '  trimmed  ' });
    expect(json(r).text).toBe('trimmed');
  });
  it('an image points at the sender\'s own ready media (stored once); meta stays opaque and is bounded', async () => {
    const img = await w.media(ann, 'chat-img');
    const r = await k.send(ann, t, { kind: 'image', mediaId: img, meta: { expression: 'smile', mouth: { open: 0.4 } } });
    expect(r.statusCode).toBe(201);
    const m = json(r);
    expect(m).toMatchObject({ kind: 'image', text: null, meta: { expression: 'smile', mouth: { open: 0.4 } }, media: { id: img, mime: 'image/webp', kind: 'image' } });
    expect(m.media.url).toMatch(/^https:\/\/media\.test\/m\//);
    // the same picture twice is the same media row
    const again = json(await k.send(ann, t, { kind: 'image', mediaId: img }));
    expect(again.media.id).toBe(img);
    expect((await w.sql.query<{ n: string }>(`SELECT count(*)::text n FROM media WHERE id = $1`, [img])).rows[0].n).toBe('1');
    // somebody else's file, an audio file as an image, a missing file, a pending file
    const theirs = await w.media(bob, 'bob-img');
    const audio = await w.media(ann, 'ann-audio', 'audio');
    await w.sql.query(`INSERT INTO media (id, owner_id, kind, mime, bytes, sha256, storage_key, state, test) VALUES ($1, $2, 'image', 'image/webp', 1, 'x', 'k/pending', 'pending', true)`, [idOf('pend'), ann]);
    for (const id of [theirs, audio, idOf('nomedia'), idOf('pend')]) expect((await k.send(ann, t, { kind: 'image', mediaId: id })).statusCode, id).toBe(400);
    const big = { blob: 'x'.repeat(CHAT_LIMITS.metaMaxBytes) };
    expect((await k.send(ann, t, { kind: 'image', mediaId: img, meta: big })).statusCode).toBe(400);
  });
  it('a voice message needs audio and seconds within the limit', async () => {
    const audio = await w.media(ann, 'voice1', 'audio');
    const r = await k.send(ann, t, { kind: 'voice', mediaId: audio, seconds: 12, text: 'caption' });
    expect(r.statusCode).toBe(201);
    expect(json(r)).toMatchObject({ kind: 'voice', seconds: 12, text: 'caption' });
    expect((await k.send(ann, t, { kind: 'voice', mediaId: audio, seconds: CHAT_LIMITS.voiceSecondsMax + 1 })).statusCode).toBe(400);
    expect((await k.send(ann, t, { kind: 'voice', mediaId: await w.media(ann, 'pic2'), seconds: 3 })).statusCode).toBe(400);
  });
  it('a work message points at the work (never a copy): own or shown works only', async () => {
    const mine = await w.work(ann, 'a-private', { postedHoursAgo: null });
    const shown = await w.work(bob, 'b-shown', { postedHoursAgo: 5 });
    const hidden = await w.work(bob, 'b-private', { postedHoursAgo: null });
    const taken = await w.work(bob, 'b-taken', { postedHoursAgo: 5, takenBack: true });
    expect(json(await k.send(ann, t, { kind: 'work', workId: mine })).workId).toBe(mine);
    expect((await k.send(ann, t, { kind: 'work', workId: shown })).statusCode).toBe(201);
    for (const id of [hidden, taken, idOf('nowork')]) expect((await k.send(ann, t, { kind: 'work', workId: id })).statusCode, id).toBe(400);
  });
  it('deleting a message leaves a tombstone without content', async () => {
    const m = await k.say(ann, t, 'oops');
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/threads/${t}/messages/${m.id}`, headers: { 'x-dev-user': bob } })).statusCode).toBe(404); // not the sender
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/threads/${t}/messages/${m.id}`, headers: { 'x-dev-user': ann } })).statusCode).toBe(204);
    const got = (await k.msgs(bob, t)).items.find((x) => x.id === m.id);
    expect(got).toMatchObject({ deleted: true, text: null, media: null, meta: {} });
  });
  it('rate limit: 30 per minute per person, 429 with a stable code; it frees up with time', async () => {
    const x = await w.user('rl-a');
    const y = await w.user('rl-b');
    await w.friends(x, y);
    const rt = await k.dm(x, y);
    for (let i = 0; i < CHAT_LIMITS.sendPerMinute; i++) expect((await k.send(x, rt, { kind: 'text', text: `m${i}` })).statusCode).toBe(201);
    const over = await k.send(x, rt, { kind: 'text', text: 'one too many' });
    expect(over.statusCode).toBe(429);
    expect(json(over).code).toBe('RATE_LIMITED');
    expect((await k.send(y, rt, { kind: 'text', text: 'the other person is fine' })).statusCode).toBe(201);
    w.advance(61_000);
    expect((await k.send(x, rt, { kind: 'text', text: 'later' })).statusCode).toBe(201);
  });
});

describe('unread counts and read state', () => {
  it('counts per thread for the receiver, resets on read, never goes backward, sending counts as reading', async () => {
    const x = await w.user('ur-a');
    const y = await w.user('ur-b');
    await w.friends(x, y);
    const t = await k.dm(x, y);
    const m1 = await k.say(x, t, 'one');
    const m2 = await k.say(x, t, 'two');
    await k.say(x, t, 'three');
    expect(await k.unread(y, t)).toBe(3);
    expect(await k.unread(x, t)).toBe(0);
    expect((await k.list(y)).unreadTotal).toBe(3);
    // read up to the second message: one left
    const r = json(await w.send('POST', `/v1/threads/${t}/read`, y, { upTo: m2.seq }));
    expect(r).toMatchObject({ unread: 1, unreadTotal: 1 });
    // an older cursor does not move the mark back
    expect(json(await w.send('POST', `/v1/threads/${t}/read`, y, { upTo: m1.seq })).unread).toBe(1);
    expect(json(await w.get(`/v1/threads/${t}`, y))).toMatchObject({ lastReadSeq: m2.seq, lastReadMessageId: m2.id, unread: 1 });
    // the unread filter shows exactly the threads with unread
    expect((await k.list(y, '?unread=1')).items.map((i: { id: string }) => i.id)).toContain(t);
    expect(json(await w.send('POST', `/v1/threads/${t}/read`, y, {})).unread).toBe(0);
    expect((await k.list(y, '?unread=1')).items.map((i: { id: string }) => i.id)).not.toContain(t);
    // replying reads everything before it
    await k.say(x, t, 'four');
    await k.say(y, t, 'my reply');
    expect(await k.unread(y, t)).toBe(0);
    expect(await k.unread(x, t)).toBe(1);
  });
  it('a deleted message is no longer unread; mute keeps counting; a blocked sender in a group is not counted', async () => {
    const x = await w.user('ud-a');
    const y = await w.user('ud-b');
    const z = await w.user('ud-c');
    await w.friends(x, y);
    await w.friends(x, z);
    await w.friends(y, z);
    const t = await k.dm(x, y);
    const m = await k.say(x, t, 'will go');
    expect(await k.unread(y, t)).toBe(1);
    await w.app.inject({ method: 'DELETE', url: `/v1/threads/${t}/messages/${m.id}`, headers: { 'x-dev-user': x } });
    expect(await k.unread(y, t)).toBe(0);
    await w.send('PUT', `/v1/threads/${t}/mute`, y, { muted: true });
    await k.say(x, t, 'muted but counted');
    expect(json(await w.get(`/v1/threads/${t}`, y))).toMatchObject({ muted: true, unread: 1 });
    // group: z is blocked by y
    const g = await k.group(x, 'trio', [y, z]);
    await w.block(y, z);
    await k.say(z, g, 'from the blocked one');
    await k.say(x, g, 'from a friend');
    expect(await k.unread(y, g)).toBe(1);
    expect((await k.msgs(y, g)).items.map((i) => i.text).filter(Boolean)).toEqual(['from a friend']);
    expect((await k.msgs(x, g)).items.map((i) => i.text).filter(Boolean)).toEqual(['from the blocked one', 'from a friend']);
    // recompute gives the same number as the counter (no drift)
    const { recomputeUnread } = await import('../src/chat/service');
    const before = await k.unread(y, g);
    await recomputeUnread(w.db, g, w.clock());
    expect(await k.unread(y, g)).toBe(before);
  });
});

describe('history, pagination, polling', () => {
  it('pages walk back oldest-first inside a page; `after` walks forward; no gaps, no repeats', async () => {
    const x = await w.user('pg-a');
    const y = await w.user('pg-b');
    await w.friends(x, y);
    const t = await k.dm(x, y);
    const all: string[] = [];
    for (let i = 0; i < 70; i++) {
      if (i && i % 25 === 0) w.advance(61_000);
      const m = await k.say(i % 2 ? x : y, t, `n${i}`);
      all.push(m.id);
    }
    const p1 = await k.msgs(x, t, '?limit=30');
    expect(p1.items).toHaveLength(30);
    expect(p1.hasMore).toBe(true);
    expect(p1.items.map((m) => m.text)).toEqual(Array.from({ length: 30 }, (_, i) => `n${40 + i}`));
    const p2 = await k.msgs(x, t, `?limit=30&before=${p1.nextBefore}`);
    expect(p2.items.map((m) => m.text)).toEqual(Array.from({ length: 30 }, (_, i) => `n${10 + i}`));
    const p3 = await k.msgs(x, t, `?limit=30&before=${p2.nextBefore}`);
    expect(p3.items).toHaveLength(10);
    expect(p3.hasMore).toBe(false);
    expect(p3.nextBefore).toBeNull();
    const seen = [...p3.items, ...p2.items, ...p1.items].map((m) => m.id);
    expect(seen).toEqual(all);
    // forward from the start
    const f1 = await k.msgs(x, t, `?limit=40&after=${p3.items[0].seq}`);
    expect(f1.items[0].text).toBe('n1');
    expect(f1.hasMore).toBe(true);
    const f2 = await k.msgs(x, t, `?limit=40&after=${f1.nextAfter}`);
    expect(f2.items.at(-1)?.text).toBe('n69');
    expect(f2.hasMore).toBe(false);
    // nothing newer: an empty page and no cursor
    const none = await k.msgs(x, t, `?after=${f2.nextAfter}`);
    expect(none.items).toEqual([]);
    expect(none.nextAfter).toBeNull();
    // bad cursors and limits
    expect((await w.get(`/v1/threads/${t}/messages?before=abc`, x)).statusCode).toBe(400);
    expect((await w.get(`/v1/threads/${t}/messages?limit=500`, x)).statusCode).toBe(400);
    expect((await w.get(`/v1/threads/${t}/messages?before=5&after=3`, x)).statusCode).toBe(400);
  });
  it('polling: the ETag changes with every change and an unchanged chat answers 304', async () => {
    const x = await w.user('po-a');
    const y = await w.user('po-b');
    await w.friends(x, y);
    const t = await k.dm(x, y);
    await k.say(x, t, 'first');
    const r1 = await w.get(`/v1/threads/${t}/messages`, y);
    const tag1 = String(r1.headers.etag);
    expect(tag1).toMatch(/^"[0-9a-f]{16}"$/);
    const r2 = await w.get(`/v1/threads/${t}/messages`, y, { 'if-none-match': tag1 });
    expect(r2.statusCode).toBe(304);
    expect(r2.body).toBe('');
    await k.say(x, t, 'second');
    const r3 = await w.get(`/v1/threads/${t}/messages`, y, { 'if-none-match': tag1 });
    expect(r3.statusCode).toBe(200);
    expect(r3.headers.etag).not.toBe(tag1);
    // the inbox: version + changes since
    const i1 = await w.get('/v1/me/threads', y);
    expect((await w.get('/v1/me/threads', y, { 'if-none-match': String(i1.headers.etag) })).statusCode).toBe(304);
    const rev = json(i1).rev as string;
    expect(json(await w.get(`/v1/me/threads/changes?since=${rev}`, y)).items).toEqual([]);
    await k.say(x, t, 'third');
    const ch = json(await w.get(`/v1/me/threads/changes?since=${rev}`, y));
    expect(ch.items.map((i: { id: string }) => i.id)).toEqual([t]);
    expect(ch.items[0].unread).toBe(3);
    expect(BigInt(ch.rev) > BigInt(rev)).toBe(true);
    // a thread that is no longer there shows up as removed
    const g = await k.group(x, 'poll group', [y]);
    const rev2 = json(await w.get('/v1/me/threads', y)).rev as string;
    await w.send('POST', `/v1/threads/${g}/leave`, y, {});
    const ch2 = json(await w.get(`/v1/me/threads/changes?since=${rev2}`, y));
    expect(ch2.removedIds).toEqual([g]);
  });
});

describe('thread list: order, search, filters', () => {
  it('newest message first; search by member name or group name; type filter; paging', async () => {
    const me = await w.user('li-me');
    const names = ['Haruka', 'Haruto', 'Mio', 'Sora'];
    const ids: string[] = [];
    for (const n of names) {
      const u = await w.user(`li-${n}`, { displayName: n });
      await w.db.execute((await import('drizzle-orm')).sql`UPDATE users SET display_name = ${n} WHERE id = ${u}::uuid`);
      await w.friends(me, u);
      ids.push(u);
    }
    const ts = [];
    for (let i = 0; i < ids.length; i++) {
      const t = await k.dm(me, ids[i]);
      ts.push(t);
      w.advance(1000);
      await k.say(ids[i], t, `hello from ${names[i]}`);
    }
    w.advance(1000);
    const g = await k.group(me, 'Weekend plans', [ids[0], ids[2]]);
    await k.say(me, g, 'who is in?');
    const all = await k.list(me);
    expect(all.items.map((i: { id: string }) => i.id)).toEqual([g, ts[3], ts[2], ts[1], ts[0]]);
    expect(all.items[1]).toMatchObject({ type: 'dm', name: 'Sora', lastMessage: { preview: 'hello from Sora', senderId: ids[3] }, unread: 1 });
    expect(all.items[0]).toMatchObject({ type: 'group', name: 'Weekend plans', memberCount: 3 });
    expect(all.items[0].members.map((m: { displayName: string }) => m.displayName).sort()).toEqual(['Haruka', 'Mio']);
    expect((await k.list(me, '?q=haru')).items.map((i: { id: string }) => i.id).sort()).toEqual([g, ts[0], ts[1]].sort()); // the group has Haruka in it
    expect((await k.list(me, '?q=weekend')).items.map((i: { id: string }) => i.id)).toEqual([g]);
    expect((await k.list(me, '?q=%25')).items).toEqual([]); // a literal % matches nothing
    expect((await k.list(me, '?type=group')).items).toHaveLength(1);
    expect((await k.list(me, '?type=dm')).items).toHaveLength(4);
    const p1 = await k.list(me, '?limit=2');
    expect(p1.items).toHaveLength(2);
    expect(p1.nextCursor).toBe('2');
    const p2 = await k.list(me, `?limit=2&cursor=${p1.nextCursor}`);
    const p3 = await k.list(me, `?limit=2&cursor=${p2.nextCursor}`);
    expect([...p1.items, ...p2.items, ...p3.items].map((i: { id: string }) => i.id)).toEqual(all.items.map((i: { id: string }) => i.id));
    expect(p3.nextCursor).toBeNull();
    expect(all.unreadTotal).toBe(4);
  });
});

describe('retention: derived from time, 400 days (1-1, group) and 88 days (Bati)', () => {
  it('a 1-1 message is visible at 399 days and gone at 401, with no job running', async () => {
    const x = await w.user('rt-a');
    const y = await w.user('rt-b');
    await w.friends(x, y);
    const base = w.clock().getTime();
    w.setNow(base - 402 * DAY);
    const t = await k.dm(x, y);
    w.setNow(base - 401 * DAY);
    await k.say(x, t, 'very old');
    w.setNow(base - 399 * DAY);
    await k.say(x, t, 'old but kept');
    w.setNow(base);
    expect((await k.msgs(y, t)).items.map((m) => m.text)).toEqual(['old but kept']);
    expect(await k.unread(y, t)).toBe(2); // the counter is not time-aware...
    await w.send('POST', `/v1/threads/${t}/read`, y, {}); // ...and is put right by the next read / purge
    w.setNow(base + 2 * DAY); // now the second one is 401 days old as well
    expect((await k.msgs(y, t)).items).toEqual([]);
    expect((await k.list(y)).items.find((i: { id: string }) => i.id === t).lastMessage).toBeNull();
    w.setNow(base);
  });
  it('groups also keep 400 days; a Bati chat keeps 88 (87 days visible, 89 gone)', async () => {
    const x = await w.user('rt-c');
    const y = await w.user('rt-d');
    await w.friends(x, y);
    const base = w.clock().getTime();
    w.setNow(base - 402 * DAY);
    const g = await k.group(x, 'old group', [y]);
    const bati = json(await w.send('POST', '/v1/threads/bati', x, {})).id as string;
    w.setNow(base - 399 * DAY);
    await k.say(x, g, 'group 399');
    w.setNow(base - 401 * DAY);
    await k.say(x, g, 'group 401');
    w.setNow(base - 89 * DAY);
    await k.say(x, bati, 'bati 89');
    w.setNow(base - 87 * DAY);
    await k.say(x, bati, 'bati 87');
    w.setNow(base);
    expect((await k.msgs(y, g)).items.map((m) => m.text).filter(Boolean)).toEqual(['group 399']);
    expect((await k.msgs(x, bati)).items.map((m) => m.text)).toEqual(['bati 87']);
    expect(json(await w.get(`/v1/threads/${bati}`, x)).retentionDays).toBe(88);
  });
  it('the purge job removes expired rows, fixes the unread counters, and is safe to run twice (it is not scheduled anywhere)', async () => {
    const { purgeExpired } = await import('../src/chat/maintenance');
    const x = await w.user('pj-a');
    const y = await w.user('pj-b');
    await w.friends(x, y);
    const base = w.clock().getTime();
    w.setNow(base - 501 * DAY);
    const t = await k.dm(x, y);
    w.setNow(base - 500 * DAY);
    await k.say(x, t, 'ancient 1');
    await k.say(x, t, 'ancient 2');
    w.setNow(base - 10 * DAY);
    await k.say(x, t, 'recent');
    w.setNow(base);
    const count = async () => Number((await w.sql.query<{ n: string }>(`SELECT count(*)::text n FROM messages WHERE thread_id = $1`, [t])).rows[0].n);
    expect(await count()).toBe(3);
    const r1 = await purgeExpired({ db: w.db, clock: w.clock, mediaBase: '' });
    expect(r1.messages).toBeGreaterThanOrEqual(2);
    expect(await count()).toBe(1);
    expect(await k.unread(y, t)).toBe(1); // only the recent one is unread now
    const r2 = await purgeExpired({ db: w.db, clock: w.clock, mediaBase: '' });
    expect(r2.messages).toBe(0);
    // not wired to any schedule: no cron / interval in the server code
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const main = readFileSync(join(__dirname, '../src/main.ts'), 'utf8');
    expect(main).not.toMatch(/purgeExpired|setInterval/);
  });
});

describe('groups', () => {
  it('create: only the creator\'s mutual ダチ; strangers, blocked, deleted, too many, and the under-15 rule', async () => {
    const a = await w.user('g-a');
    const b = await w.user('g-b');
    const c = await w.user('g-c');
    const s = await w.user('g-stranger');
    await w.friends(a, b);
    await w.friends(a, c);
    const post = (members: string[], name = 'team') => w.send('POST', '/v1/threads/group', a, { name, memberIds: members });
    expect((await post([b, s])).statusCode).toBe(403);
    expect((await post([b, idOf('nobody')])).statusCode).toBe(404);
    expect((await post([])).statusCode).toBe(400);
    expect((await post([b], '')).statusCode).toBe(400);
    expect((await post([b], 'n'.repeat(CHAT_LIMITS.groupNameMax + 1))).statusCode).toBe(400);
    const ok = await post([b, c, b]);
    expect(ok.statusCode).toBe(201);
    expect(json(ok)).toMatchObject({ type: 'group', name: 'team', memberCount: 3 });
    expect(json(ok).members.find((m: { userId: string }) => m.userId === a).role).toBe('admin');
    // a group of 31 is too many
    const many: string[] = [];
    for (let i = 0; i < CHAT_LIMITS.groupMembersMax; i++) many.push(idOf(`m${i}`));
    expect((await post(many)).statusCode).toBe(400);
    // a blocked person cannot be added
    expect((await w.send('POST', '/v1/threads/group', ann, { name: 'x', memberIds: [eve] })).statusCode).toBe(404);
  });
  it('under 15: a child is only in groups where everybody is their mutual ダチ', async () => {
    const parent = await w.user('k-adult');
    const kid2 = await w.user('k-kid', { birthYear: 2017 });
    const friendOfAdult = await w.user('k-fa');
    await w.friends(parent, kid2);
    await w.friends(parent, friendOfAdult);
    // adult adds kid + a person the kid does not know: refused (same code as any non-ダチ, the age is not revealed)
    const bad = await w.send('POST', '/v1/threads/group', parent, { name: 'mixed', memberIds: [kid2, friendOfAdult] });
    expect(bad.statusCode).toBe(403);
    expect(json(bad).code).toBe('FRIENDS_ONLY');
    // once the child is a ダチ of that person too, it works
    await w.friends(kid2, friendOfAdult);
    expect((await w.send('POST', '/v1/threads/group', parent, { name: 'mixed', memberIds: [kid2, friendOfAdult] })).statusCode).toBe(201);
    // and adding later to an existing group follows the same rule
    const g = await k.group(parent, 'duo', [kid2]);
    const late = await w.user('k-late');
    await w.friends(parent, late);
    expect((await w.send('POST', `/v1/threads/${g}/members`, parent, { userIds: [late] })).statusCode).toBe(403);
    // the under-15 plaza switch (friends_only) does not block chat: chat is already ダチ only
    expect((await w.send('POST', '/v1/threads/dm', parent, { friendId: kid2 })).statusCode).toBe(200);
  });
  it('members: add (history stays hidden from the newcomer), admin-only remove and rename, leave hands over the admin, last leave closes it', async () => {
    const a = await w.user('gm-a');
    const b = await w.user('gm-b');
    const c = await w.user('gm-c');
    const d = await w.user('gm-d');
    for (const [x, y] of [[a, b], [a, c], [a, d], [b, d]]) await w.friends(x, y);
    const g = await k.group(a, 'crew', [b]);
    await k.say(a, g, 'before c');
    w.advance(5000);
    // b is not a ダチ of c: b cannot add c; a can
    expect((await w.send('POST', `/v1/threads/${g}/members`, b, { userIds: [c] })).statusCode).toBe(403);
    expect((await w.send('POST', `/v1/threads/${g}/members`, a, { userIds: [c, c] })).statusCode).toBe(200);
    await k.say(c, g, 'hello from c');
    expect((await k.msgs(c, g)).items.map((m) => m.text).filter(Boolean)).toEqual(['hello from c']);
    expect((await k.msgs(b, g)).items.map((m) => m.text).filter(Boolean)).toEqual(['before c', 'hello from c']);
    // system lines are there for the others
    expect((await k.msgs(b, g)).items.some((m) => m.kind === 'system' && m.meta.event === 'added')).toBe(true);
    // permissions
    expect((await w.send('PATCH', `/v1/threads/${g}`, b, { name: 'new' })).statusCode).toBe(403);
    expect(json(await w.send('PATCH', `/v1/threads/${g}`, a, { name: 'new name' })).name).toBe('new name');
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/threads/${g}/members/${c}`, headers: { 'x-dev-user': b } })).statusCode).toBe(403);
    expect((await w.app.inject({ method: 'DELETE', url: `/v1/threads/${g}/members/${c}`, headers: { 'x-dev-user': a } })).statusCode).toBe(204);
    expect((await w.get(`/v1/threads/${g}`, c)).statusCode).toBe(404);
    expect((await k.send(c, g, { kind: 'text', text: 'still here?' })).statusCode).toBe(404);
    // re-adding c starts a fresh view
    w.advance(1000);
    await w.send('POST', `/v1/threads/${g}/members`, a, { userIds: [c] });
    expect((await k.msgs(c, g)).items.map((m) => m.text).filter(Boolean)).toEqual([]);
    // the admin leaves: the longest-standing member takes over
    expect((await w.send('POST', `/v1/threads/${g}/leave`, a, {})).statusCode).toBe(204);
    const t = json(await w.get(`/v1/threads/${g}`, b));
    expect(t.members.find((m: { userId: string }) => m.userId === b).role).toBe('admin');
    expect(t.memberCount).toBe(2);
    // dm and bati cannot be left
    const dmT = await k.dm(a, d);
    expect((await w.send('POST', `/v1/threads/${dmT}/leave`, a, {})).statusCode).toBe(400);
    // everybody leaves: the thread is closed
    await w.send('POST', `/v1/threads/${g}/leave`, b, {});
    await w.send('POST', `/v1/threads/${g}/leave`, c, {});
    expect((await w.get(`/v1/threads/${g}`, b)).statusCode).toBe(404);
  });
});

describe('report and block', () => {
  it('reports a message or a person; rules; also-block; operator list', async () => {
    const { listOpenReports } = await import('../src/chat/moderation');
    const x = await w.user('rp-a');
    const y = await w.user('rp-b');
    const z = await w.user('rp-c');
    await w.friends(x, y);
    const t = await k.dm(x, y);
    const m = await k.say(y, t, 'rude words');
    const own = await k.say(x, t, 'mine');
    expect((await w.send('POST', '/v1/reports', x, { reason: 'spam' })).statusCode).toBe(400); // nothing named
    expect((await w.send('POST', '/v1/reports', x, { reason: 'spam', messageId: m.id, userId: y })).statusCode).toBe(400); // both named
    expect((await w.send('POST', '/v1/reports', x, { reason: 'rude', messageId: m.id })).statusCode).toBe(400);
    expect((await w.send('POST', '/v1/reports', x, { reason: 'spam', messageId: own.id })).statusCode).toBe(400);
    expect((await w.send('POST', '/v1/reports', z, { reason: 'spam', messageId: m.id })).statusCode).toBe(404); // a stranger cannot even see it
    expect((await w.send('POST', '/v1/reports', z, { reason: 'spam', userId: y })).statusCode).toBe(404);
    const r = await w.send('POST', '/v1/reports', x, { reason: 'harassment', messageId: m.id, detail: 'please look', alsoBlock: true });
    expect(r.statusCode).toBe(201);
    expect(json(r).blocked).toBe(true);
    const open = (await listOpenReports(w.db)).filter((o) => o.targetUserId === y);
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ reason: 'harassment', detail: 'please look', messageId: m.id, threadId: t });
    // the block took effect: the chat is gone for both
    expect((await w.get(`/v1/threads/${t}`, y)).statusCode).toBe(404);
    // a person in a shared chat can be reported without a message
    const q = await w.user('rp-d');
    await w.friends(x, q);
    expect((await w.send('POST', '/v1/reports', x, { reason: 'spam', userId: q })).statusCode).toBe(201);
  });
  it('at most 20 reports per day', async () => {
    const x = await w.user('rl-rep');
    const y = await w.user('rl-rep2');
    await w.friends(x, y);
    for (let i = 0; i < CHAT_LIMITS.reportsPerDay; i++) expect((await w.send('POST', '/v1/reports', x, { reason: 'spam', userId: y })).statusCode).toBe(201);
    const over = await w.send('POST', '/v1/reports', x, { reason: 'spam', userId: y });
    expect(over.statusCode).toBe(429);
    expect(json(over).code).toBe('RATE_LIMITED');
  });
});

describe('friend ring for the Moon', () => {
  it('orders by last chat; near <= 7 d, mid <= 30 d, far; never-chatted by when they became ダチ (newest first); 12 at a time', async () => {
    const me = await w.user('ring-me');
    const now = w.clock().getTime();
    const mk = async (name: string, chatDaysAgo: number | null, dachiDaysAgo: number) => {
      const u = await w.user(`ring-${name}`);
      await w.db.execute((await import('drizzle-orm')).sql`UPDATE users SET display_name = ${name} WHERE id = ${u}::uuid`);
      await w.friends(me, u, new Date(now - dachiDaysAgo * DAY).toISOString());
      if (chatDaysAgo != null) {
        const t = await k.dm(me, u);
        w.setNow(now - chatDaysAgo * DAY);
        await k.say(u, t, `hi from ${name}`);
        w.setNow(now);
      }
      return u;
    };
    const day1 = await mk('day1', 1, 100);
    const day6 = await mk('day6', 6.9, 100);
    const day8 = await mk('day8', 8, 100);
    const day29 = await mk('day29', 29, 100);
    const day31 = await mk('day31', 31, 100);
    const day300 = await mk('day300', 300, 100);
    const newbie = await mk('newbie', null, 2);
    const oldie = await mk('oldie', null, 60);
    const stranger = await w.user('ring-stranger');
    const blocked = await mk('blocked', 1, 10);
    await w.block(me, blocked);
    const r = json(await w.get('/v1/me/moon/friends', me));
    expect(r.items.map((i: { displayName: string; band: string }) => `${i.displayName}:${i.band}`)).toEqual([
      'day1:near', 'day6:near', 'day8:mid', 'day29:mid', 'day31:far', 'day300:far', 'newbie:far', 'oldie:far',
    ]);
    expect(r.items.find((i: { userId: string }) => i.userId === stranger)).toBeUndefined();
    expect(r.items[0]).toMatchObject({ userId: day1, unread: 1, lastChatAt: expect.any(String), threadId: expect.any(String) });
    expect(r.items[6]).toMatchObject({ userId: newbie, lastChatAt: null, unread: 0, threadId: null });
    expect(r.unreadTotal).toBeGreaterThanOrEqual(6);
    void day6; void day8; void day29; void day31; void day300; void oldie;
  });
  it('streams 12 at a time with an offset cursor', async () => {
    const me = await w.user('ring2-me');
    const ids: string[] = [];
    for (let i = 0; i < 30; i++) {
      const u = await w.user(`ring2-${i}`);
      await w.friends(me, u, new Date(w.clock().getTime() - (i + 1) * DAY).toISOString());
      ids.push(u);
    }
    const p1 = json(await w.get('/v1/me/moon/friends', me));
    expect(p1.items).toHaveLength(12);
    expect(p1.nextCursor).toBe('12');
    const p2 = json(await w.get(`/v1/me/moon/friends?cursor=${p1.nextCursor}`, me));
    const p3 = json(await w.get(`/v1/me/moon/friends?cursor=${p2.nextCursor}`, me));
    expect(p3.items).toHaveLength(6);
    expect(p3.nextCursor).toBeNull();
    // never chatted: the friend who became ダチ most recently comes first
    expect([...p1.items, ...p2.items, ...p3.items].map((i: { userId: string }) => i.userId)).toEqual(ids);
    expect(p1.items.every((i: { band: string }) => i.band === 'far')).toBe(true);
  });
  it('a friend whose only chat expired is far and counted as never chatted', async () => {
    const me = await w.user('ring3-me');
    const f = await w.user('ring3-f');
    await w.friends(me, f);
    const t = await k.dm(me, f);
    const base = w.clock().getTime();
    w.setNow(base - 500 * DAY);
    await k.say(f, t, 'long ago');
    w.setNow(base);
    const r = json(await w.get('/v1/me/moon/friends', me));
    expect(r.items[0]).toMatchObject({ userId: f, band: 'far', lastChatAt: null });
  });
});

describe('account deletion removes the person\'s chat content', () => {
  it('messages, Bati chats, 1-1 chats, group membership, blocks and reports; nothing is left that names them', async () => {
    const { deleteUserChat } = await import('../src/chat/maintenance');
    const x = await w.user('del-x');
    const y = await w.user('del-y');
    const z = await w.user('del-z');
    await w.friends(x, y);
    await w.friends(x, z);
    await w.friends(y, z);
    const dmT = await k.dm(x, y);
    await k.say(x, dmT, 'x says');
    await k.say(y, dmT, 'y says');
    const g = await k.group(x, 'del group', [y, z]);
    await k.say(x, g, 'x in group');
    await k.say(y, g, 'y in group');
    const bati = json(await w.send('POST', '/v1/threads/bati', x, {})).id as string;
    await k.say(x, bati, 'to bati');
    await w.send('POST', '/v1/reports', y, { reason: 'spam', userId: x });
    await w.send('POST', '/v1/reports', x, { reason: 'spam', userId: z });
    await w.send('POST', '/v1/blocks', x, { userId: z });
    const res = await deleteUserChat({ db: w.db, clock: w.clock, mediaBase: '' }, x);
    expect(res.messages).toBeGreaterThanOrEqual(4);
    const one = async (s: string) => Number((await w.sql.query<{ n: string }>(s, [x])).rows[0].n);
    expect(await one(`SELECT count(*)::text n FROM messages WHERE sender_id = $1`)).toBe(0);
    expect(await one(`SELECT count(*)::text n FROM thread_members WHERE user_id = $1`) - (await one(`SELECT count(*)::text n FROM thread_members WHERE user_id = $1 AND thread_id = '${dmT}'`))).toBe(0);
    expect(await one(`SELECT count(*)::text n FROM threads WHERE bati_user_id = $1 OR created_by = $1`)).toBe(0);
    expect(await one(`SELECT count(*)::text n FROM reports WHERE target_user_id = $1 OR reporter_id = $1`)).toBe(0);
    expect(await one(`SELECT count(*)::text n FROM blocks WHERE blocker_id = $1 OR blocked_id = $1`)).toBe(0);
    // y no longer sees the 1-1 chat nor its text; the group goes on without x's lines
    expect((await w.get(`/v1/threads/${dmT}`, y)).statusCode).toBe(404);
    expect((await k.msgs(y, g)).items.map((m) => m.text).filter(Boolean)).toEqual(['y in group']);
    const gt = json(await w.get(`/v1/threads/${g}`, y));
    expect(gt.memberCount).toBe(2);
    expect(gt.members.some((m: { userId: string }) => m.userId === x)).toBe(false);
    expect(gt.members.some((m: { role: string }) => m.role === 'admin')).toBe(true);
    // a one-to-one shell is cleaned by the purge job; no message of the chat remains
    expect(Number((await w.sql.query<{ n: string }>(`SELECT count(*)::text n FROM messages WHERE thread_id = $1`, [dmT])).rows[0].n)).toBe(0);
    const { purgeExpired } = await import('../src/chat/maintenance');
    await purgeExpired({ db: w.db, clock: w.clock, mediaBase: '' });
    expect(await one(`SELECT count(*)::text n FROM thread_members WHERE user_id = $1`)).toBe(0);
    // the users row can now be removed without a foreign-key error
    await w.sql.query(`DELETE FROM friendships WHERE user_id = $1 OR friend_id = $1`, [x]);
    await w.sql.query(`DELETE FROM users WHERE id = $1`, [x]);
  });
});

describe('notification rule (data only)', () => {
  it('at most one per chat per hour, only with unread, not for muted chats, one winner among parallel callers', async () => {
    const { claimUnreadNotification, listNotifiable } = await import('../src/chat/maintenance');
    const x = await w.user('nt-a');
    const y = await w.user('nt-b');
    await w.friends(x, y);
    const t = await k.dm(x, y);
    const ctx = { db: w.db, clock: w.clock, mediaBase: '' };
    expect(await claimUnreadNotification(ctx, y, t)).toBe(false); // nothing unread
    await k.say(x, t, 'ping');
    expect((await listNotifiable(ctx)).some((n) => n.userId === y && n.threadId === t && n.unread === 1)).toBe(true);
    const wins = await Promise.all([1, 2, 3].map(() => claimUnreadNotification(ctx, y, t)));
    expect(wins.filter(Boolean)).toHaveLength(1);
    expect((await listNotifiable(ctx)).some((n) => n.userId === y && n.threadId === t)).toBe(false);
    await k.say(x, t, 'ping 2');
    expect(await claimUnreadNotification(ctx, y, t)).toBe(false);
    w.advance(59 * 60_000);
    expect(await claimUnreadNotification(ctx, y, t)).toBe(false);
    w.advance(2 * 60_000);
    expect(await claimUnreadNotification(ctx, y, t)).toBe(true);
    await k.say(x, t, 'ping 3');
    await w.send('PUT', `/v1/threads/${t}/mute`, y, { muted: true });
    w.advance(2 * 3600_000);
    expect(await claimUnreadNotification(ctx, y, t)).toBe(false); // muted
    expect(await claimUnreadNotification(ctx, x, t)).toBe(false); // the sender has nothing unread
  });
});

describe('Bati chat storage', () => {
  it('one thread per topic; Bati lines have no sender and count as unread; the thread is the owner\'s alone', async () => {
    const { appendBatiMessage } = await import('../src/chat/service');
    const x = await w.user('bt-a');
    const y = await w.user('bt-b');
    await w.friends(x, y);
    const a = json(await w.send('POST', '/v1/threads/bati', x, { topic: 'draw' }));
    const again = json(await w.send('POST', '/v1/threads/bati', x, { topic: 'draw' }));
    const other = json(await w.send('POST', '/v1/threads/bati', x, { topic: 'song' }));
    expect(again.id).toBe(a.id);
    expect(other.id).not.toBe(a.id);
    expect(a).toMatchObject({ type: 'bati', memberCount: 1, retentionDays: 88 });
    await k.say(x, a.id, 'make me a cat');
    const reply = await appendBatiMessage({ db: w.db, clock: w.clock, mediaBase: '' }, a.id, 'here is a cat draft', { mood: 'happy' });
    expect(reply).toMatchObject({ senderId: null, text: 'here is a cat draft', meta: { mood: 'happy' } });
    expect(await k.unread(x, a.id)).toBe(1);
    expect((await w.get(`/v1/threads/${a.id}`, y)).statusCode).toBe(404);
    expect((await w.send('POST', `/v1/threads/${a.id}/members`, x, { userIds: [y] })).statusCode).toBe(400);
  });
});
