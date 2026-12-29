import { describe, expect, it, vi } from 'vitest';
import type { Profile, ProfileAdapter, Res } from '@/lib/profile/adapter';
import type { ProfileInput } from '@/lib/profile/flow';
import { avatarBody, createCoreStartApi, resultOf } from './coreApi';
import { DEFAULT_AVATAR } from './flow';

const prof = (o: Partial<Profile> = {}): Profile => ({ complete: true, writable: true, displayName: 'ゆめ', memberColor: 'sakura', robeStyle: 'full', avatar: { kind: 'animal', id: 'cat' }, planetAvatar: null, glassesId: null, maskId: null, glassesWear: null, earsId: null, avatarLook: 'normal', guardianPermissionChecked: false, birthSet: true, ageTier: 'adult', guardianConsent: false, faceConsent: null, permissions: { planets: true, avatarKinds: ['animal'], facePhoto: false, faceNeedsGuardianPermission: false, faceMoonOnly: false, purchases: 'allowed' }, ...o });
const NOW = () => new Date('2026-12-29T00:00:00Z');
function fake(answers: Res<Profile>[] = []) {
  const puts: ProfileInput[] = [];
  let gets = 0;
  const queue = [...answers];
  const adapter: ProfileAdapter = {
    async get() { gets++; return { ok: true, value: prof() }; },
    async put(b) { puts.push(b); return queue.shift() ?? { ok: true, value: prof() }; },
  };
  return { adapter, puts, gets: () => gets };
}
const NET: Res<Profile> = { ok: false, error: { code: 'NETWORK' } };

describe('saveReception: the first PUT (name + birth, the default avatar)', () => {
  it('sends the name, the birth and the DEFAULT avatar in ONE PUT (same body for every age)', async () => {
    for (const birth of [[2018, 5], [2012, 5], [2009, 5], [1995, 5]] as const) {
      const f = fake();
      const api = createCoreStartApi({ adapter: f.adapter, now: NOW });
      expect(await api.saveReception('  ゆめ ', birth[0], birth[1])).toEqual({ ok: true });
      expect(f.puts).toHaveLength(1);
      expect(f.puts[0]).toEqual({ displayName: 'ゆめ', birth: { year: birth[0], month: birth[1] }, memberColor: DEFAULT_AVATAR.colour, robeStyle: 'full', avatar: { kind: 'animal', id: DEFAULT_AVATAR.animal }, avatarLook: DEFAULT_AVATAR.look });
    }
  });
  it('a name or a birth the screens refuse never reaches the core', async () => {
    const f = fake();
    const api = createCoreStartApi({ adapter: f.adapter, now: NOW });
    expect(await api.saveReception('', 1995, 5)).toEqual({ ok: false, code: 'NAME' });
    expect(await api.saveReception('a@b.cc', 1995, 5)).toEqual({ ok: false, code: 'NAME' });
    expect(await api.saveReception('ゆめ', 2026, 1)).toEqual({ ok: false, code: 'BIRTH' }); // under the minimum age
    expect(await api.saveReception('ゆめ', 1995, 13)).toEqual({ ok: false, code: 'BIRTH' });
    expect(f.puts).toHaveLength(0);
  });
  it('the core\'s own refusals keep their field: name -> NAME, birth (also birth_locked) -> BIRTH, others -> OTHER', async () => {
    const f = fake([{ ok: false, error: { code: 'BAD_REQUEST', field: 'displayName', reason: 'name_reserved' } }, { ok: false, error: { code: 'STATE_CONFLICT', field: 'birth', reason: 'birth_locked' } }, { ok: false, error: { code: 'FEATURE_DISABLED' } }]);
    const api = createCoreStartApi({ adapter: f.adapter, now: NOW });
    expect(await api.saveReception('ゆめ', 1995, 5)).toEqual({ ok: false, code: 'NAME' });
    expect(await api.saveReception('ゆめ', 1995, 5)).toEqual({ ok: false, code: 'BIRTH' });
    expect(await api.saveReception('ゆめ', 1995, 5)).toEqual({ ok: false, code: 'OTHER' });
  });
  it('offline: NETWORK, and the same button works again (the retry sends a new PUT, then it is done)', async () => {
    const f = fake([NET]);
    const api = createCoreStartApi({ adapter: f.adapter, now: NOW });
    expect(await api.saveReception('ゆめ', 1995, 5)).toEqual({ ok: false, code: 'NETWORK' });
    expect(await api.saveReception('ゆめ', 1995, 5)).toEqual({ ok: true });
    expect(f.puts).toHaveLength(2);
  });
  it('no double save: a second tap while the first runs shares it; a repeat after success sends nothing', async () => {
    const f = fake();
    const api = createCoreStartApi({ adapter: f.adapter, now: NOW });
    const [a, b] = await Promise.all([api.saveReception('ゆめ', 1995, 5), api.saveReception('ゆめ', 1995, 5)]);
    expect(a).toEqual({ ok: true }); expect(b).toEqual({ ok: true });
    expect(await api.saveReception('ゆめ', 1995, 5)).toEqual({ ok: true });
    expect(f.puts).toHaveLength(1);
  });
  it('a dead session tells the host (and the flow shows its calm line)', async () => {
    const lost = vi.fn();
    const f = fake([{ ok: false, error: { code: 'UNAUTHENTICATED' } }]);
    const api = createCoreStartApi({ adapter: f.adapter, onAuthLost: lost, now: NOW });
    expect(await api.saveReception('ゆめ', 1995, 5)).toEqual({ ok: false, code: 'OTHER' });
    expect(lost).toHaveBeenCalledTimes(1);
  });
});

