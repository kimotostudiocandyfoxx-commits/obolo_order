'use client';

import dynamic from 'next/dynamic';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';

/** My Neptune v0 on the fake game feed (NEPTUNE-DESIGN-V2), QA only; closed everywhere else */
const NeptuneLab = dynamic(() => import('@/components/neptune/NeptuneLab'), { ssr: false });

export default function Page() {
  return <NeptuneLab followers={(anchor) => <PlanetFollowers scene="neptune" anchor={() => anchor.current?.() ?? null} />} />;
}
