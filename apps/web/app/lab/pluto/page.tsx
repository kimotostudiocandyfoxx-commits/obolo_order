'use client';

import dynamic from 'next/dynamic';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';

/** My Library of Pluto v0 on the fake book feed (PLUTO-DESIGN-V2), QA only; closed everywhere else */
const PlutoLab = dynamic(() => import('@/components/pluto/PlutoLab'), { ssr: false });

export default function Page() {
  return <PlutoLab followers={(anchor, hidden) => <PlanetFollowers scene="pluto" hidden={hidden} anchor={() => anchor.current?.() ?? null} />} />;
}
