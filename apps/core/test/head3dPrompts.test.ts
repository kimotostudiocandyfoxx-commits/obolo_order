import { describe, expect, it } from 'vitest';
import { ORTHO, frontPrompt, sidePrompt } from '../src/head3d/prompt.js';
import { directPrompt } from '../src/figure/prompt.js';
import { FIT_S_MAX } from '../src/head3d/fit.js';

describe('stage 3B round 3 prompts', () => {
  it('head views keep the full length of long hair and never end at the neck', () => {
    for (const p of [ORTHO, frontPrompt('sheep'), sidePrompt('sheep', 'left'), sidePrompt('fox', 'back')]) {
      expect(p).toContain('FULL length');
      expect(p).not.toMatch(/ends at the bottom of the short neck/);
      expect(p).not.toMatch(/hang down below the chin/);
    }
  });
  it('the figure is drawn strictly frontal (no three-quarter turn)', () => {
    const p = directPrompt('fox');
    expect(p).toContain('STRICTLY FRONTAL');
    expect(p).not.toContain('slight three-quarter turn');
  });
  it('the fit scale has room for long-hair heads', () => {
    expect(FIT_S_MAX).toBeGreaterThanOrEqual(2);
  });
});
