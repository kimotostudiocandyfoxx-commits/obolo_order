'use client';

import { useEffect, useState } from 'react';
import { coreActive } from '@/lib/core/flag';
import { getAvatarPrice, manaText, type AvatarPrice } from '@/lib/core/mana';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { FONT, type Tokens } from './theme';

/**
 * The price line shown BEFORE the photo consent card (stage 6A). It says the MAXIMUM the avatar can cost and the member's balance; the member is charged only what
 * it really cost plus 8%, never more than this maximum, and nothing for a part that fails. Renders nothing unless the core is on and avatar billing is open.
 */
export function AvatarPriceCard({ t }: { t: Tokens }) {
  const [p, setP] = useState<AvatarPrice | null>(null);
  useEffect(() => {
    if (!coreActive()) return;
    let live = true;
    void getAvatarPrice().then((r) => { if (live && r.ok) setP(r.value); });
    return () => { live = false; };
  }, []);
  if (!p || !p.open) return null;
  return (
    <BrushPlate seed={63} fill={t.plate} line={t.plateLine} r={20} data-avatar-price style={{ padding: '12px 16px', marginBottom: 10 }}>
      <p style={{ margin: 0, fontFamily: FONT, fontWeight: 900, fontSize: 15, lineHeight: 1.5, color: t.plateInk }}>
        アバターづくり　さいだい {manaText(p.maxTenths)} マナ（じっぴ＋{Math.round(p.marginBps / 100)}%）
      </p>
      <p style={{ margin: '4px 0 0', fontFamily: FONT, fontWeight: 500, fontSize: 14, lineHeight: 1.5, color: p.enough ? t.plateInk : '#c2410c' }} data-mana-balance>
        いまの マナ　{manaText(p.balanceTenths)}{p.enough ? '' : '　マナが たりないよ'}
      </p>
    </BrushPlate>
  );
}
