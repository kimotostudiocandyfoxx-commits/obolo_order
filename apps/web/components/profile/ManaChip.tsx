'use client';

import { useEffect, useState } from 'react';
import { coreActive } from '@/lib/core/flag';
import { getMana, manaText } from '@/lib/core/mana';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { FONT, type Tokens } from './theme';

/** The balance chip (stage 6A): a small brush plate with the spendable mana. Renders nothing unless the core is on. Mount it anywhere with the screen's tokens. */
export function ManaChip({ t }: { t: Tokens }) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    if (!coreActive()) return;
    let live = true;
    void getMana().then((r) => { if (live && r.ok) setN(r.value.totalTenths); });
    return () => { live = false; };
  }, []);
  if (n === null) return null;
  return (
    <BrushPlate seed={64} fill={t.plate} line={t.plateLine} r={16} data-mana-chip style={{ display: 'inline-block', padding: '4px 12px' }}>
      <span style={{ fontFamily: FONT, fontWeight: 900, fontSize: 14, color: t.plateInk }}>マナ {manaText(n)}</span>
    </BrushPlate>
  );
}
