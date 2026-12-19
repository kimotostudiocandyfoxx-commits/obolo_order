import { describe, expect, it } from 'vitest';
import { ISLANDS } from '@/lib/sky/islands';
import { mockIslandPosts } from '@/lib/sky/posts';
import { mockTreePosts } from '@/lib/oshi/mock';
import { planetFeeds, toOshiPost, toSkyPost } from './feeds';
import { setCurrentPlanet } from './current';

describe('PlanetKit feeds (P1): the scenes read WorkRef feeds, Jupiter unchanged', () => {
  const now = 1e12;
  it('round-trips the sky island and oshi tree mocks exactly (Jupiter looks the same)', () => {
    setCurrentPlanet('jupiter');
    for (const i of ISLANDS) expect(planetFeeds().islandPosts(i, now).map(toSkyPost)).toEqual(mockIslandPosts(i, now));
    expect(planetFeeds().treePosts('ramen', now).map(toOshiPost)).toEqual(mockTreePosts('ramen', now));
  });
  it('another planet borrows the mocks under its own id', () => {
    setCurrentPlanet('mercury');
    const w = planetFeeds().treePosts('ramen', now)[0];
    expect(w.planet).toBe('mercury');
    setCurrentPlanet('jupiter');
  });
});
