'use client';

import dynamic from 'next/dynamic';

/** The human parts avatar in 3D (spike): /lab/human3d?skin=3&hair=short&ears=dog&contour=round&look=normal&color=sakura. See design/spec/moon-core/PROFILE-HUMAN-3D.md */
const Human3dLab = dynamic(() => import('@/components/human3d/Human3dLab').then((m) => m.Human3dLab), { ssr: false });

export default function Human3dPage() {
  return <Human3dLab />;
}
