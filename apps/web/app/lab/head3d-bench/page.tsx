'use client';

import dynamic from 'next/dynamic';

/** Real-device check of the rich (R) 3D head (design/spec/user-head-pipeline.md §12 fix (d)): owner's iPad / phone. three.js loads on this page only. */
const Head3dBench = dynamic(() => import('@/components/lab/planetmini/Head3dBench').then((m) => m.Head3dBench), { ssr: false });

export default function Head3dBenchPage() {
  return <Head3dBench />;
}
