'use client';

import dynamic from 'next/dynamic';

const JellyLab = dynamic(() => import('@/components/lab/mercuryJelly/JellyLab'), { ssr: false });

export default function Page() {
  return <JellyLab />;
}
