'use client';

import dynamic from 'next/dynamic';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';

/** My Hall of Venus v0 on the fake radio feed (VENUS-DESIGN-V2), QA only; closed everywhere else */
const VenusLab = dynamic(() => import('@/components/venus/VenusLab'), { ssr: false });

export default function Page() {
  return <VenusLab followers={(anchor, hidden) => (anchor ? <PlanetFollowers scene="venus" anchor={() => anchor.current?.() ?? null} hidden={hidden} /> : <PlanetFollowers scene="room" />)} />;
}
