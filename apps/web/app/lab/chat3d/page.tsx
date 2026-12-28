'use client';

import dynamic from 'next/dynamic';

/** Chat in 3D, feasibility spike: /lab/chat3d?scenario=list|room|close. See design/spec/moon-core/CHAT-3D.md */
const Chat3dLab = dynamic(() => import('@/components/chat3d/Chat3dLab').then((m) => m.Chat3dLab), { ssr: false });

export default function Chat3dPage() {
  return <Chat3dLab />;
}
