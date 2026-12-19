import { describe, expect, it } from 'vitest';
import { GALLERY_MAX, HOUR, bestAndRotating, byKeeps, freshOf, galleryOf, isLongExit, startFloor, tiersOf, type OshiPost, type Selector } from './gallery';
import { mockTreePosts, treeInfo } from './mock';

const NOW = 1_800_000_000_000;
const p = (id: string, keeps: number, hAgo = 200): OshiPost => ({ id, title: id, image: `/${id}.webp`, authorName: 'x', createdAt: NOW - hAgo * HOUR, keeps });

describe('the 88 (most kept to Bluena)', () => {
  it('most kept first, ties by recency, then id; at most 88', () => {
    const list = [p('a', 5), p('b', 9), p('c', 5, 100), p('d', 0), p('e', 5, 100)];
    expect(byKeeps(list, 88, NOW).map((x) => x.id)).toEqual(['b', 'c', 'e', 'a', 'd']);
    expect(byKeeps(mockTreePosts('ramen', NOW), 88, NOW)).toHaveLength(GALLERY_MAX);
  });
  it('the selector is pluggable', () => {
    const newest: Selector = (posts, n) => posts.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, n);
    const t = galleryOf([p('old', 99, 900), p('new', 1, 100)], NOW, newest);
    expect(galleryOf([p('old', 99, 900), p('new', 1, 100)], NOW)[0].posts.map((x) => x.id)).toEqual(['old', 'new']);
    expect(t[0].posts.map((x) => x.id)).toEqual(['new', 'old']);
  });
});

describe('the 88 = 44 best + 44 rotating', () => {
  it('only posts past 88 h; 44 by keeps on top, then the 44 latest to age in', () => {
    // 100 aged posts: keeps fall with the index, age grows with the index (p0 newest, most kept)
    const list = Array.from({ length: 100 }, (_, i) => p(`a${i}`, 1000 - i * (i < 50 ? 1 : 0) - (i >= 50 ? 900 : 0), 89 + i * 3));
    list.push(p('fresh', 99999, 10));
    const sel = bestAndRotating(list, 88, NOW);
    expect(sel).toHaveLength(88);
    expect(sel.some((x) => x.id === 'fresh')).toBe(false);
    expect(sel.slice(0, 44).map((x) => x.id)).toEqual(Array.from({ length: 44 }, (_, i) => `a${i}`));
    // rotating: the latest to pass 88 h among the rest, newest first
    expect(sel.slice(44, 47).map((x) => x.id)).toEqual(['a44', 'a45', 'a46']);
    // a newcomer pushes the oldest rotating one out (FIFO)
    const next = bestAndRotating([...list, p('new', 0, 88.5)], 88, NOW);
    expect(next[44].id).toBe('new');
    expect(next.map((x) => x.id)).not.toContain(sel[87].id);
  });
  it('a short half lets the other fill the room', () => {
    const few = Array.from({ length: 50 }, (_, i) => p(`b${i}`, 50 - i, 100 + i));
    expect(bestAndRotating(few, 88, NOW)).toHaveLength(50);
    expect(new Set(bestAndRotating(few, 88, NOW).map((x) => x.id)).size).toBe(50);
  });
});

describe('floors', () => {
  it('ranks 1-11 on the top floor; the entrance floor holds the lowest ranks', () => {
    const best = Array.from({ length: 88 }, (_, i) => p(`r${i + 1}`, 1000 - i));
    const t = tiersOf(best);
    expect(t).toHaveLength(8);
    expect(t[7]).toMatchObject({ floor: 7, from: 1, to: 11, name: '1〜11位' });
    expect(t[7].posts[0].id).toBe('r1');
    expect(t[0]).toMatchObject({ floor: 0, from: 78, to: 88 });
    expect(startFloor(t)).toBe(7);
  });
  it('a small tree: fewer floors, a short top floor is never empty', () => {
    const t = tiersOf([p('a', 3), p('b', 2), p('c', 1)]);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ floor: 0, from: 1, to: 3, name: '1〜3位' });
    expect(tiersOf([p('a', 1)])[0].name).toBe('1位');
    expect(tiersOf([])).toEqual([]);
    expect(startFloor([])).toBe(0);
    const t2 = tiersOf(Array.from({ length: 15 }, (_, i) => p(`r${i}`, 99 - i)));
    expect(t2.map((x) => x.posts.length)).toEqual([4, 11]);
  });
});

describe('leaving', () => {
  it('a long upward pull (half the screen) leaves from any floor', () => {
    expect(isLongExit(-430, 844)).toBe(true);
    expect(isLongExit(-300, 844)).toBe(false);
    expect(isLongExit(500, 844)).toBe(false);
  });
});

describe('butterflies and the mock', () => {
  it('fresh = younger than 88 h, newest first, a few', () => {
    const list = [p('a', 0, 87), p('b', 0, 1), p('c', 0, 88), p('d', 0, 30)];
    expect(freshOf(list, NOW).map((x) => x.id)).toEqual(['b', 'd', 'a']);
    expect(freshOf(mockTreePosts('kpop', NOW), NOW).length).toBeGreaterThan(3);
  });
  it('the mock is deterministic per tree and the tree info falls back', () => {
    expect(mockTreePosts('ramen', NOW)[5]).toEqual(mockTreePosts('ramen', NOW)[5]);
    expect(mockTreePosts('ramen', NOW)[5].image).not.toBe(mockTreePosts('kpop', NOW)[5].image);
    expect(treeInfo('ramen').word).toBe('ラーメン');
    expect(treeInfo('zz')).toEqual({ word: 'zz', crown: '#8fbf6a' });
  });
});

import { approachPath, easeInOut } from './approach';
describe('the dash to the tree', () => {
  it('stops in front of the trunk on the player side, 0.5-0.8 s, facing the tree', () => {
    const p = approachPath({ x: 0, z: 30 }, { x: 0, z: 10 });
    expect(p.to.x).toBeCloseTo(0, 5);
    expect(p.to.z).toBeCloseTo(13.6, 5);
    expect(p.ms).toBeGreaterThanOrEqual(500);
    expect(p.ms).toBeLessThanOrEqual(800);
    expect(p.face).toBeCloseTo(0, 5);
    expect(approachPath({ x: 0, z: 10.5 }, { x: 0, z: 10 }).ms).toBe(500);
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
  });
});

import { DOOR_FRONT, dashPoint } from './approach';
describe('the dash to the door', () => {
  it('always ends in front of the door (south), curving round the tree when coming from behind', () => {
    const behind = approachPath({ x: 2, z: -12 }, { x: 0, z: 0 }, 3.6, DOOR_FRONT);
    expect(behind.to.x).toBeCloseTo(0, 5);
    expect(behind.to.z).toBeCloseTo(3.6, 5);
    expect(behind.via).not.toBeNull();
    // never through the trunk: every point of the curve stays > 1.5 from the tree's axis
    for (let e = 0; e <= 1; e += 0.05) { const q = dashPoint({ x: 2, z: -12 }, behind, e); expect(Math.hypot(q.x, q.z)).toBeGreaterThan(1.5); }
    const infront = approachPath({ x: 1, z: 20 }, { x: 0, z: 0 }, 3.6, DOOR_FRONT);
    expect(infront.via).toBeNull();
    expect(infront.to.z).toBeCloseTo(3.6, 5);
  });
});
