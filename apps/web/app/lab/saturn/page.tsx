'use client';

import dynamic from 'next/dynamic';

/** My Saturn v1 on the fake feed (SATURN-DESIGN d5), QA only */
const SaturnLab = dynamic(() => import('@/components/saturn/SaturnLab'), { ssr: false });

export default function Page() {
  return <SaturnLab />;
}
