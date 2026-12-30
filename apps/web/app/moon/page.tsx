'use client';

import { Suspense } from 'react';
import { MoonHome } from '@/components/atelier/MoonHome';
import { HalfBirthStory } from '@/components/half/HalfBirthStory';
import { RequireAuth } from '@/components/RequireAuth';
import { ROUTES } from '@/lib/core/newWorld';
import { newWorldArea } from '@/lib/core/newWorldAreas';
import { useEffect } from 'react';

/**
 * The Moon (client 2026-12-08): ダチ and {bati} — you talk with your dachi and groups, talk to {bati}, and make things
 * with {bati} by magic. The old Moon page (its own {bati} chat, the egg, the second and third {bati}) is gone, and so
 * is the separate "月の工房" (its old address /moon/atelier sends here). ?kind=song|video|art|… asks {bati} for that kind.
 */
export default function MoonPage() {
  // the cutover switch (lib/core/newWorld.ts): on = the Moon is the new plaza at /enter
  useEffect(() => { if (newWorldArea('moonEntry')) window.location.replace(ROUTES.enter); }, []);
  if (newWorldArea('moonEntry')) return null;
  return (
    <RequireAuth>
      <Suspense>
        <MoonHome />
        {/* H1 (半月編 HALF-S001): {bati2}'s birth, once, the day after joining */}
        <HalfBirthStory />
      </Suspense>
    </RequireAuth>
  );
}
