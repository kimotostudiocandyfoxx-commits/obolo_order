import { describe, expect, it } from 'vitest';
import { interiorFromCore, nameOfMockKey, plazaFromCore, roomFromCore, showItemOf, workFromCore } from './mapping';
import type { CorePlaza, CoreWork } from './types';

const plaza = (o: Partial<CorePlaza> = {}): CorePlaza => ({
  userId: '11111111-1111-4111-8111-111111111111', planet: 'jupiter', displayName: 'ミオ', memberColor: 'sakura', worksCount: 42, stage: 6,
  oshi: [{ categoryId: 'cat', word: 'ねこ' }], online: true, friendsOnly: false, relation: 'dachi', gated: false, rings: [], form: null, version: 1, ...o,
});
const work = (o: Partial<CoreWork> = {}): CoreWork => ({
  id: '22222222-2222-4222-8222-222222222222', kind: 'art', planet: 'jupiter', authorId: '11111111-1111-4111-8111-111111111111', authorName: 'ミオ', title: 'ねこのひるね',
  cover: 'https://m.test/a.webp', media: { t: 'art', src: 'https://m.test/a.webp' }, createdAt: 1000, publishedAt: 2000, tags: [], price: 0, pinned: false, flying: false, flyUntil: null, ...o,
});

describe('plazaFromCore', () => {
  it('maps the DTO onto UserPlaza: oshi -> oshiTrees, friendsOnly, relation dachi -> dachi, index -> who, member colour', () => {
    const u = plazaFromCore(plaza(), 3);
    expect(u).toMatchObject({ userId: '11111111-1111-4111-8111-111111111111', displayName: 'ミオ', planetId: 'jupiter', worksCount: 42, online: true, friendsOnly: false, dachi: true, who: 3, memberColor: 'sakura', ageClass: '18+' });
    expect(u.oshiTrees).toEqual([{ categoryId: 'cat', word: 'ねこ' }]);
  });
  it('a stranger is not a ダチ; the ダチのみ switch comes through; no colour -> the web default for that id', () => {
    const u = plazaFromCore(plaza({ relation: 'guest', friendsOnly: true, memberColor: null }), 0);
    expect(u).toMatchObject({ dachi: false, friendsOnly: true });
    expect(typeof u.memberColor).toBe('string');
  });
  it('oshi is capped at 8 and an unknown planet id does not break it', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ categoryId: `c${i}`, word: `w${i}` }));
    expect(plazaFromCore(plaza({ oshi: many }), 0).oshiTrees).toHaveLength(8);
    expect(plazaFromCore(plaza({ planet: 'zzz' }), 0).planetId).toBe('jupiter');
  });
});
describe('works', () => {
  it('workFromCore: price 0 -> null (a normal work), 8 stays; the media shape is the web\'s', () => {
    expect(workFromCore(work()).price).toBeNull();
    expect(workFromCore(work({ price: 8 })).price).toBe(8);
    expect(workFromCore(work()).media).toEqual({ t: 'art', src: 'https://m.test/a.webp' });
    expect(workFromCore(work({ planet: null })).planet).toBeNull();
  });
  it('interiorFromCore: image = the cover, price only when for sale (like the mock\'s rooms)', () => {
    expect(interiorFromCore(work())).toEqual({ id: work().id, title: 'ねこのひるね', image: 'https://m.test/a.webp', createdAt: 1000, planetId: 'jupiter', publishedAt: 2000, pinned: false });
    expect(interiorFromCore(work({ price: 8 })).price).toBe(8);
  });
  it('roomFromCore: the rings become the floors in ring order; ids the viewer does not hold are dropped; empty rings vanish', () => {
    const a = work({ id: 'a' }), b = work({ id: 'b' });
    const r = roomFromCore([a, b], { rings: [{ id: 'r1', name: 'さいしん', order: 1, workIds: ['b', 'x'] }, { id: 'r0', name: 'お気に入り', order: 0, workIds: ['a'] }, { id: 'r2', name: '', order: 2, workIds: [] }] });
    expect(r.works.map((w) => w.id)).toEqual(['a', 'b']);
    expect(r.floors).toEqual([{ id: 'r0', name: 'お気に入り', workIds: ['a'] }, { id: 'r1', name: 'さいしん', workIds: ['b'] }]);
  });
  it('showItemOf: a song is a music post, an artwork an art post; the garden key is the person', () => {
    const it1 = showItemOf(workFromCore(work({ kind: 'song', price: 8 })), { authorId: 'd-mio', gardenKey: 'g' });
    expect(it1).toMatchObject({ kind: 'music', source: 'dachi', authorId: 'd-mio', gardenKey: 'g', price: 8, image: 'https://m.test/a.webp', createdAt: 2000 });
    expect(showItemOf(workFromCore(work())).kind).toBe('art');
  });
});
describe('mock keys', () => {
  it('?plaza=mio, ?visit=friend1 and a sky author \'u:ナギ\' name a person; a core id does not', () => {
    expect(nameOfMockKey('mio')).toBe('ミオ');
    expect(nameOfMockKey('friend2')).toBe('ソラ');
    expect(nameOfMockKey('u:ナギ')).toBe('ナギ');
    expect(nameOfMockKey('11111111-1111-4111-8111-111111111111')).toBeNull();
    expect(nameOfMockKey('u:')).toBeNull();
  });
});
