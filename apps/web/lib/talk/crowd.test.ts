import { describe, expect, it } from 'vitest';
import { crowdMotionOf } from './crowd';

describe('a group reacts to a big moment', () => {
  it('surprise leans back, a happy slam hops, a slow sad line sways', () => {
    expect(crowdMotionOf({ face: 'surprised' })).toBe('lean');
    expect(crowdMotionOf({ face: 'normal', shape: 'burst' })).toBe('lean');
    expect(crowdMotionOf({ face: 'smile', in: 'slam' })).toBe('hop');
    expect(crowdMotionOf({ face: 'normal', in: 'slam' })).toBe('lean');
    expect(crowdMotionOf({ face: 'smile', in: 'shake' })).toBe('hop');
    expect(crowdMotionOf({ face: 'sad', in: 'slow' })).toBe('sway');
  });
  it('an ordinary sentence moves nobody', () => {
    expect(crowdMotionOf({ face: 'normal' })).toBeNull();
    expect(crowdMotionOf({ face: 'smile' })).toBeNull();
    expect(crowdMotionOf({ face: 'thinking', motion: 'tilt' })).toBeNull();
  });
});
