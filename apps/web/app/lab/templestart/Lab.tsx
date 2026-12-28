'use client';

import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { isStepId } from '@/lib/temple/fp/flow';

const Start = dynamic(() => import('@/components/temple/TempleStart').then((m) => m.TempleStart), { ssr: false });

export function TempleStartLab() {
  const q = useSearchParams();
  const s = q.get('step');
  return <Start initialStep={isStepId(s) ? s : null} />;
}
