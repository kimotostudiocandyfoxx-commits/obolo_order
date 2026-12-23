import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeMediaBackend } from '../src/media/backend';
import { cleanFriendCode, friendReason, makeFriendCode, redeemFriendCode, removeFriend } from '../../web/lib/core/friends';
import { chatImageOpen, sha256Hex, uploadChatImage } from '../../web/lib/core/chat/upload';
import { createChatClient } from '../../web/lib/core/chat/chatClient';
import { makeWorld, type World } from './setup';

/**
 * The web's friend-code client and picture upload (apps/web/lib/core) against THIS server: the real client code, the network is app.inject, and the
 * object store is the core's fake backend (the PUT goes to it, standing in for R2). Fails if the web's idea of the routes drifts from the core.
 */
let w: World;
let backend: FakeMediaBackend;
let ann: string, bob: string;
beforeAll(async () => {
  backend = new FakeMediaBackend();
  w = await makeWorld({ backend });
  ann = await w.user('wf-ann');
  bob = await w.user('wf-bob');
});
afterAll(async () => void (await w.close()));

const fetchFor = (who: string) => (async (url: string, init: RequestInit) => {
  const u = String(url);
  if (u.startsWith('https://upload.fake.invalid/')) {
    // the presigned PUT: the fake store records the object as the real one would report it after the app's export
    const bytes = (init.body as Blob).size;
    backend.put(u.replace('https://upload.fake.invalid/', ''), { bytes, meta: { mime: 'image/jpeg', width: 800, height: 600, hasExif: false } });
    return new Response(null, { status: 200 });
  }
  const path = u.replace('http://core.test', '');
  const r = await w.app.inject({ method: init.method as 'GET', url: path, headers: { ...(init.headers as Record<string, string>), 'x-dev-user': who }, payload: init.body as string | undefined });
  return new Response(r.statusCode === 204 || r.statusCode === 304 ? null : r.body, { status: r.statusCode, headers: { 'content-type': 'application/json' } });
}) as unknown as typeof fetch;
const net = (who: string) => ({ baseUrl: 'http://core.test', fetchImpl: fetchFor(who), token: () => null, devUser: () => who });

describe('friend code: the web client against the core', () => {
  it('make, redeem (typed loosely), see each other in the ring, wrong code reads as "invalid", remove', async () => {
    const mine = await makeFriendCode(net(ann));
    expect(mine.ok).toBe(true);
    if (!mine.ok) return;
    const loose = ` ${mine.value.code.toLowerCase().replace('-', ' ')} `;
    expect(cleanFriendCode(loose)).toBe(mine.value.code.replace('-', ''));
    const bad = await redeemFriendCode('ZZZZ-ZZZZ', net(bob));
    expect(bad.ok ? null : friendReason(bad.error)).toBe('invalid');
    const r = await redeemFriendCode(loose, net(bob));
    expect(r).toMatchObject({ ok: true, value: { friend: { userId: ann, displayName: 'wf-ann' }, already: false } });
    const ring = await createChatClient({ ...net(bob) }).ring();
    expect(ring.items.map((i) => i.displayName)).toEqual(['wf-ann']);
    expect((await removeFriend(ann, net(bob))).ok).toBe(true);
    expect((await createChatClient({ ...net(bob) }).ring()).items).toEqual([]);
  });
});

describe('picture upload: the web client against the core', () => {
  const jpeg = () => new Blob([new Uint8Array(2000).fill(7)], { type: 'image/jpeg' });
  it('says open when an object store is wired', async () => {
    expect(await chatImageOpen(net(ann))).toBe(true);
  });
  it('register -> PUT -> complete gives a ready media id that a chat message may carry; the same file again is the same id', async () => {
    await w.friends(ann, bob);
    const up = await uploadChatImage(jpeg(), net(ann));
    expect(up.ok).toBe(true);
    if (!up.ok) return;
    const c = createChatClient({ ...net(ann) });
    const th = await c.openDm(bob);
    const sent = await c.send(th.id, { kind: 'image', mediaId: up.mediaId, meta: { v: 1 } }, 'img-key-0001');
    expect(sent.message.kind).toBe('image');
    expect(sent.message.media?.mime).toBe('image/jpeg');
    const again = await uploadChatImage(jpeg(), net(ann));
    expect(again).toEqual({ ok: true, mediaId: up.mediaId });
    expect(await sha256Hex(jpeg())).toHaveLength(64);
  });
  it('a picture that is not in the preset is refused at complete with BAD_MEDIA_PRESET', async () => {
    const f = fetchFor(ann);
    const bigFetch = (async (url: string, init: RequestInit) => {
      if (String(url).startsWith('https://upload.fake.invalid/')) {
        backend.put(String(url).replace('https://upload.fake.invalid/', ''), { bytes: (init.body as Blob).size, meta: { mime: 'image/jpeg', width: 4000, height: 3000, hasExif: false } });
        return new Response(null, { status: 200 });
      }
      return f(url, init);
    }) as unknown as typeof fetch;
    const odd = new Blob([new Uint8Array(1500).fill(9)], { type: 'image/jpeg' });
    const r = await uploadChatImage(odd, { ...net(ann), fetchImpl: bigFetch });
    expect(r).toMatchObject({ ok: false, code: 'BAD_MEDIA_PRESET', status: 422 });
  });
});
