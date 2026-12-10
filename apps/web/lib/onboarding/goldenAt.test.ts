import { describe, expect, it } from 'vitest';
import { STORIES_NEW_HOMES } from './stories';
import { goldenAt } from './storyLayers';

/** review pass 1 (M-R478): a day resumed inside the golden page's stretch opens it again */
describe('goldenAt', () => {
  const steps = STORIES_NEW_HOMES[6].steps;
  const open = steps.findIndex((s) => s.t === 'golden' && s.open);
  const close = steps.findIndex((s) => s.t === 'golden' && !s.open);
  it('open between its open and close steps only', () => {
    expect(open).toBeGreaterThan(0);
    expect(close).toBeGreaterThan(open);
    expect(goldenAt(steps, open - 1)).toBe(false);
    expect(goldenAt(steps, open + 2)).toBe(true);
    expect(goldenAt(steps, close + 1)).toBe(false);
  });
});
