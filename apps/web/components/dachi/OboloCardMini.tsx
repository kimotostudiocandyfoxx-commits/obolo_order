'use client';

import type { OboloCardView } from '@obolo/shared';
import { useEffect, useMemo, useState } from 'react';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CARD_GOLD, cardCode } from '@/lib/oboloCard/code';
import { RING_OUTER } from '@/lib/oboloCard/ring';
import { CardRing, RoundCode } from './OboloCardFace';
import { oboloCardUrl } from './OboloCardPanel';

/**
 * M-R366 (D04-S007, client 2026-11-30): the オボロカード as a small, simple magic card — {neo}'s space look standing
 * over the round magic-circle code (the same scannable round QR code of the card's link, migration 0067), nothing else.
 * Shown big enough to be read across a table; a tap puts it away (`onClose`).
 */
export function OboloCardMini({ onClose, card: given }: { onClose?: () => void; card?: OboloCardView | null }) {
  const { me } = useAuth();
  const [card, setCard] = useState<OboloCardView | null>(given ?? null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (given) return setCard(given);
    let live = true;
    getApi()
      .oboloCard()
      .then((c) => live && setCard(c))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [given]);
  const url = card ? oboloCardUrl(card.token) : null;
  const code = useMemo(() => (url ? cardCode(url) : null), [url]);
  // the space look: the standing figure without a background when there is one, else the card's own picture
  const look = me?.lookStandee ?? card?.owner.pic ?? card?.owner.icon ?? me?.avatarUrl ?? null;
  const name = card?.owner.displayName ?? me?.displayName ?? '';
  const close = () => {
    if (away) return;
    setAway(true);
    setTimeout(() => onClose?.(), 560);
  };
  return (
    <div className="fixed inset-0 z-[230] flex items-center justify-center bg-black/45" onClick={close} data-testid="obolo-card-mini-layer">
      <button
        type="button"
        onClick={close}
        aria-label="オボロカードをしまう"
        className={`relative flex w-[min(62vw,250px)] flex-col items-center rounded-[22px] border px-4 pb-4 pt-3 ${away ? 'card-away' : 'card-in'}`}
        style={{ borderColor: `${CARD_GOLD}88`, background: 'radial-gradient(120% 90% at 50% 0%, #2c2357 0%, #151133 50%, #0b0a1a 100%)', boxShadow: '0 0 36px rgba(217,180,90,0.35), inset 0 0 20px rgba(140,120,255,0.18)' }}
        data-testid="obolo-card-mini"
      >
        <span className="pointer-events-none absolute inset-1.5 rounded-[17px] border" style={{ borderColor: `${CARD_GOLD}33` }} />
        {/* the look, small, at the top */}
        <span className="relative -mb-3 h-[88px] w-[88px]">
          {look ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={look} alt="" className="h-full w-full object-contain drop-shadow-[0_0_10px_rgba(255,226,160,0.55)]" />
          ) : (
            <span className="flex h-full w-full items-center justify-center rounded-full text-[34px] text-[#f3e2b0]">{[...name][0] ?? '？'}</span>
          )}
        </span>
        {/* the round magic-circle code in its ring */}
        <span className="relative aspect-square w-full">
          <CardRing className="absolute inset-0 h-full w-full" />
          {code ? (
            <RoundCode code={code} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_0_12px_rgba(255,236,190,0.35)]" style={{ width: `${(100 / RING_OUTER) * 100}%`, height: `${(100 / RING_OUTER) * 100}%` }} />
          ) : (
            <span className="absolute left-1/2 top-1/2 h-1/2 w-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-white/10" />
          )}
        </span>
        <span className="mt-1 max-w-full truncate text-[13px] tracking-[0.2em] text-[#f6ecd0]" style={{ fontFamily: '"Shippori Mincho", "Hiragino Mincho ProN", serif' }}>
          {name}
        </span>
      </button>
    </div>
  );
}
