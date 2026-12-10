'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getApi } from '@/lib/api';
import { WALLET_CHANGED } from '@/components/ManaGemSheet';
import { useAuth } from '@/lib/auth';
import { onFirstTrip } from '@obolo/shared';

export function ManaChip() {
  const { status, me } = useAuth();
  // story plan WP1 (M-R455): no mana numbers anywhere during the first trip (the Earth temple's table is the first)
  const hidden = onFirstTrip(me);
  const [mana, setMana] = useState<number | null>(null);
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
    <Link href="/settings" className="chip bg-[color:var(--color-mana)]/20 px-2.5 py-1 text-xs text-[color:var(--color-mana)]">
      {mana.toLocaleString()} MANA
    </Link>
  );
}
