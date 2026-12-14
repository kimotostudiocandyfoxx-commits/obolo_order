'use client';

import dynamic from 'next/dynamic';

/** 天王星の「歩いてショッピングする旅」を3Dで試す (client 2026-12-14) — see components/lab/uranusWalk3d; three.js loads on this page only */
const WalkLab = dynamic(() => import('@/components/lab/uranusWalk3d/WalkLab').then((m) => m.WalkLab), { ssr: false });

export default function UranusWalk3dPage() {
  return <WalkLab />;
}
