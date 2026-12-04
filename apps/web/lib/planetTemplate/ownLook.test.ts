import { describe, expect, it } from 'vitest';
import { dancerOf, lookOfMe } from './people';
import { storyHome } from './storyCast';

// client 2026-12-04: a tester saw demo people in place of their own decided look on days 5–7 (every member's story homes
// drew the prototype's person as them: StorySaturnHome always, StoryNewHome / the bowl whenever a planet figure was not
// painted yet, and the old chibiPic — never made for new members — fell back to the sample chibi)
describe('lookOfMe: a member is only ever drawn from their own look', () => {
  const figs = { saturnChibi: '/f/sat-chibi.webp', saturnBall: '/f/sat-ball.webp', mars: '/f/mars.webp' } as never;

  it('their planet figure first', () => {
    expect(lookOfMe({ planetFigures: figs, lookChibi: '/l/chibi.webp' }, 'mars').figure).toBe('/f/mars.webp');
  });

  it('a planet without its figure yet: their look (chibi, then standing), never a sample person', () => {
    const l = lookOfMe({ planetFigures: figs, lookChibi: '/l/chibi.webp', lookStandee: '/l/stand.webp' }, 'venus');
    expect(l.figure).toBe('/l/chibi.webp');
    expect(l.dance).toBe('/l/chibi.webp');
    expect(lookOfMe({ lookStandee: '/l/stand.webp' }, 'venus').figure).toBe('/l/stand.webp');
  });

  it('nothing of their own yet: nothing is drawn (null), not the prototype picture', () => {
    expect(lookOfMe({}, 'mars')).toEqual({ figure: null, dance: null, chibi: null });
    expect(JSON.stringify(lookOfMe(null, 'jupiter'))).not.toContain('/planets/sample/');
  });

  it('Saturn: the chibi out of the kororin is their Saturn chibi, else their look chibi', () => {
    expect(lookOfMe({ planetFigures: figs }, 'saturn').chibi).toBe('/f/sat-chibi.webp');
    expect(lookOfMe({ lookChibi: '/l/chibi.webp' }, 'saturn').chibi).toBe('/l/chibi.webp');
  });

  it('▶ with no dance and no figure: nobody for a real member (stand-in null); the sample only on the preview', () => {
    expect(dancerOf('dance', { figure: null, dance: null }, null)).toBeNull();
    expect(dancerOf('dance', { figure: null, dance: null }, '/planets/sample/x.webp')).toBe('/planets/sample/x.webp');
  });
});

describe('the story home: {neo}’s own flown work carries their own figure, not the sample person', () => {
  for (const planet of ['jupiter', 'mercury', 'mars', 'venus'] as const) {
    it(planet, () => {
      const v = storyHome(planet, 'neo', { neo: 'ミナト', sent: true, ownFigure: '/f/mine.webp' });
      expect(v.own).toHaveLength(1);
      expect(v.own[0].author.figure).toBe('/f/mine.webp');
      expect(v.own[0].author.pic ?? null).toBeNull();
      const none = storyHome(planet, 'neo', { neo: 'ミナト', sent: true });
      expect(JSON.stringify(none.own[0].author)).not.toContain('/planets/sample/');
    });
  }
  it('Saturn: their ball and their chibi', () => {
    const v = storyHome('saturn', 'neo', { neo: 'ミナト', sent: true, ownFigure: '/f/chibi.webp', ownBall: '/f/ball.webp' });
    expect(v.own[0].author).toMatchObject({ figure: '/f/chibi.webp', ball: '/f/ball.webp' });
  });
});
