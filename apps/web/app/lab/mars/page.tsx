'use client';

import dynamic from 'next/dynamic';
import { BrushArrival } from '@/components/moon3d/BrushArrival';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';

/** My Mars on the fake film feed (MARS-DESIGN-V2 round 3), QA only; closed everywhere else */
const MarsLab = dynamic(() => import('@/components/marsplay/MarsLab'), { ssr: false });

export default function Page() {
  return <><MarsLab followers={(f) => (f.room ? <PlanetFollowers scene="room" /> : <PlanetFollowers scene="mars" anchor={() => f.anchor.current?.() ?? null} hidden={f.hidden} />)} /><BrushArrival planet="mars" /></>;
}
