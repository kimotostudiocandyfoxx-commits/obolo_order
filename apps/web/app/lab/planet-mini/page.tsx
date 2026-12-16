'use client';

import dynamic from 'next/dynamic';

/** Planet mini 3D lab (design/spec/planet-mini-3d.md): one robe body, member heads, ears, planet props and clips. three.js loads on this page only. */
const PlanetMiniLab = dynamic(() => import('@/components/lab/planetmini/PlanetMiniLab').then((m) => m.PlanetMiniLab), { ssr: false });

export default function PlanetMiniPage() {
  return <PlanetMiniLab />;
}
