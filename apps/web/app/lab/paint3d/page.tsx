'use client';

import dynamic from 'next/dynamic';

/** 3D を筆の絵に見せる試し (client 2026-12-14) — see components/lab/paint3d/Paint3dLab.tsx; three.js loads on this page only */
const Paint3dLab = dynamic(() => import('@/components/lab/paint3d/Paint3dLab').then((m) => m.Paint3dLab), { ssr: false });

export default function Paint3dPage() {
  return <Paint3dLab />;
}
