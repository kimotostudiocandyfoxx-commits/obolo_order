import { describe, expect, it } from 'vitest';
import { lookOf, lensOf, standInFor } from './look';
import { FRIEND_IDS } from '@/lib/moonchat/faceBoxes';
import { createCoreAdapter, fromCore, mapError, toCore } from './coreAdapter';
import { profileAdapter, setProfileAdapter } from './adapter';

describe('a saved profile -> how the stand-in figure is drawn', () => {
  it('colour + robe style recolour the robe; a face avatar adds ears and the round sunglasses', () => {
    const l = lookOf({ memberColor: 'sky', robeStyle: 'full', avatar: { kind: 'face', id: null }, glassesId: 'round', glassesWear: 'eyes', earsId: 'wolf' });
    expect(l.mc).toEqual({ color: 'sky', style: 'full' });
    expect(l.acc).toMatchObject({ glasses: 'round', ears: 'wolf', wear: 'eyes' });
    expect(l.acc?.lens).toBe(lensOf('sky'));
  });
  it('a generated figure replaces the stand-in overlay: its url travels, the ears and glasses are not drawn again (they are painted in), the recolour stays', () => {
    const l = lookOf({ memberColor: 'ruri', robeStyle: 'whitish', avatar: { kind: 'face', id: null }, glassesId: 'round', glassesWear: 'eyes', earsId: 'dog', figureUrl: 'https://m.test/h/ab/u/1/fig.webp' });
    expect(l).toEqual({ mc: { color: 'ruri', style: 'whitish' }, acc: null, figureUrl: 'https://m.test/h/ab/u/1/fig.webp' });
    // no figure (null / absent / not a face avatar) = the stand-in as before
    expect(lookOf({ memberColor: 'ruri', avatar: { kind: 'face', id: null }, earsId: 'dog', figureUrl: null }).figureUrl).toBeUndefined();
    expect(lookOf({ memberColor: 'ruri', avatar: { kind: 'mask', id: 'oni' }, figureUrl: 'https://m.test/x/fig.webp' }).figureUrl).toBeUndefined(); // only a face avatar has a generated figure
    // an animal avatar (Phase D) is the default profile: its own composed picture (an old fox is a wolf), whatever figure url a row might carry
    expect(lookOf({ memberColor: 'ruri', avatar: { kind: 'animal', id: 'fox' }, figureUrl: 'https://m.test/x/fig.webp' }).figureUrl).toBe('dp:wolf:ruri:normal');
  });
  it('nothing saved = nothing drawn; a missing robe style falls back to the default; no ears / glasses for a non-face avatar', () => {
    expect(lookOf(null)).toEqual({ mc: null, acc: null });
    expect(lookOf({ memberColor: null })).toEqual({ mc: null, acc: null });
    expect(lookOf({ memberColor: 'mint' }).mc).toEqual({ color: 'mint', style: 'whitish' });
    expect(lookOf({ memberColor: 'mint', avatar: { kind: 'animal', id: 'fox' }, earsId: 'dog', glassesId: 'round' }).acc).toBeNull();
    expect(lookOf({ memberColor: 'mint', avatar: { kind: 'face', id: null }, earsId: 'not-an-ear', glassesId: 'nope' }).acc).toBeNull();
  });
  it('a friend always gets the same stand-in body, never the member own one', () => {
    expect(standInFor('abc')).toBe(standInFor('abc'));
    expect(FRIEND_IDS).toContain(standInFor('abc'));
    expect(standInFor('abc')).not.toBe('e05');
  });
});

describe('core profile adapter mapping', () => {
  it('error codes keep field + reason; unknown -> BAD_REQUEST; no connection -> NETWORK; 401 -> UNAUTHENTICATED', () => {
    expect(mapError({ status: 403, code: 'AGE_RESTRICTED', field: 'avatar', reason: 'tier_not_allowed' })).toEqual({ code: 'AGE_RESTRICTED', field: 'avatar', reason: 'tier_not_allowed' });
    expect(mapError({ status: 409, code: 'STATE_CONFLICT', field: 'birth', reason: 'birth_locked' })).toMatchObject({ code: 'STATE_CONFLICT', reason: 'birth_locked' });
    expect(mapError({ status: 418, code: 'TEAPOT' })).toMatchObject({ code: 'BAD_REQUEST' });
    expect(mapError({ status: 0, code: 'UPSTREAM_UNAVAILABLE' })).toEqual({ code: 'NETWORK' });
    expect(mapError({ status: 401, code: 'WHATEVER' })).toMatchObject({ code: 'UNAUTHENTICATED' });
  });
  it('the PUT body drops the proposed maskId (the core body is strict); a read adds maskId:null', () => {
    const b = toCore({ displayName: 'a', birth: { year: 1995, month: 5 }, memberColor: 'sky', robeStyle: 'full', avatar: { kind: 'face' }, maskId: null, glassesId: 'round', glassesWear: 'eyes', earsId: 'wolf' });
    expect('maskId' in b).toBe(false);
    expect(fromCore({ complete: true } as never).maskId).toBeNull();
  });
  it('the adapter chosen by default is the localStorage mock (the core one needs NEXT_PUBLIC_CORE_URL and ?core=1); a test can set one', async () => {
    setProfileAdapter(null);
    const a = profileAdapter();
    expect(a).toBe(profileAdapter());
    const r = await a.get();
    expect(r.ok && r.value.complete).toBe(false);
    const own = createCoreAdapter({ baseUrl: 'http://x', fetchImpl: (async () => { throw new Error('down'); }) as never, token: () => 'T'.repeat(20) });
    setProfileAdapter(own);
    expect(profileAdapter()).toBe(own);
    setProfileAdapter(null);
  });
});
