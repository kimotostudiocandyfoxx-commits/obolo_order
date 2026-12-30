import { describe, expect, it } from 'vitest';
import { saturnExploreOn } from './exploreFlag';
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
describe('saturnExploreOn', () => {
  it('is off by default (the area is off), on with the area, ?explore=1 turns it on and is remembered, ?explore=0 turns it off', () => {
    expect(saturnExploreOn({ search: '', area: false, store: mem() })).toBe(false); expect(saturnExploreOn({ search: '', area: true, store: mem() })).toBe(true);
    const s = mem(); expect(saturnExploreOn({ search: '?explore=1', area: false, store: s })).toBe(true); expect(saturnExploreOn({ search: '', area: false, store: s })).toBe(true); expect(saturnExploreOn({ search: '?explore=0', area: true, store: s })).toBe(false); expect(saturnExploreOn({ search: '', area: true, store: s })).toBe(false);
  });
});
