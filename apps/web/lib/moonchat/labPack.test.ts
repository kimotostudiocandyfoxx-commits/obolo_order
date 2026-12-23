import { describe, expect, it } from 'vitest';

import { lookPack } from './labPack';
describe('lookPack: only stickers the member colour can paint', () => {
  it('e01 keeps its three masked defaults, e03 / e07 / the rest fall back to the (recolourable) flat chibi', () => {
    expect(lookPack('e01')?.slots.map((x) => x.id)).toEqual(['talk', 'happy-talk', 'surprised-talk']);
    for (const id of ['e03', 'e07', 'e05', 'd03']) expect(lookPack(id), id).toBeNull();
  });
});
