import { describe, expect, it } from 'vitest';
import { BakeQueue } from './thumbQueue';

describe('BakeQueue', () => {
  it('runs one job at a time, in order, and shares a job for the same key', async () => {
    const q = new BakeQueue<number>(async () => {}); const order: string[] = []; let n = 0;
    const job = (id: string) => async () => { order.push('s' + id); await new Promise((r) => setTimeout(r, 5)); order.push('e' + id); return ++n; };
    const [a, b, a2, c] = [q.run('a', job('a')), q.run('b', job('b')), q.run('a', job('a-dup')), q.run('c', job('c'))];
    expect(a2).toBe(a); expect(await Promise.all([a, b, c])).toEqual([1, 2, 3]);
    expect(order).toEqual(['sa', 'ea', 'sb', 'eb', 'sc', 'ec']); expect(q.maxRunning).toBe(1); expect(q.started).toBe(3); expect(q.pending).toBe(0);
  });
  it('a failing job does not block the queue and can be retried', async () => {
    const q = new BakeQueue<string>(async () => {});
    await expect(q.run('x', async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(await q.run('x', async () => 'ok')).toBe('ok'); expect(await q.run('y', async () => 'y')).toBe('y');
  });
});
