import { HALF_MAKE_MANA } from '@obolo/shared';
import { describe, expect, it, vi } from 'vitest';
import { HalfWorkService } from './half-work.service';

/** 半月編 H5: the 中級 game / craft — paid with the confirm (M-R502), made once, given back when the making fails */
function svc(o: { state?: Record<string, unknown>; made?: unknown; game?: () => Promise<unknown>; painted?: boolean } = {}) {
  const charge = vi.fn(async () => ({ repeat: false, refund: refund }));
  const refund = vi.fn(async () => undefined);
  const half = { get: vi.fn(async () => ({ rank: 'new', born: true, step: 6, nextAt: null, ...o.state })) };
  const games = { makeHalfRhythm: vi.fn(o.game ?? (async () => ({ id: 'g1', title: 'リズム', active: 0, versionsJson: [{ title: 'リズム', howTo: 'タップ' }] }))) };
  const media = { storeImage: vi.fn(async () => ({ url: 'https://m/x.png' })) };
  const s = new HalfWorkService({} as never, half as never, { charge } as never, games as never, media as never, { name: 'mock' } as never, { LOOK_RUNWARE_KEY: o.painted === false ? '' : 'rw' } as never, { name: 'cut', remove: vi.fn(async (i: unknown) => i) } as never);
  const made = vi.fn(async () => o.made ?? null);
  Object.assign(s, { madeGame: made, madeCraft: made });
  return { s, charge, refund, half, games };
}
const confirm = { id: '00000000-0000-4000-8000-000000000001', price: HALF_MAKE_MANA.game };

describe('HalfWorkService (HALF-S008 / S009)', () => {
  it('the game: charged at the script estimate with the yes, then made from the two answers', async () => {
    const { s, charge, games } = svc();
    const v = await s.game('u1', { world: 'sea', mode: 'tap', confirm });
    expect(charge).toHaveBeenCalledWith(expect.anything(), 'u1', 'gameTrial', undefined, expect.objectContaining({ confirm, required: true, price: HALF_MAKE_MANA.game }));
    expect((games.makeHalfRhythm.mock.calls[0] as unknown[])[2]).toContain('海の中');
    expect(v).toMatchObject({ gameId: 'g1', world: 'sea', mode: 'tap', again: false });
  });

  it('no remake: made before → the same game, nothing charged, even after the step moved on', async () => {
    const { s, charge } = svc({ made: { id: 'g0', title: '前の', active: 0, versionsJson: [{ title: '前の' }] }, state: { step: 7, nextAt: '2099-01-01' } });
    expect(await s.game('u1', { world: 'sky', mode: 'jump', confirm })).toMatchObject({ gameId: 'g0', again: true });
    expect(charge).not.toHaveBeenCalled();
  });

  it('only on its own step (in order, its 88 minutes over)', async () => {
    await expect(svc({ state: { step: 5 } }).s.game('u1', { world: 'sky', mode: 'tap', confirm })).rejects.toMatchObject({ response: { error: { code: 'HALF_NOT_OPEN' } } });
    await expect(svc({ state: { nextAt: '2099-01-01T00:00:00Z' } }).s.game('u1', { world: 'sky', mode: 'tap', confirm })).rejects.toMatchObject({ response: { error: { code: 'HALF_NOT_OPEN' } } });
    await expect(svc({ state: { rank: null } }).s.game('u1', { world: 'sky', mode: 'tap', confirm })).rejects.toMatchObject({ response: { error: { code: 'ORDER_REQUIRED' } } });
  });

  it('a failed making gives the mana back', async () => {
    const { s, refund } = svc({
      game: async () => {
        throw new Error('model down');
      },
    });
    await expect(s.game('u1', { world: 'forest', mode: 'collect', confirm })).rejects.toThrow('model down');
    expect(refund).toHaveBeenCalled();
  });

  it('the craft is the 8th step and needs the painter', async () => {
    await expect(svc().s.craft('u1', { said: '扇子', confirm: { ...confirm, price: HALF_MAKE_MANA.craft } }, 'https://x')).rejects.toMatchObject({ response: { error: { code: 'HALF_NOT_OPEN' } } });
    await expect(svc({ state: { step: 7 }, painted: false }).s.craft('u1', { said: '扇子', confirm: { ...confirm, price: HALF_MAKE_MANA.craft } }, 'https://x')).rejects.toMatchObject({ response: { error: { code: 'MAKER_OFF' } } });
  });
});
