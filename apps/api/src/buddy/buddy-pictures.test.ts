import { describe, expect, it } from 'vitest';
import { drawAbility } from './buddy.service';

describe('client 2026-11-30: may {bati} draw for this message', () => {
  it('only when the member asks to see a picture, while the day’s pictures last', () => {
    expect(drawAbility(true, {}, 'パンダの写真見せて')).toEqual({ draw: true });
    expect(drawAbility(true, {}, 'パンダってどんな見た目？')).toEqual({ draw: true });
    expect(drawAbility(false, {}, 'パンダの写真見せて')).toEqual({ draw: false, drawOff: 'today' });
  });

  it('a question about facts: no picture, and the prompt does not offer one', () => {
    expect(drawAbility(true, {}, 'パンダってどんな動物？')).toEqual({ draw: false, drawOff: 'unasked' });
    expect(drawAbility(true, {}, 'ブラックホールの正体って、なに？')).toEqual({ draw: false, drawOff: 'unasked' });
  });

  it('day 2’s first talk (pictures: false): never, even when asked', () => {
    expect(drawAbility(true, { pictures: false }, 'パンダの絵を見せて')).toEqual({ draw: false, drawOff: 'talk' });
    expect(drawAbility(false, { pictures: false }, 'パンダの絵を見せて')).toEqual({ draw: false, drawOff: 'talk' });
  });
});
