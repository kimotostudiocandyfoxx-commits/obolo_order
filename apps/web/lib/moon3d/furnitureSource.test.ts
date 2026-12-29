import { describe, expect, it } from 'vitest';
import type { CoreWork } from '@/lib/core/types';
import { DEMO_ITEMS, fixedSource, itemOfWork } from './furnitureSource';
import { canFly, pickerItems, furnitureById } from './furniture';

const w = (o: Partial<CoreWork> = {}): CoreWork => ({ id: 'w', kind: 'art', planet: null, authorId: 'me', authorName: '', title: 't', cover: '/c.webp', media: { t: 'art', src: '' }, createdAt: 1, publishedAt: null, tags: [], price: null, pinned: false, flying: false, flyUntil: null, ...o });
describe('itemOfWork', () => {
  it('a private own work can be flown; a posted / flying one cannot', () => {
    expect(itemOfWork(w())).toMatchObject({ id: 'w', kind: 'art', mine: true, posted: false, title: 't', imageUrl: '/c.webp' });
    expect(itemOfWork(w({ publishedAt: 5 })).posted).toBe(true);
    expect(itemOfWork(w({ planet: 'jupiter' })).posted).toBe(true);
    expect(itemOfWork(w({ flying: true })).posted).toBe(true);
    expect(canFly(itemOfWork(w({ flying: true })))).toEqual({ ok: false, reason: 'already-posted' });
  });
});
describe('the demo', () => {
  it('Jupiter lists the two free pictures, Mercury the song', async () => {
    const items = await fixedSource(DEMO_ITEMS).list();
    expect(pickerItems(furnitureById('furn-jupiter')!, items).map((i) => i.id)).toEqual(['demo-art-1', 'demo-art-2']);
    expect(pickerItems(furnitureById('furn-mercury')!, items).map((i) => i.id)).toEqual(['demo-song-1']);
  });
});
