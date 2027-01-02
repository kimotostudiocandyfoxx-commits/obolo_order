'use client';

import dynamic from 'next/dynamic';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';

/** My Uranus on the fake feed (URANUS-DESIGN-V2 section 5), QA only; closed everywhere else */
const UranusLab = dynamic(() => import('@/components/uranusBalloon/UranusLab'), { ssr: false });

export default function Page() {
  return <UranusLab followers={(anchor) => <PlanetFollowers scene="uranus" anchor={() => anchor.current?.() ?? null} />} />;
}
