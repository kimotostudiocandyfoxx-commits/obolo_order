'use client';

import dynamic from 'next/dynamic';

/** One template mini for many members (client 2026-12-16): shared mesh + per-instance data. three.js loads on this page only. */
const Mini3dLab = dynamic(() => import('@/components/lab/mini3d/Mini3dLab').then((m) => m.Mini3dLab), { ssr: false });

export default function Mini3dPage() {
  return <Mini3dLab />;
}
