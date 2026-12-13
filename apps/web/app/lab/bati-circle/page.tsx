'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { BatiAssistContext, BatiButton } from '@/components/bati/BatiButton';

/**
 * Client 2026-12-13: Bati floats over its glowing 錬成陣 in the bottom-right corner — the button alone over a planet's
 * stage, to see it without a signed-in member: /lab/bati-circle?p=mars
 */
function Lab() {
  const q = useSearchParams();
  const p = q.get('p') ?? 'mars';
  return (
    <div className="fixed inset-0 bg-black">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/ac/stage/${p}.webp`} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <BatiAssistContext.Provider value={{ bati: { image: '/talk/bati/stand-blink.webp' }, colour: '#f5c96b', hrefOf: (x) => `/${x}` }}>
        <BatiButton planet={p as 'mars'} />
      </BatiAssistContext.Provider>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Lab />
    </Suspense>
  );
}
