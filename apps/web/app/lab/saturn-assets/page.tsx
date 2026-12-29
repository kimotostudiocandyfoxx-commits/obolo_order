'use client';

import dynamic from 'next/dynamic';

const SaturnAssetsLab = dynamic(() => import('@/components/lab/saturn/SaturnAssetsLab'), { ssr: false });

export default function Page() {
  return <SaturnAssetsLab />;
}
