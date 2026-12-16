'use client';

import dynamic from 'next/dynamic';

/** Jupiter mini as 3D from a clean 4-view (client 2026-12-16, experiment 2). three.js loads on this page only. */
const CleanLab = dynamic(() => import('@/components/lab/mini3d/CleanLab').then((m) => m.CleanLab), { ssr: false });

export default function Mini3dCleanPage() {
  return <CleanLab />;
}
