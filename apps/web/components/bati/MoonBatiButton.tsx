'use client';

import { batiCornerPicture } from '@/lib/onboarding/egg';
import { useEffect, useMemo, useState } from 'react';
import { marsColourHex, type Me } from '@obolo/shared';
import { getApi } from '@/lib/api';
import { setAssistScreen } from '@/lib/bati/assistNav';
import { marsColourOfWork } from '@/lib/player/marsRoom';
import { BatiAssistContext, BatiButton, type BatiAssistSetup } from './BatiButton';

/** the Moon's chat composer at the bottom: the button stands over it (px) */
export const MOON_BATI_LIFT = 96;
const MOON_GOLD = '#f5c96b';

/**
 * Client 2026-12-07 (the {bati} button, fix): the same button on the Moon — 「水星の〇〇の島に行きたい」 from the Moon home
 * flies there. Only once {bati} is born (day 2 on: the member has a {bati} picture) and never in the story's scripted
 * screens (they do not mount this). On the Moon the screen knows nobody: names are found by the server among the
 * member's dachi and 推し.
 */
export function MoonBatiButton({ lift = MOON_BATI_LIFT }: { lift?: number } = {}) {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    let live = true;
    void getApi()
      .me()
      .then((m) => live && setMe(m))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    setAssistScreen({ planet: 'moon', viewing: null, spot: { kind: 'home' }, people: [], nowPlaying: null });
  }, []);
  const setup = useMemo<BatiAssistSetup | null>(() => {
    const b = me?.bati;
    const image = batiCornerPicture(b);
    if (!me || !image) return null;
    const c = marsColourOfWork(me.id, null);
    return { bati: { image, egg: b?.egg ?? null }, colour: (c ? marsColourHex(c) : null) ?? MOON_GOLD, hrefOf: (p) => `/${p}` };
  }, [me]);
  if (!setup) return null;
  return (
    <BatiAssistContext.Provider value={setup}>
      <BatiButton planet="moon" fixed lift={lift} />
    </BatiAssistContext.Provider>
  );
}
