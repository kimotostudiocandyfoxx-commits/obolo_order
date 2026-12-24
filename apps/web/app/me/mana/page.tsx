'use client';

import { ManaHistory } from '@/components/profile/ManaHistory';
import { ROUTES } from '@/lib/core/newWorld';

/** /me/mana: 「マナの きろく」 as a page (the same screen the balance chip opens). 「もどる」 goes back to /me. */
export default function ManaPage() {
  return <ManaHistory onClose={() => window.location.assign(ROUTES.me)} />;
}