describe('saveAvatar: the second PUT (animal, colour, look, robe)', () => {
  it('after the reception: the same name, NO birth, the avatar fields; classic robe is not sent', async () => {
    const f = fake();
    const api = createCoreStartApi({ adapter: f.adapter, now: NOW });
    await api.saveReception('ゆめ', 1995, 5);
    expect(await api.saveAvatar({ animal: 'wolf', colour: 'ruri', look: 'bold', robe: 'midnight' })).toEqual({ ok: true });
    expect(f.puts).toHaveLength(2);
    expect(f.puts[1]).toEqual({ displayName: 'ゆめ', memberColor: 'ruri', robeStyle: 'full', avatar: { kind: 'animal', id: 'wolf' }, avatarLook: 'bold', avatarRobe: 'midnight' });
    expect('birth' in f.puts[1]).toBe(false);
    expect(f.gets()).toBe(0); // the name was kept
    await api.saveAvatar({ animal: 'dog', colour: 'mint', look: 'soft', robe: 'classic' });
    expect('avatarRobe' in f.puts[2]).toBe(false);
    expect(avatarBody('x', { animal: 'cat', colour: 'sky', look: 'normal' })).not.toHaveProperty('avatarRobe');
  });
  it('after a reload (no name in memory) the name comes from the core\'s own profile; a profile without a reception is refused', async () => {
    const f = fake();
    const api = createCoreStartApi({ adapter: f.adapter, now: NOW });
    expect(await api.saveAvatar({ animal: 'deer', colour: 'fuji', look: 'normal', robe: 'ombre' })).toEqual({ ok: true });
    expect(f.gets()).toBe(1);
    expect(f.puts[0].displayName).toBe('ゆめ');
    const empty: ProfileAdapter = { get: async () => ({ ok: true, value: prof({ complete: false, displayName: '' }) }), put: async () => { throw new Error('must not PUT'); } };
    expect(await createCoreStartApi({ adapter: empty, now: NOW }).saveAvatar(DEFAULT_AVATAR)).toEqual({ ok: false, code: 'OTHER' });
  });
  it('offline then retry; the same avatar twice is one PUT; a different one after it is a new PUT', async () => {
    const f = fake([{ ok: true, value: prof() }, NET]);
    const api = createCoreStartApi({ adapter: f.adapter, now: NOW });
    await api.saveReception('ゆめ', 1995, 5);
    const a = { animal: 'koala', colour: 'tamago', look: 'soft' } as const;
    expect(await api.saveAvatar(a)).toEqual({ ok: false, code: 'NETWORK' });
    expect(await api.saveAvatar(a)).toEqual({ ok: true });
    expect(await api.saveAvatar(a)).toEqual({ ok: true });
    expect(f.puts).toHaveLength(3);
    expect(await api.saveAvatar({ ...a, look: 'bold' })).toEqual({ ok: true });
    expect(f.puts).toHaveLength(4);
    expect(await api.saveAvatar(a)).toEqual({ ok: true }); // back to the first: it is not the last saved one any more
    expect(f.puts).toHaveLength(5);
  });
  it('a failed avatar save can be repeated at once and a parallel double tap is one request', async () => {
    const f = fake([{ ok: true, value: prof() }, NET]);
    const api = createCoreStartApi({ adapter: f.adapter, now: NOW });
    await api.saveReception('ゆめ', 1995, 5);
    const a = { animal: 'sheep', colour: 'wakaba', look: 'normal' } as const;
    const [x, y] = await Promise.all([api.saveAvatar(a), api.saveAvatar(a)]);
    expect(x).toEqual({ ok: false, code: 'NETWORK' }); expect(y).toEqual(x);
    expect(f.puts).toHaveLength(2);
    expect(await api.saveAvatar(a)).toEqual({ ok: true });
    expect(f.puts).toHaveLength(3);
  });
});

describe('resultOf', () => {
  it('maps the adapter errors', () => {
    expect(resultOf({ ok: true, value: prof() })).toEqual({ ok: true });
    expect(resultOf({ ok: false, error: { code: 'RATE_LIMITED' } })).toEqual({ ok: false, code: 'NETWORK' });
    expect(resultOf({ ok: false, error: { code: 'AGE_RESTRICTED', field: 'avatar' } })).toEqual({ ok: false, code: 'OTHER' });
  });
});
