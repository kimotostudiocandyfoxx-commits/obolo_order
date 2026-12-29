import { describe, expect, it, vi } from 'vitest';

const collected: string[] = [];
vi.mock('@/lib/core/flag', () => ({ coreActive: () => true, coreDevUser: () => null, CORE_URL: 'http://core.test' }));
vi.mock('./coreStore', () => ({ createCoreBluenaStore: () => ({ collectWork: async (id: string) => { collected.push(id); return { ok: true, value: { state: 'saved' } }; } }) }));

describe('keep in a Jupiter / Mercury room reaches the core', () => {
  it('a core work id is kept into Bluena through POST /v1/me/collects (collectWork)', async () => {
    const { keepWorkToBluena } = await import('./keep');
    const id = '00000000-0000-4000-8000-000000000042';
    expect(await keepWorkToBluena(id)).toEqual({ ok: true, value: { state: 'saved' } });
    expect(collected).toEqual([id]);
  });
  it('a room\'s mock work id (not a core id) requests nothing', async () => {
    const { keepWorkToBluena } = await import('./keep');
    expect(await keepWorkToBluena('recv-work-1')).toBeNull();
    expect(collected.length).toBe(1);
  });
});
