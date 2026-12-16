'use client';

import dynamic from 'next/dynamic';

/** 天王星の街を自由に歩いてお店に入る (client 2026-12-14) — see components/lab/uranusTown; three.js loads on this page only */
const TownLab = dynamic(() => import('@/components/lab/uranusTown/SphereTownLab').then((m) => m.SphereTownLab), { ssr: false });

export default function UranusTownPage() {
  return <TownLab />;
}
