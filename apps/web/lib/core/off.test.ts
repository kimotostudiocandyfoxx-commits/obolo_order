import { afterEach, describe, expect, it, vi } from 'vitest';
import { plazaRoom, mockRoom, plazaOwnerKey } from '@/lib/interior/mock';
import { hostShowItems } from '@/lib/planet/hostShow';
import { getPlazaProvider, mockPlazaProvider } from '@/lib/planet/plazas';
import { planetProvider } from '@/lib/planet/providers';
import { jupiterMockProvider } from '@/lib/showtime/jupiterProvider';
import { coreActive } from './flag';

/** flag off = exactly today's behaviour: the mock is what every seam returns, and nothing touches the network */
describe('core flag off', () => {
  afterEach(() => vi.restoreAllMocks());
  it('no build URL: the flag is off, whatever the query says', () => {
    expect(coreActive({ search: '?core=1', store: null })).toBe(false);
  });
  it('every seam is the mock and no request is made', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    expect(getPlazaProvider()).toBe(mockPlazaProvider);
    expect(planetProvider()).toBe(jupiterMockProvider);
    const mio = getPlazaProvider().get('mio', 'jupiter')!;
    expect(mio.userId).toBe('mio');
    expect(mockRoom(plazaOwnerKey('mio', 42), 1_800_000_000_000)).toEqual(plazaRoom('mio', 42, 1_800_000_000_000));
    expect(hostShowItems(mio, 1_800_000_000_000)).toHaveLength(12);
    await planetProvider().load({ planet: 'jupiter', selfId: 'me', now: 1_800_000_000_000, pushed: [] });
    expect(f).not.toHaveBeenCalled();
  });
});
