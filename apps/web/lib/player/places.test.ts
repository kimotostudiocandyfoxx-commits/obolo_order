import type { HomeWork } from '@obolo/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bookOf, bookPages, forgetTrips, isPlacePlanet, markTripSeen, placeLabel, placeList, placeName, PLACES, radioOf, tripMs, TRIP_MS } from './places';

const w = (id: string, o: Partial<HomeWork> = {}) => ({ id, title: `t${id}`, text: null, url: null, thumbUrl: null, ...o }) as unknown as HomeWork;

describe('the places of Venus, Neptune and Pluto (client 2026-12-04)', () => {
  beforeEach(() => {
    forgetTrips();
    const store = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } });
  });
  it('only the three planets have one; each its own name, button and own label', () => {
    expect(['venus', 'neptune', 'pluto', 'jupiter', 'uranus'].every(isPlacePlanet)).toBe(true);
    expect(['mars', 'mercury', 'saturn'].some(isPlacePlanet)).toBe(false);
    expect(placeName('ガリみ♡', 'venus')).toBe('ガリみ♡のラジオ局');
    expect(placeName('ガリみ♡', 'neptune')).toBe('ガリみ♡のゲームセンター');
    expect(placeName('ガリみ♡', 'pluto')).toBe('ガリみ♡の図書館');
    expect(placeLabel('pluto', 'ガリみ♡', true)).toBe('マイ図書館');
    expect(placeLabel('venus', 'ガリみ♡', false)).toBe('ガリみ♡のラジオ局');
    expect(PLACES.venus.go).toBe('ラジオ局へ行く');
  });
  it('the music: silent under a show and a game, only lowered in the library', () => {
    expect(PLACES.venus.music).toBe(0);
    expect(PLACES.neptune.music).toBe(0);
    expect(PLACES.pluto.music).toBeGreaterThan(0);
    expect(PLACES.pluto.music).toBeLessThan(1);
  });
  it('the work tapped first, then the maker’s others, each once', () => {
    expect(placeList(w('b'), [w('a'), w('b'), w('c')]).map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect(placeList(null, [w('a'), w('c')]).map((x) => x.id)).toEqual(['a', 'c']);
  });
  it('the trip is long the first time on a planet, short after', () => {
    expect(tripMs('venus')).toBe(TRIP_MS.first);
    markTripSeen('venus');
    expect(tripMs('venus')).toBe(TRIP_MS.again);
    expect(tripMs('pluto')).toBe(TRIP_MS.first);
  });
  it('a member’s book in pages (lines kept whole, a long line cut after 。), the picture on the first page', () => {
    expect(bookPages('あ\nい\nう', 140)).toEqual(['あ\nい\nう']);
    const long = 'ねこがいた。'.repeat(40);
    const pages = bookPages(long, 140);
    expect(pages.every((p) => p.length <= 140)).toBe(true);
    expect(pages.join('')).toBe(long);
    expect(pages[0].endsWith('。')).toBe(true);
    const b = bookOf(w('x', { title: 'ほし', text: 'はじまり\nおわり', thumbUrl: '/c.webp' }));
    expect(b).toEqual({ title: 'ほし', pages: [{ pic: '/c.webp', text: 'はじまり\nおわり', voice: null }] });
    expect(bookOf(w('y', { text: '' })).pages).toHaveLength(1);
  });
  it('a radio show: its own sound file, else none', () => {
    expect(radioOf(w('r', { url: 'https://m/x.mp3', thumbUrl: '/p.webp' }))).toEqual({ audio: 'https://m/x.mp3', pic: '/p.webp', title: 'tr' });
    expect(radioOf(w('r', { url: 'https://m/x.mp4' })).audio).toBeNull();
  });
});
