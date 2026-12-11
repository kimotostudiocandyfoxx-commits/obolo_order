'use client';

import { useEffect, useState } from 'react';
import { formatMana, type ManaPrices } from '@obolo/shared';
import { loadManaPrices, manaPricesNow } from '@/lib/manaPrices';

/**
 * Story plan WP1 (M-R455・M-R469(4), the Earth temple D08-S002): the first time mana is shown as numbers — a table of the
 * magics that use mana and how much each takes. Only magics that cost mana are listed (radio / craft / voice do not).
 * Values come from the live price list (GET /mana/prices via lib/manaPrices), the rule's fallback until it arrives.
 * WP5 places it in day 11: `<ManaTable />` (a card over the scene; `onClose` adds a small とじる; `rows` to override).
 */
export type ManaRow = { magic: string; what: string; key: keyof ManaPrices };
export const MANA_TABLE_ROWS: ManaRow[] = [
  { magic: 'アート魔法', what: '絵を1枚', key: 'jacketArt' },
  { magic: 'ソング魔法', what: '曲を1曲', key: 'song' },
  // M-D001: an MV is two steps — its cuts are アート魔法, the movement is the ムービー魔法 (almost no mana)
  { magic: 'アート魔法', what: 'MVのカットをぜんぶ', key: 'mvCuts' },
  { magic: 'ムービー魔法', what: 'カットを動かして1本に', key: 'mvPictures' },
  { magic: 'ブック魔法', what: 'お話を1章', key: 'story' },
  { magic: 'ゲーム魔法', what: 'ゲームを1本', key: 'game' },
  { magic: 'ルック魔法', what: '見た目を1つ', key: 'look' },
];

/** the rows with their mana now (tested) */
export function manaTableOf(prices: ManaPrices, rows: ManaRow[] = MANA_TABLE_ROWS): { magic: string; what: string; mana: string }[] {
  return rows.filter((r) => (prices[r.key] ?? 0) > 0).map((r) => ({ magic: r.magic, what: r.what, mana: formatMana(prices[r.key] ?? 0) }));
}

export function ManaTable({ onClose, rows, className = '' }: { onClose?: () => void; rows?: ManaRow[]; className?: string }) {
  const [prices, setPrices] = useState<ManaPrices>(() => manaPricesNow());
  useEffect(() => {
    let live = true;
    void loadManaPrices()
      .then((p) => live && setPrices(p))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const list = manaTableOf(prices, rows);
  return (
    <div
      className={`relative mx-auto w-[min(88vw,360px)] overflow-hidden rounded-[18px] border px-4 pb-4 pt-3 text-[#f3e2b0] shadow-[0_10px_40px_rgba(0,0,0,.55)] ${className}`}
      style={{ borderColor: 'rgba(240,215,150,.55)', background: 'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(80,100,200,.28), transparent 70%), linear-gradient(180deg, rgba(20,26,78,.92), rgba(8,10,36,.95))' }}
      role="table"
      aria-label="マナの表"
      data-testid="mana-table"
    >
      <span aria-hidden className="pointer-events-none absolute inset-x-6 top-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,226,150,.9), transparent)' }} />
      <b className="block text-center font-serif text-[16px] tracking-[0.3em] text-[#ffe9b0] [text-shadow:0_0_10px_rgba(255,200,110,.55)]">マナの表</b>
      <div className="mt-2.5" role="rowgroup">
        {list.map((r) => (
          <div key={r.magic} role="row" className="flex items-baseline gap-2 border-b border-dashed border-[rgba(240,215,150,.2)] py-2 last:border-b-0">
            <span role="cell" className="font-serif text-[15px] tracking-[.08em] text-[#fff3d0]">
              {r.magic}
            </span>
            <span role="cell" className="min-w-0 flex-1 truncate text-[12px] text-[#f3e2b0]/60">
              {r.what}
            </span>
            <span role="cell" className="font-serif text-[15px] tabular-nums text-[#ffd77a] [text-shadow:0_0_8px_rgba(255,190,80,.5)]">
              {r.mana}
              <small className="ml-0.5 text-[11px] text-[#f3e2b0]/70">マナ</small>
            </span>
          </div>
        ))}
      </div>
      {onClose && (
        <div className="mt-3 flex justify-center">
          <button type="button" onClick={onClose} className="rounded-full border border-[rgba(240,215,150,.4)] px-4 py-1 text-[12px] tracking-[.1em] text-[#f3e2b0]/85">
            とじる
          </button>
        </div>
      )}
    </div>
  );
}
