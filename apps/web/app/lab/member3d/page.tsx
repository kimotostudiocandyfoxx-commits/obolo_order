'use client';

import dynamic from 'next/dynamic';

/** The member's 3D figure (hood up, 4.3 heads): turntable, recolour, ear swap, face decal, walk from behind. See design/spec/member-3d.md */
const Member3dLab = dynamic(() => import('@/components/lab/member3d/Member3dLab').then((m) => m.Member3dLab), { ssr: false });

export default function Member3dPage() {
  return <Member3dLab />;
}
