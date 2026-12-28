'use client';

import dynamic from 'next/dynamic';

/** わざ preview: a picker, a scrubber, the three avatar kinds and the test styles. See design/spec/moon-core/CHAT-STAGE.md (waza script spec). */
const WazaLab = dynamic(() => import('@/components/chatstage/WazaLab').then((m) => m.WazaLab), { ssr: false });

export default function WazaLabPage() {
  return <WazaLab />;
}
