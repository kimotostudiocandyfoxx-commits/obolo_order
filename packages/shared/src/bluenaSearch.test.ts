import { describe, expect, it } from 'vitest';
import { bluenaSearch, BluenaQuery, ruleBluenaQuery, type BluenaIndexed } from './bluenaSearch';

const NOW = Date.UTC(2026, 11, 8);
const ago = (d: number) => new Date(NOW - d * 86_400_000).toISOString();
const ITEMS: (BluenaIndexed & { id: string })[] = [
  { id: 'night', title: '月夜のワルツ', kind: 'song', createdAt: ago(3), tags: ['night', 'calm'] },
  { id: 'rock', title: 'はしれ！', kind: 'song', createdAt: ago(1), tags: ['rock', 'happy'] },
  { id: 'blue', title: 'うみ', kind: 'art', createdAt: ago(40), caption: 'blue sea and a lighthouse', tags: ['blue'] },
  { id: 'apollo', title: 'プレゼント', kind: 'art', createdAt: ago(5), people: ['アポロ'] },
];

describe('ask Bati in Bluena (client 2026-12-08)', () => {
  it('rules: 「この前の夜っぽい曲」', () => {
    expect(ruleBluenaQuery('この前の夜っぽい曲')).toEqual({ kinds: ['song'], moods: ['night'], withinDays: 14 });
  });
  it('rules: 「青い絵」 and 「アポロに送ったやつ」', () => {
    expect(ruleBluenaQuery('青い絵')).toMatchObject({ kinds: ['art'], colours: ['blue'] });
    expect(ruleBluenaQuery('アポロに送ったやつ').person).toBe('アポロ');
  });
  it('finds them on the device', () => {
    expect(bluenaSearch(ITEMS, ruleBluenaQuery('この前の夜っぽい曲'), NOW).map((x) => x.id)).toEqual(['night', 'rock']);
    expect(bluenaSearch(ITEMS, ruleBluenaQuery('青い絵'), NOW)[0].id).toBe('blue');
    expect(bluenaSearch(ITEMS, ruleBluenaQuery('アポロに送ったやつ'), NOW).map((x) => x.id)).toEqual(['apollo']);
  });
  it('the model\'s answer is checked', () => {
    expect(BluenaQuery.safeParse({ kinds: ['song'], withinDays: 7 }).success).toBe(true);
    expect(BluenaQuery.safeParse({ kinds: ['movie'] }).success).toBe(false);
  });
});
