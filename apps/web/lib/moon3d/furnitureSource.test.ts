import { describe, expect, it } from 'vitest';
import type { BluenaEntry } from '@/lib/bluena/api';
import { DEMO_ITEMS, fixedSource, itemOfEntry } from './furnitureSource';
import { canFly, pickerItems, furnitureById } from './furniture';

const e = (o: Partial<BluenaEntry> = {}): BluenaEntry => ({ id: 'w', kind: 'art', source: 'made', title: 't', imageUrl: '/c.webp', author: 'me', ownerId: 'u', createdAt: 1, ...o });
describe('itemOfEntry (B1 Bluena entry -> a launch item)', () => {
  it('a ready own work can be flown; flown / taken-back ones cannot; a collected one is not mine', () => {
    expect(itemOfEntry(e())).toMatchObject({ id: 'w', kind: 'art', mine: true, posted: false, title: 't', imageUrl: '/c.webp' });
    expect(itemOfEntry(e({ fly: 'ready' })).posted).toBe(false);
    expect(itemOfEntry(e({ fly: 'posted' })).posted).toBe(true);
    expect(itemOfEntry(e({ fly: 'back' })).posted).toBe(true);
    expect(itemOfEntry(e({ source: 'collected' })).mine).toBe(false);
    expect(canFly(itemOfEntry(e({ fly: 'posted' })))).toEqual({ ok: false, reason: 'already-posted' });
    expect(canFly(itemOfEntry(e({ source: 'collected' })))).toEqual({ ok: false, reason: 'not-own' });
  });
});
describe('the demo', () => {
  it('Jupiter lists the two free pictures, Mercury the song', async () => {
    const items = await fixedSource(DEMO_ITEMS).list();
    expect(pickerItems(furnitureById('furn-jupiter')!, items).map((i) => i.id)).toEqual(['demo-art-1', 'demo-art-2']);
    expect(pickerItems(furnitureById('furn-mercury')!, items).map((i) => i.id)).toEqual(['demo-song-1']);
  });
});
