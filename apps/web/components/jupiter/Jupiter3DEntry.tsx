'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { exploreOn, setCurrentPlanet } from '@/lib/planet/current';
import { PlanetWarp } from '@/components/planet/warp/PlanetWarp';

/**
 * The real /jupiter as the 3D meadow (owner 2026-12-29; lib/moon3d/jupiterEntry.ts says WHEN): the same plaza as /lab/planet/jupiter (My Tree, the oshi ring, the sky, the rooms) inside the planet warp host, so the
 * Moon's rocket lands in front of My Tree (components/meadow/rocketLanding.ts) and a sky planet opens the rocket destination card (rocketDeparture.ts). MOON-ARRIVAL.md section 10.
 */
const MeadowLab = dynamic(() => import('@/components/meadow/MeadowLab').then((m) => m.MeadowLab), { ssr: false });
const SkyLab = dynamic(() => import('@/components/sky/SkyLab').then((m) => m.SkyLab), { ssr: false });
export function Jupiter3DEntry() {
  const [cfg] = useState(() => setCurrentPlanet('jupiter')); // set before the scenes mount (they read the current planet at init)
  const [skyFlag] = useState(() => new URLSearchParams(window.location.search).get('sky') !== 'off');
  return <PlanetWarp initial={cfg.id}>{(_c, n) => (skyFlag && exploreOn() ? <SkyLab key={n} /> : <MeadowLab key={n} />)}</PlanetWarp>;
}
