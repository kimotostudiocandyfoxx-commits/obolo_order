import { describe, expect, it } from 'vitest';
import { dachiLookOr, isFriendStandIn, silhouetteLook, silhouetteSvg } from './silhouette';

describe('a ダチ with no look (client 2026-12-09: never the muscular stand-in)', () => {
  it('the old stand-in counts as no look', () => {
    expect(isFriendStandIn({ of: 'cast-friend', stand: '/talk/friend/stand.webp' })).toBe(true);
    expect(isFriendStandIn({ of: 'x', stand: 'https://cdn/x/talk/friend/stand.webp' })).toBe(true);
    expect(isFriendStandIn({ of: 'me', stand: '/looks/abc.webp' })).toBe(false);
    expect(isFriendStandIn(null)).toBe(false);
  });

  it('falls back to a silhouette in their colour; a real look is kept', () => {
    const own = { of: 'me', stand: '/looks/abc.webp' };
    expect(dachiLookOr(own, 'a', '#9fd0b0')).toBe(own);
    const none = dachiLookOr(null, 'a', '#9fd0b0');
    expect(none.stand?.startsWith('data:image/svg+xml')).toBe(true);
    expect(dachiLookOr({ of: 'cast-friend', stand: '/talk/friend/stand.webp' }, 'a', '#9fd0b0').stand).toBe(none.stand);
  });

  it('the silhouette is on the talk cast canvas and tinted by the colour', () => {
    const svg = silhouetteSvg('#ff0000');
    expect(svg).toContain('viewBox="0 0 440 900"');
    expect(svg).not.toBe(silhouetteSvg('#0000ff'));
    expect(silhouetteLook('z', 'bad').stand).toContain('data:image/svg+xml');
  });
});
