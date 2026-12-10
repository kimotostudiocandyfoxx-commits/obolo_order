'use client';

import { useEffect, useState } from 'react';
import type { ManaPrices } from '@obolo/shared';
import { MANA_TABLE_ROWS, ManaTable } from '@/components/spell/ManaTable';
import { loadManaPrices, manaPricesNow } from '@/lib/manaPrices';

/**
 * D08-S002 (M-R455・M-R462・M-R469(4)): the mana table KIMORIN reads at the Earth temple, over the talk — WP1's ManaTable
 * with the script's five magics (art / song / movie / book / game: the ones that use mana), and under it the script's
 * second row, about how many of each 88 mana makes. High on the screen so the lines stay readable under it.
 */
const FIVE = MANA_TABLE_ROWS.filter((r) => ['jacketArt', 'song', 'mv', 'story', 'game'].includes(r.key));
const UNIT: Record<string, string> = { jacketArt: 'アート約{n}枚', song: '歌約{n}曲', mv: 'MV約{n}本', story: 'お話約{n}章', game: 'ゲーム約{n}本' };

/** 「88マナで、だいたいこのくらい」 (tested through the day's checks) */
export function eightyEightOf(prices: ManaPrices): string[] {
  return FIVE.flatMap((r) => {
    const m = prices[r.key] ?? 0;
    return m > 0 ? [UNIT[r.key].replace('{n}', String(Math.floor(88 / m)))] : [];
  });
}

export function StoryManaTable() {
  const [prices, setPrices] = useState<ManaPrices>(() => manaPricesNow());
  useEffect(() => {
    let on = true;
    void loadManaPrices().then((p) => on && setPrices(p));
    return () => {
      on = false;
    };
  }, []);
  const eighty = eightyEightOf(prices);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[9%] z-[12] flex flex-col items-center gap-2 px-5 animate-[fadeUp_0.5s_ease-out]" data-testid="story-mana-table">
      <ManaTable rows={FIVE} className="w-full max-w-[360px]" />
      {eighty.length > 0 && (
        <p className="w-full max-w-[360px] rounded-xl bg-[rgba(10,14,44,.78)] px-3 py-2 text-center text-[12px] leading-relaxed text-[#f3ead2] backdrop-blur" style={{ fontFamily: '"Shippori Mincho", serif' }}>
          88マナで、だいたい：{eighty.join('・')}
        </p>
      )}
    </div>
  );
}
