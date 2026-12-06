'use client';

import type { GoodsShowItem } from '@/lib/planetTemplate/goodsShow';
import { PlayShow } from './PlayShow';

/**
 * Client 2026-12-04 (M-R412): Uranus's ▶ — a goods show. client 2026-12-06 (step 3): it is now the shared ▶ show over
 * the whole screen (PlayShow: bigger goods, only softly blurred behind, thin controls on a tap, the end card); a tap on
 * 〔くわしく見る〕 opens the item, the maker's name their profile.
 */
export function GoodsShow({ items, onPick, onEnd, onProfile }: { items: GoodsShowItem[]; onPick: (it: GoodsShowItem) => void; onEnd: (finished: boolean) => void; onProfile?: (it: GoodsShowItem) => void }) {
  return <PlayShow planet="uranus" items={items} onPick={onPick} onEnd={onEnd} onProfile={onProfile} />;
}
