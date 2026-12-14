'use client';

import dynamic from 'next/dynamic';

/** 天王星のホームを3Dで試す (client 2026-12-14) — see components/lab/uranus3d; three.js loads on this page only */
const Uranus3dLab = dynamic(() => import('@/components/lab/uranus3d/Uranus3dLab').then((m) => m.Uranus3dLab), { ssr: false });

export default function Uranus3dPage() {
  return <Uranus3dLab />;
}
