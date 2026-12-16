'use client';

import dynamic from 'next/dynamic';

const JellyLab2 = dynamic(() => import('@/components/lab/mercuryJelly/JellyLab2'), { ssr: false });

export default function Page() {
  return <JellyLab2 />;
}
