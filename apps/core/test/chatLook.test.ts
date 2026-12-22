import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RingDto, ChatMember } from '@obolo/core-types';
import { chatKit, json } from './chatKit';
import { makeWorld, testConfig, type World } from './setup';

// the ring and the chat members carry how a friend looks (robe style, avatar, glasses, ears), so the Moon needs no second request per friend
let w: World;
beforeAll(async () => { w = await makeWorld({ cfg: testConfig({ PROFILE_WRITE_ENABLED: 'true', FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true' }), start: '2026-12-20T12:00:00Z' }); });
afterAll(async () => void (await w.close()));

describe('friends look: ring + chat members', () => {
  it('a friend with a saved adult face profile shows robe, avatar, glasses and ears; one without a profile shows nulls (backward compatible)', async () => {
    const me = await w.user('look-me');
    const a = await w.user('look-a');
    const b = await w.user('look-b');
    await w.friends(me, a);
    await w.friends(me, b);
    const put = await w.send('PUT', '/v1/me/profile', a, {
      displayName: 'あいう', birth: { year: 1995, month: 5 }, memberColor: 'sky', robeStyle: 'full', avatar: { kind: 'face' },
      faceConsent: { version: '1', guardianPermissionChecked: false }, glassesId: 'round', glassesWear: 'eyes', earsId: 'wolf',
    });
    expect(put.statusCode, put.body).toBe(200);
    const ring = RingDto.parse(json(await w.get('/v1/me/moon/friends', me)));
    const ra = ring.items.find((x) => x.userId === a)!;
    expect(ra).toMatchObject({ memberColor: 'sky', robeStyle: 'full', avatar: { kind: 'face', id: null }, glassesId: 'round', glassesWear: 'eyes', earsId: 'wolf' });
    const rb = ring.items.find((x) => x.userId === b)!;
    expect(rb).toMatchObject({ robeStyle: null, avatar: null, glassesId: null, glassesWear: null, earsId: null });

    const k = chatKit(w);
    const t = await k.dm(me, a);
    const th = json(await w.get(`/v1/threads/${t}`, me));
    const m = ChatMember.parse(th.members.find((x: { userId: string }) => x.userId === a));
    expect(m).toMatchObject({ robeStyle: 'full', avatar: { kind: 'face', id: null }, glassesId: 'round', earsId: 'wolf' });
    // the list view carries it too
    const lst = json(await w.get('/v1/me/threads', me));
    expect(lst.items.find((x: { id: string }) => x.id === t).members[0]).toMatchObject({ earsId: 'wolf', robeStyle: 'full' });
  });
});
