'use client';

import dynamic from 'next/dynamic';

/** old cloud-shaped Venus Bati vs the current Venus board, same camera and rider (QA only) */
const BatiCompare = dynamic(() => import('@/components/venus/BatiCompare'), { ssr: false });

export default function Page() {
  return <BatiCompare />;
}
