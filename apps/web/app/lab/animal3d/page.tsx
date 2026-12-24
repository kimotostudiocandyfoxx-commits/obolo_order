'use client';

import dynamic from 'next/dynamic';

/** The 8 default-profile animals in 3D (Phase C): /lab/animal3d?animal=dog&color=ruri&look=soft. See design/spec/moon-core/PROFILE-3D.md */
const Animal3dLab = dynamic(() => import('@/components/animal3d/Animal3dLab').then((m) => m.Animal3dLab), { ssr: false });

export default function Animal3dPage() {
  return <Animal3dLab />;
}
