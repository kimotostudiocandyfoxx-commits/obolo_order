import { describe, expect, it } from 'vitest';
import { createSortQueue } from './sortQueue';
import type { ShowItem } from './types';

const it_ = (id: string): ShowItem => ({ id, authorId: 'm1', authorName: 'a', title: id, image: '/x.webp', createdAt: 1, kind: 'art', source: 'dachi' });

describe('sort queue', () => {
  it('plays exactly the given items once, in order, with no wrap and no bumpers', () => {
    const q = createSortQueue([it_('a'), it_('b'), it_('c')]);
    expect(q.size()).toBe(3);
    expect(q.current()).toMatchObject({ kind: 'item', item: { id: 'a' } });
    expect(q.atEnd()).toBe(false);
    q.next(); q.next();
    expect(q.atEnd()).toBe(true);
    expect(q.left()).toBe(0);
    q.next(); // past the end stays on the last
    expect(q.index()).toBe(2);
    expect(q.entries().every((e) => e.kind === 'item')).toBe(true);
  });
  it('an empty run is empty', () => {
    const q = createSortQueue([]);
    expect(q.size()).toBe(0);
    expect(q.current()).toBeNull();
    expect(q.atEnd()).toBe(true);
  });
});
