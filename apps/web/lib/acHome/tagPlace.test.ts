import { describe, expect, it } from 'vitest';
import { placeTags, tagTrouble, type Box, type TagIn } from './tagPlace';

const fig = (x: number, y: number, w = 60, h = 90): Box => ({ l: x - w / 2, r: x + w / 2, t: y - h, b: y });
const tag = (id: string, x: number, feet: number, rank = 0, w = 70): TagIn => ({ id, w, h: 22, fig: fig(x, feet), at: { x, y: feet + 2 }, rank });

describe('placeTags — the home name tags never sit on each other, Bati or off the screen', () => {
  it('a lone tag keeps its usual spot', () => {
    const [p] = placeTags([tag('a', 200, 500)], [], 393, 852);
    expect(p.spot).toBe('usual');
  });

  it('two figures side by side: the tags part (no overlap)', () => {
    const out = placeTags([tag('a', 180, 500, 2), tag('b', 210, 500, 1)], [], 393, 852);
    expect(tagTrouble(out, [], 393, 852)).toEqual({ tags: 0, nogo: 0, off: 0 });
    expect(out[0].spot).toBe('usual'); // the nearer one keeps its spot
  });

  it('a dense crowd (Saturn kororins): every tag readable', () => {
    const tags: TagIn[] = [];
    for (let i = 0; i < 12; i++) tags.push(tag(`k${i}`, 40 + (i % 6) * 60, 420 + Math.floor(i / 6) * 110, 12 - i, 64));
    const out = placeTags(tags, [], 393, 852);
    expect(tagTrouble(out, [], 393, 852).tags).toBe(0);
  });

  it("never under Bati's corner, never past the screen's edge", () => {
    const bati: Box = { l: 393 - 12 - 126 - 8, t: 852 - 14 - 84 - 8, r: 393, b: 852 };
    const out = placeTags([tag('a', 330, 830, 1), tag('b', 8, 600, 0)], [bati], 393, 852);
    expect(tagTrouble(out, [bati], 393, 852)).toEqual({ tags: 0, nogo: 0, off: 0 });
  });

  it('stable: a spot is kept unless another clearly wins (no hopping)', () => {
    const tags = [tag('a', 180, 500, 2), tag('b', 215, 500, 1)];
    const first = placeTags(tags, [], 393, 852);
    const prev = Object.fromEntries(first.map((p) => [p.id, p.spot]));
    // a small drift of the figures keeps the same choice
    const moved = [tag('a', 182, 501, 2), tag('b', 213, 499, 1)];
    const again = placeTags(moved, [], 393, 852, prev);
    expect(again.map((p) => p.spot)).toEqual(first.map((p) => p.spot));
  });
});
