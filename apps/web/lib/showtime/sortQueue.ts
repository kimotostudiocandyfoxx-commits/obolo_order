import type { QueueEntry, ShowQueue } from './queue';
import type { ShowItem } from './types';

/**
 * The SORTING queue (激推しモード, design/spec/gekioshi.md): exactly these items, in this order, once each. No shuffle, no freshness / seen filter, no
 * bumpers, no wrap-around: `next()` past the last item stays on it (the caller reads `left()` and leaves when it is 0). Pure; sortQueue.test.ts.
 */
export type SortQueue = ShowQueue & { /** items after the current one */ left(): number; /** the last item is the current one */ atEnd(): boolean };
export function createSortQueue(items: readonly ShowItem[]): SortQueue {
  const list: QueueEntry[] = items.map((item) => ({ kind: 'item', item, round: 0, lead: item.source }));
  let i = 0;
  return {
    current: () => list[i] ?? null,
    next() {
      i = Math.min(Math.max(0, list.length - 1), i + 1);
      return list[i] ?? null;
    },
    prev() {
      i = Math.max(0, i - 1);
      return list[i] ?? null;
    },
    size: () => list.length,
    index: () => i,
    entries: () => list,
    left: () => Math.max(0, list.length - 1 - i),
    atEnd: () => list.length === 0 || i >= list.length - 1,
  };
}
