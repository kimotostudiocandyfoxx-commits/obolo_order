'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getApi } from '@/lib/api';
import { WALLET_CHANGED } from '@/components/ManaGemSheet';
import { useAuth } from '@/lib/auth';
import { moonPhaseOf, onFirstTrip } from '@obolo/shared';
import { MoonPhaseGem } from '@/components/half/MoonPhaseGem';
import { useHalf } from '@/lib/half/useHalf';

export function ManaChip() {
  const { status, me } = useAuth();
  // story plan WP1 (M-R455): no mana numbers anywhere during the first trip (the Earth temple's table is the first)
  const hidden = onFirstTrip(me);
  const [mana, setMana] = useState<number | null>(null);
  // 半月編 (H6): the moon in the gem is the rank (新月 → 半月 → 満月)
  const phase = moonPhaseOf(useHalf().half?.rank);
  useEffect(() => {
    if (status !== 'authed' || hidden) return;
    const load = () =>
      getApi()
        .wallet()
        .then((w) => setMana(w.manaBalance))
        .catch(() => setMana(null));
    void load();
    // a mana gem was bought (ManaGemSheet)
    window.addEventListener(WALLET_CHANGED, load);
    return () => window.removeEventListener(WALLET_CHANGED, load);
  }, [status, hidden]);
  if (status !== 'authed' || hidden || mana === null) return null;
  return (
    <Link href="/settings" className="chip inline-flex items-center gap-1.5 bg-[color:var(--color-mana)]/20 px-2.5 py-1 text-xs text-[color:var(--color-mana)]">
      {phase && <MoonPhaseGem phase={phase} size={14} />}
      {mana.toLocaleString()} MANA
    </Link>
  );
}
