import { describe, expect, it } from 'vitest';
import { fromInteriorWork, fromOshiPost, fromShowItem, fromSkyPost, fromTripWork, type WorkRef } from './work';

const keys = (w: WorkRef) => [w.id, w.kind, w.title, w.cover, w.authorName];
describe('one Work type: adapters from the five older post types', () => {
  it('maps each with its cover, author and dates', () => {
    expect(keys(fromSkyPost({ id: 's1', title: 'T', src: '/a.webp', tags: ['x'], createdAt: 5, who: 2, name: 'ミオ' }))).toEqual(['s1', 'art', 'T', '/a.webp', 'ミオ']);
    const o = fromOshiPost({ id: 'o1', title: 'T', image: '/b.webp', authorName: 'ソラ', createdAt: 7, keeps: 9, price: 8 }, 'jupiter', 'ramen');
    expect(keys(o)).toEqual(['o1', 'art', 'T', '/b.webp', 'ソラ']);
    expect(o).toMatchObject({ keeps: 9, price: 8, categoryId: 'ramen', publishedAt: 7 });
    const i = fromInteriorWork({ id: 'i1', title: 'T', image: '/c.webp', createdAt: 1, planetId: null, publishedAt: null, pinned: true }, { id: 'me', name: 'わたし' });
    expect(i).toMatchObject({ planet: null, publishedAt: null, pinned: true, authorId: 'me' });
    const s = fromShowItem({ id: 'x', authorId: 'a', authorName: 'A', title: 'T', image: '/d.webp', createdAt: 3, kind: 'music', source: 'dachi' }, 'mercury');
    expect(s).toMatchObject({ kind: 'song', planet: 'mercury', cover: '/d.webp' });
    expect(s.media.t).toBe('audio');
    expect(fromTripWork({ id: 't', title: 'T', createdAt: 2, src: '/e.webp' }, { id: 'f', name: 'F' })).toMatchObject({ kind: 'art', cover: '/e.webp', authorId: 'f' });
  });
  it('carries no rank field', () => {
    const o = fromOshiPost({ id: 'o', title: 'T', image: '/b', authorName: 'A', createdAt: 0, keeps: 1 });
    expect(Object.keys(o).some((k) => /rank/i.test(k))).toBe(false);
  });
});
