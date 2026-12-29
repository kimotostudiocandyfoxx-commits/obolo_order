'use client';

import dynamic from 'next/dynamic';

/** W1-a: ONE AvatarSpec shown three ways (loader / avatarThumb / chat snapshot) with 3 looks: /lab/avatarspec?animal=cat&color=sky&robe=classic. See design/spec/moon-core/CONSISTENCY-PLAN.md (status). */
const AvatarSpecLab = dynamic(() => import('@/components/avatar/AvatarSpecLab').then((m) => m.AvatarSpecLab), { ssr: false });

export default function AvatarSpecPage() {
  return <AvatarSpecLab />;
}
