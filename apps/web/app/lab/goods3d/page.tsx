'use client';

import dynamic from 'next/dynamic';

/** 3D グッズ (client 2026-12-16): every goods template with one art, free-form models, the shared viewer — see components/goods3d */
const Goods3dLab = dynamic(() => import('@/components/lab/goods3d/Goods3dLab').then((m) => m.Goods3dLab), { ssr: false });

export default function Goods3dPage() {
  return <Goods3dLab />;
}
