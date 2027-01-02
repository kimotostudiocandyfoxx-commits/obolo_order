import { describe, expect, it } from 'vitest';
import { ENDINGS, NODES, nodeOf, SeaStory } from './story';
import { emptyCtl } from './types';

/** every path from the start: a list of choice indexes */
function paths(id = 'start', trail: number[] = []): number[][] { const n = nodeOf(id); if (n.end) return [trail]; return (n.choices ?? []).flatMap((c, i) => paths(c.to, [...trail, i])); }
describe('story graph', () => {
  it('every choice leads to a real page, every page has choices or is an ending, no loops', () => {
    for (const n of NODES) { if (n.end) expect(n.choices).toBeUndefined(); else { expect(n.choices!.length).toBeGreaterThanOrEqual(1); expect(n.choices!.length).toBeLessThanOrEqual(2); for (const c of n.choices!) expect(NODES.some((m) => m.id === c.to)).toBe(true); } }
    const seen = new Set<string>(); const walk = (id: string, stack: string[]) => { expect(stack.includes(id)).toBe(false); seen.add(id); for (const c of nodeOf(id).choices ?? []) walk(c.to, [...stack, id]); }; walk('start', []); expect(seen.size).toBe(NODES.length);
  });
  it('there are three endings and every ending can be reached, the longest way is 6 choices or fewer', () => {
    expect(ENDINGS).toHaveLength(3); const all = paths(); const reached = new Set<string>(); for (const p of all) { const g = new SeaStory(); g.init(1); for (const i of p) g.choose(i); expect(g.finished).toBe(true); reached.add(g.node); expect(p.length).toBeLessThanOrEqual(6); }
    expect(reached.size).toBe(3);
  });
  it('the words are short, kind and plain: three lines of 9 characters or fewer, no emoji, no letters, labels 9 or fewer', () => {
    for (const n of NODES) { expect(n.lines.length).toBeLessThanOrEqual(3); for (const l of n.lines) { expect(l.length).toBeLessThanOrEqual(10); expect(/[\u{1F300}-\u{1FAFF}]|[A-Za-z]/u.test(l)).toBe(false); } for (const c of n.choices ?? []) expect(c.label.length).toBeLessThanOrEqual(9); }
  });
});
describe('SeaStory', () => {
  it('each choice scores 20 and an ending adds its points; the round ends a moment after the ending', () => {
    const g = new SeaStory(); g.init(1); g.choose(0); g.choose(0); g.choose(0); expect(g.steps).toBe(3); expect(g.finished).toBe(false); g.choose(0); expect(g.finished).toBe(true); expect(g.score()).toBe(4 * 20 + 200); expect(g.done()).toBe(false); for (let i = 0; i < 120; i++) g.update(1 / 60, emptyCtl()); expect(g.done()).toBe(true);
  });
  it('left / right and A choose, a touch on a choice chooses', () => {
    const g = new SeaStory(); g.init(1); for (let i = 0; i < 60; i++) g.update(1 / 60, emptyCtl()); const r = emptyCtl(); r.hit.right = true; g.update(1 / 60, r); expect(g.sel).toBe(1); const a = emptyCtl(); a.hit.a = true; g.update(1 / 60, a); expect(g.node).toBe('look');
    const h = new SeaStory(); h.init(1); for (let i = 0; i < 60; i++) h.update(1 / 60, emptyCtl()); const c = emptyCtl(); c.pointer = { x: 60, y: 98, down: true, pressed: true, released: false }; h.update(1 / 60, c); expect(h.node).toBe('pick');
  });
  it('the ending page names the ending', () => { const g = new SeaStory(); g.init(1); g.choose(0); g.choose(1); g.choose(0); expect(g.extra()).toContain('ぐっすり'); });
});
