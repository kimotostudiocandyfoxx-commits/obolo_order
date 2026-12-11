import { describe, expect, it } from 'vitest';
import { readHalfMade } from './half-made';

describe('half once-keys', () => {
  it('reads the kept list, dropping anything that is not a trial', () => {
    expect(readHalfMade(JSON.stringify(['art', 'movie', 'nope', 3]))).toEqual(['art', 'movie']);
    expect(readHalfMade(undefined)).toEqual([]);
    expect(readHalfMade('not json')).toEqual([]);
  });
});
