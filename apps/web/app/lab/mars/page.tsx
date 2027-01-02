'use client';

import dynamic from 'next/dynamic';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';

/** My Mars on the fake film feed (MARS-DESIGN-V2 round 3), QA only; closed everywhere else */
const MarsLab = dynamic(() => import('@/components/marsplay/MarsLab'), { ssr: false });

export default function Page() {
  return <MarsLab followers={(anchor) => <PlanetFollowers scene="mars" anchor={() => anchor.current?.() ?? null} />} />;
}
