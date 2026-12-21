import { describe, expect, it } from 'vitest';
import { DOME_THEMES } from './domeThemes';

describe('dome theme', () => {
  it('the adopted theme has every token', () => {
    const t = DOME_THEMES[1]; expect(t.id).toBe(1); expect(t.label.ink).toMatch(/^#/); expect(t.label.paper).toMatch(/^#/); expect(t.ring.gold).not.toBeNull();
  });
});
