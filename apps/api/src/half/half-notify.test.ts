import { describe, expect, it } from 'vitest';
import { halfReadyPush } from './half-notify.service';

describe('HALF-CLOCK: the notice when the next magic opens', () => {
  it("is {bati2}'s line in its egg's tone", () => {
    expect(halfReadyPush('winter').body).toBe('……次の魔法、覚えられるよ。');
    expect(halfReadyPush('summer').body).toBe('次の魔法、覚えられるよ！');
    expect(halfReadyPush(null)).toMatchObject({ body: '次の魔法、覚えられるよ。', url: '/', tag: 'half-ready' });
  });
});
