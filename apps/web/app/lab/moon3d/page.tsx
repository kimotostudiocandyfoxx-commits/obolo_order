'use client';

import dynamic from 'next/dynamic';

/**
 * /lab/moon3d: My Moon as a 3D plaza (first version, dummy data, not wired to the core).
 * Queries: ?light=1|0  ?sofa=placeholder  ?dome=1  ?nav=0  ?move=walk|float  ?avatar=standin  ?debug=1
 */
const Moon3DLab = dynamic(() => import('@/components/moon3d/Moon3DLab').then((m) => m.Moon3DLab), { ssr: false });

export default function Moon3DPage() {
  return <Moon3DLab />;
}
