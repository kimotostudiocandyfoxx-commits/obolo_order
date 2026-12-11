'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { SigilClock } from '@/components/onboarding/SigilClock';

/** the quiet wait (client 2026-12-11) on its own: ?left=<minutes>&intro=1 over the new Moon temple */
function Lab() {
  const q = useSearchParams();
  const left = Number(q.get('left') ?? 600) * 60_000;
  const [target, setTarget] = useState(0);
  useEffect(() => setTarget(Date.now() + left), [left]);
  if (!target) return <main className="min-h-svh bg-black" />;
  return (
    <main className="relative min-h-svh overflow-hidden bg-black">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/talk/moon/temple-hall.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
      <SigilClock
        target={target}
        total={24 * 3600_000}
        label="新しい惑星まで"
        skipLabel="待ちきれない"
        onSkip={() => undefined}
        onGo={() => undefined}
        intro={q.get('intro') ? { lines: ['ルナ、また明日。'] } : undefined}
      />
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Lab />
    </Suspense>
  );
}
