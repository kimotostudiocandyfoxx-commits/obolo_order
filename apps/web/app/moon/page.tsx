'use client';

import { Suspense } from 'react';
import { MoonHome } from '@/components/atelier/MoonHome';
import { RequireAuth } from '@/components/RequireAuth';

/**
 * The Moon (client 2026-12-08): ダチ and {bati} — you talk with your dachi and groups, talk to {bati}, and make things
 * with {bati} by magic. The old Moon page (its own {bati} chat, the egg, the second and third {bati}) is gone, and so
 * is the separate "月の工房" (its old address /moon/atelier sends here). ?kind=song|video|art|… asks {bati} for that kind.
 */
export default function MoonPage() {
  return (
    <RequireAuth>
      <Suspense>
        <MoonHome />
      </Suspense>
    </RequireAuth>
  );
}
