'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { OBOLO_CARD_EVENT, type OboloCardIntro } from '@/lib/oboloCard/unlock';

/**
 * The root layout's card host. Only the listener lives here (it must be mounted from the first paint: the event is answered synchronously with preventDefault);
 * the card panel (card art, QR scan, the api) is fetched when a card is first shown (perf audit 2026-12-22: it was in every page's first load).
 */
const OboloCardPanel = dynamic(() => import('./OboloCardPanel').then((m) => m.OboloCardPanel), { ssr: false });

export function OboloCardHost() {
  const [intro, setIntro] = useState<OboloCardIntro | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setIntro((e as CustomEvent<OboloCardIntro>).detail ?? {});
    };
    window.addEventListener(OBOLO_CARD_EVENT, on);
    return () => window.removeEventListener(OBOLO_CARD_EVENT, on);
  }, []);
  if (!intro) return null;
  const close = () => {
    setIntro(null);
    intro.onClose?.();
  };
  return (
    <div className="fixed inset-0 z-[150] flex items-end justify-center bg-black/60 p-3" onClick={close}>
      <div className="max-h-[88%] w-full max-w-md overflow-y-auto rounded-3xl bg-[#121a3a] p-2" onClick={(e) => e.stopPropagation()}>
        <OboloCardPanel intro={intro} />
        <button onClick={close} className="mt-2 w-full rounded-full bg-white/10 py-2.5 text-[13px] text-white/80">
          とじる
        </button>
      </div>
    </div>
  );
}
