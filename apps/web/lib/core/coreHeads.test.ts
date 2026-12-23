import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearHeadFits, headFitFor } from '@/lib/user/head3dFit';

const state = { active: true, token: 't' as string | null, replies: [] as Array<unknown>, delay: 0 };
vi.mock('./flag', () => ({ coreActive: () => state.active, coreDevUser: () => null }));
vi.mock('./session', () => ({ coreSession: { token: () => state.token } }));
vi.mock('./request', () => ({ coreRequest: async (_m: string, path: string) => { if (state.delay) await new Promise((r) => setTimeout(r, state.delay)); const r = path.includes('friends') ? state.replies[1] : state.replies[0]; return r; } }));

import { loadCoreHeads, MAX_FRIEND_HEADS, useFigBody } from './coreHeads';

const ready = (m: string, fit = { s: 1.2, dy: 0.01, dx: 0, yaw: 0 }) => ({ state: 'ready', version: 1, urls: { m, s: m.replace('m.glb', 's.glb') }, fit, colours: { skin: '#aa8866', hair: '#221100' } });
afterEach(() => { clearHeadFits(); state.active = true; state.token = 't'; state.delay = 0; });

describe('loadCoreHeads (the plaza never waits on the core and never breaks without it)', () => {
  it('off / signed out / a failed answer / a slow answer = nothing', async () => {
    state.active = false; expect(await loadCoreHeads()).toEqual({ me: null, friends: {}, robes: {} });
    state.active = true; state.token = null; expect(await loadCoreHeads()).toEqual({ me: null, friends: {}, robes: {} });
    state.token = 't'; state.replies = [{ ok: false }, { ok: false }]; expect((await loadCoreHeads()).me).toBeNull();
    state.replies = [{ ok: true, value: { head3d: ready('/a/m.glb') } }, { ok: true, value: { items: [] } }]; state.delay = 80;
    expect(await loadCoreHeads(10)).toEqual({ me: null, friends: {}, robes: {} });
  });
  it('own head and friends: fits registered per tier file, at most MAX_FRIEND_HEADS friends, robes for friends without a head too', async () => {
    const items = Array.from({ length: 20 }, (_, i) => ({ userId: `u${i}`, head3d: i % 2 ? null : ready(`/f${i}/m.glb`), memberColor: 'sky', robeStyle: 'full' }));
    state.replies = [{ ok: true, value: { head3d: ready('/me/m.glb'), memberColor: 'coral', robeStyle: 'whitish' } }, { ok: true, value: { items } }];
    const h = await loadCoreHeads();
    expect(h.me?.m).toBe('/me/m.glb'); expect(h.me?.mc).toEqual({ color: 'coral', style: 'whitish' });
    expect(Object.keys(h.friends).length).toBe(10); expect(Object.keys(h.friends).length).toBeLessThanOrEqual(MAX_FRIEND_HEADS);
    expect(Object.keys(h.robes).length).toBe(20); expect(h.robes.u1).toEqual({ color: 'sky', style: 'full' }); // u1 has no head but still a colour
    expect(headFitFor('/me/m.glb')?.s).toBe(1.2); expect(headFitFor('/me/s.glb')?.s).toBe(1.2);
  });
  it('a head that is not ready is a stand-in (null), not an error', async () => {
    state.replies = [{ ok: true, value: { head3d: { state: 'running' } } }, { ok: true, value: { items: [{ userId: 'x', head3d: { state: 'failed' } }] } }];
    const h = await loadCoreHeads(); expect(h.me).toBeNull(); expect(h.friends).toEqual({});
  });
});

describe('useFigBody (the figure body is the default only when the core gave a head)', () => {
  const none = { me: null, friends: {} }, some = { me: { m: 'x' } as never, friends: {} };
  it('no core heads = the Moon body, exactly as before; core heads = the figure body; the query forces either', () => {
    expect(useFigBody(null, none)).toBe(false); expect(useFigBody(null, some)).toBe(true);
    expect(useFigBody(null, { me: null, friends: { a: {} as never } })).toBe(true);
    expect(useFigBody('fig', none)).toBe(true); expect(useFigBody('moon', some)).toBe(false);
  });
});
