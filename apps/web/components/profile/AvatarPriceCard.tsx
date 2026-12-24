'use client';

import { useEffect, useState } from 'react';
import { coreActive } from '@/lib/core/flag';
import { expiryLine, expiryNote, getAvatarPrice, isShort, manaText, type AvatarPrice } from '@/lib/core/mana';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { PlateButton } from './ui';
import { FONT, type Tokens } from './theme';

/** the avatar's price (stage 6A; asked again whenever `refreshKey` changes, e.g. each step: the balance may have changed); null until the core answers, and for good when the core is off or the request fails (the core's own 402 still guards the photo route) */
export function useAvatarPrice(refreshKey?: string): AvatarPrice | null {
  const [p, setP] = useState<AvatarPrice | null>(null);
  useEffect(() => {
    if (!coreActive()) return;
    let live = true;
    void getAvatarPrice().then((r) => { if (live && r.ok) setP(r.value); });
    return () => { live = false; };
  }, [refreshKey]);
  return p;
}

/**
 * The price line shown BEFORE the photo consent card (stage 6A). It says the MAXIMUM the avatar can cost and the member's balance; the member is charged only what
 * it really cost plus the margin (the percent comes from the core's price answer), never more than this maximum, and nothing for a part that fails.
 * Renders nothing unless the core is on and avatar billing is open.
 */
export function AvatarPriceCard({ t, price }: { t: Tokens; price?: AvatarPrice | null }) {
  const own = useAvatarPrice();
  const p = price === undefined ? own : price;
  if (!p || !p.open) return null;
  return (
    <BrushPlate seed={63} fill={t.plate} line={t.plateLine} r={20} data-avatar-price style={{ padding: '12px 16px', marginBottom: 10 }}>
      <p style={{ margin: 0, fontFamily: FONT, fontWeight: 900, fontSize: 15, lineHeight: 1.5, color: t.plateInk }}>
        アバターづくり　さいだい {manaText(p.maxTenths)} マナ
      </p>
      {p.note && <p style={{ margin: '2px 0 0', fontFamily: FONT, fontWeight: 500, fontSize: 14, lineHeight: 1.5, color: t.plateInk }} data-price-note>{p.note}</p>}
      <p style={{ margin: '4px 0 0', fontFamily: FONT, fontWeight: 500, fontSize: 14, lineHeight: 1.5, color: t.plateInk }} data-mana-balance>
        いまの マナ　{manaText(p.balanceTenths)}
      </p>
      {p.expiry && p.expiry.warn !== null && p.expiry.soon[0] && <p data-price-expiry style={{ margin: '4px 0 0', fontFamily: FONT, fontWeight: 500, fontSize: 13, lineHeight: 1.5, color: t.plateInk }}>{expiryLine(p.expiry.soon[0])}</p>}
      {p.expiry && <p data-price-expiry-note style={{ margin: '4px 0 0', fontFamily: FONT, fontWeight: 500, fontSize: 12, lineHeight: 1.5, color: t.plateInk }}>{expiryNote(p.expiry.months)}</p>}
    </BrushPlate>
  );
}

/**
 * Not enough mana for the avatar's maximum (the price card said so before the photo, or the photo route answered 402 MANA_SHORT). A plain screen: the balance, the maximum,
 * that it cannot be topped up now (there is no purchase screen yet), and one way back. No photo is asked for or sent from here.
 */
export function ManaShort({ t, price, onBack }: { t: Tokens; price: AvatarPrice | null; onBack: () => void }) {
  return (
    <div data-mana-short style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, justifyContent: 'center', gap: 14 }}>
      <h1 style={{ margin: '0 4px', fontFamily: FONT, fontWeight: 900, fontSize: 28, lineHeight: 1.3, color: t.ink }}>マナが たりないよ</h1>
      <BrushPlate seed={65} fill={t.plate} line={t.plateLine} r={20} style={{ padding: '12px 16px' }}>
        {price && (
          <>
            <p style={{ margin: 0, fontFamily: FONT, fontWeight: 900, fontSize: 15, lineHeight: 1.6, color: t.plateInk }} data-short-max>アバターづくり　さいだい {manaText(price.maxTenths)} マナ</p>
            <p style={{ margin: 0, fontFamily: FONT, fontWeight: 500, fontSize: 15, lineHeight: 1.6, color: t.plateInk }} data-mana-balance>いまの マナ　{manaText(price.balanceTenths)}</p>
          </>
        )}
        <p style={{ margin: price ? '6px 0 0' : 0, fontFamily: FONT, fontWeight: 500, fontSize: 15, lineHeight: 1.6, color: t.plateInk }}>いまは マナを ふやせないよ。しゃしんは おくっていないよ</p>
      </BrushPlate>
      <PlateButton t={t} seed={66} onClick={onBack} data-cta="short-back">もどる</PlateButton>
    </div>
  );
}

export { isShort };
