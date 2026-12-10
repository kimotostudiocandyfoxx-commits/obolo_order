import type { HomeWork } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { goodsPriceText, goodsShowItems } from '../planetTemplate/goodsShow';
import type { HomePerson } from '../planetTemplate/people';
import { hasPlayShow, PLAY_SHOW_PLANETS } from '../planetTemplate/playShow';
import { HIPOKIN_STORY_WORK_ID, storyHome } from '../planetTemplate/storyCast';
import { MISAKO_WORK_ID, theaterList, theaterOf } from './theater';

const w = (id: string, o: Partial<HomeWork> = {}): HomeWork => ({ id, kind: 'planet_post', author: { id: 'a', name: 'A', pic: null }, rel: 'dachi', text: '', title: id, url: null, flownAt: new Date(0).toISOString(), ...o });
const person = (id: string, rel: HomePerson['rel'], works: HomeWork[]): HomePerson => ({ id, name: id, rel, figure: null, sprite: '', face: null, works });

describe('M-R412 (client 2026-12-04)', () => {
  it('▶ only on Saturn, Jupiter and Uranus', () => {
    expect([...PLAY_SHOW_PLANETS].sort()).toEqual(['jupiter', 'saturn', 'uranus']);
    for (const p of ['mercury', 'mars', 'venus', 'pluto', 'neptune'] as const) expect(hasPlayShow(p), p).toBe(false);
  });

  it("a person's theater plays the tapped work first, then their other films, each once", () => {
    const a = w('a');
    const b = w('b');
    const c = w('c');
    expect(theaterList(b, [a, b, c]).map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect(theaterList(null, [a, c]).map((x) => x.id)).toEqual(['a', 'c']);
  });

  it("the goods show brings each visitor's goods once, never one's own; a price only when the item has one", () => {
    const items = goodsShowItems([person('me', 'own', [w('m')]), person('x', 'oshi', [w('g1'), w('g2')]), person('y', 'dachi', [w('g2'), w('g3')])]);
    expect(items.map((i) => i.work.id)).toEqual(['g1', 'g2', 'g3']);
    expect(goodsPriceText(w('g'))).toBeNull();
    expect(goodsPriceText({ ...w('g'), priceJpy: 2800 } as HomeWork)).toBe('¥2,800');
  });

  it("M-R435 (was MISAKO⭐︎'s, M-R411): ヒポキン's ムーフォー comes first on the story's Mars home, and his theater plays his song over his art", () => {
    const view = storyHome('mars', 'host', { neo: 'ネオ', firstHome: 'oshi' });
    expect(view.around[0]?.id).toBe(HIPOKIN_STORY_WORK_ID);
    expect(view.around.some((x) => x.id === MISAKO_WORK_ID)).toBe(false);
    const src = theaterOf(view.around[0], 'ヒポキン');
    expect(src.audio).toBe('/planets/cast/hipokin/song.mp3');
    expect(src.pic).toBe('/planets/cast/hipokin/art.webp');
  });
});
