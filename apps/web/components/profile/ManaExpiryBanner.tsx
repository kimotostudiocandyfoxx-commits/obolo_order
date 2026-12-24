'use client';

import { useEffect, useState } from 'react';
import { coreActive } from '@/lib/core/flag';
import { bannerFor, dismiss, getMana, readDismissed, type ExpiryInfo } from '@/lib/core/mana';
import { FONT, TOKENS, type Tokens } from './theme';

/**
 * The quiet one-line banner (stage 6A-2): shown when mana ends within 14 / 7 / 3 / 1 days. Each step can be closed once (it comes back only at the next, closer step), never
 * more often. No colour alarm, no animation. Renders nothing otherwise. `fixed` pins it to the top of the plaza; the dates and days come from the core.
 */
export function ManaExpiryBanner({ t = TOKENS.night, fixed = false }: { t?: Tokens; fixed?: boolean }) {
  const [ex, setEx] = useState<ExpiryInfo | undefined>();
  const [gone, setGone] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    if (!coreActive()) return;
    let live = true;
    setGone(readDismissed());
    void getMana().then((r) => { if (live && r.ok) setEx(r.value.expiry); });
    return () => { live = false; };
  }, []);
  const b = bannerFor(ex, gone);
  if (!b) return null;
  return (
    <div data-mana-banner={b.key} role="status" style={{ ...(fixed ? { position: 'fixed', top: 'max(10px, env(safe-area-inset-top))', left: 12, right: 12, zIndex: 30 } : {}), display: 'flex', alignItems: 'center', gap: 6, margin: '0 auto', maxWidth: 480, padding: '2px 4px 2px 14px', borderRadius: 18, background: t.plate, border: `2px solid ${t.plateLine}`, color: t.plateInk, fontFamily: FONT, fontWeight: 700, fontSize: 14, lineHeight: 1.4, boxSizing: 'border-box' }}>
      <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{b.text}</span>
      <button type="button" data-cta="mana-banner-close" aria-label="とじる" onClick={() => { dismiss(b.key); setGone(readDismissed()); }} style={{ flex: 'none', minWidth: 44, minHeight: 44, border: 0, background: 'none', fontFamily: FONT, fontWeight: 900, fontSize: 15, color: t.plateInk, cursor: 'pointer' }}>とじる</button>
    </div>
  );
}
