'use client';

import dynamic from 'next/dynamic';

const RiderLab = dynamic(() => import('@/components/lab/rider/RiderLab'), { ssr: false });

export default function Page() {
  return <RiderLab />;
}
