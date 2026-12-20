'use client';

import dynamic from 'next/dynamic';

/**
 * /lab/moon: the new Moon screen (iPad first, phone too), first version with dummy data. ?data=mock (default). Not wired to the core.
 * Spec: design/spec/moon-core/MOON-UI.md.
 */
const MoonLab = dynamic(() => import('@/components/moon/MoonLab').then((m) => m.MoonLab), { ssr: false });

export default function MoonLabPage() {
  return <MoonLab />;
}
