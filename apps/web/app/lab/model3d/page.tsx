'use client';

import dynamic from 'next/dynamic';

/** 3D modelling pipeline results (client 2026-12-16): see components/lab/model3d and design/spec/3d-modeling-pipeline.md */
const Model3dLab = dynamic(() => import('@/components/lab/model3d/Model3dLab').then((m) => m.Model3dLab), { ssr: false });

export default function Model3dPage() {
  return <Model3dLab />;
}
