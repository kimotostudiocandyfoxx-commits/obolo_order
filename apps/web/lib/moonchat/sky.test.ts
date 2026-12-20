import { describe, expect, it } from 'vitest';
import { GRADIENT, SKY_STILL, parseSky, skyBackground } from './sky';

describe('sky', () => {
  it('defaults to the still; only gradient switches it', () => {
    expect(parseSky(null)).toBe('still');
    expect(parseSky('live')).toBe('still');
    expect(parseSky('gradient')).toBe('gradient');
  });
  it('picks the portrait picture on a tall screen and the landscape one on a wide screen', () => {
    expect(skyBackground('still', true)).toContain(SKY_STILL.portrait);
    expect(skyBackground('still', false)).toContain(SKY_STILL.landscape);
    expect(skyBackground('gradient', true)).toBe(GRADIENT);
  });
});
