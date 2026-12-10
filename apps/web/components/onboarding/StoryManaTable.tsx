'use client';

import type { MakeKind } from '@obolo/shared';
import { useEffect, useState } from 'react';
import { loadManaPrices, manaPricesNow } from '@/lib/manaPrices';

/**
 * D08-S002 (M-R455・M-R462・M-R469(4)): the mana table KIMORIN reads at the Earth temple — the first numbers of the trip.
 * One card: the magics that use mana with their mana now (the server's price rule, GET /mana/prices; the rule's fallback
 * until it comes), and below, about how many of each 88 mana makes. The magics that use no mana (radio, craft, voice)
 * are not on it. Drawn over the talk, high on the screen so the lines stay readable under it.
 */
const ROWS: { label: string; kind: MakeKind; unit: string }[] = [
  { label: 'アート', kind: 'jacketArt', unit: '枚' },
  { label: 'ソング', kind: 'song', unit: '曲' },
  { label: 'ムービー', kind: 'mv', unit: '本' },
  { label: 'ブック', kind: 'story', unit: '冊' },
  { label: 'ゲーム', kind: 'game', unit: '本' },
];

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function StoryManaTable() {
  const [prices, setPrices] = useState(manaPricesNow);
  useEffect(() => {
    let on = true;
    void loadManaPrices().then((p) => on && setPrices(p));
    return () => {
      on = false;
    };
  }, []);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[9%] z-[12] flex justify-center px-5" data-testid="story-mana-table">
      <div className="w-full max-w-[360px] animate-[fadeUp_0.5s_ease-out] rounded-2xl border border-[rgba(240,210,140,.45)] bg-[rgba(10,14,44,.82)] px-4 py-3 text-[#f3ead2] shadow-[0_10px_40px_rgba(0,0,0,.55)] backdrop-blur-md" style={{ fontFamily: '"Shippori Mincho", serif' }}>
        <p className="text-center text-[13px] tracking-[0.3em] text-[#e9c46f]">マナの表</p>
        <div className="mt-2 grid grid-cols-[1fr_auto_auto] gap-x-3 gap-y-1 text-[14px]">
          <span className="text-[11px] text-white/50">魔法</span>
          <span className="text-right text-[11px] text-white/50">1回のマナ</span>
          <span className="text-right text-[11px] text-white/50">88マナで</span>
          {ROWS.map((r) => {
            const m = prices[r.kind] ?? 0;
            const many = m > 0 ? Math.floor(88 / m) : 0;
            return (
              <div key={r.kind} className="contents">
                <span>{r.label}</span>
                <span className="text-right tabular-nums">{fmt(m)}</span>
                <span className="text-right tabular-nums text-[#f6dc93]">約{many}{r.unit}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
