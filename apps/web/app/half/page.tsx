'use client';

import { HALF_SCENES, type HalfScene } from '@obolo/shared';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { HalfStory } from '@/components/half/HalfStory';

/** 半月編 (H6): /half?scene=HALF-S00x — the scene the clock's glowing card opens */
function HalfPage() {
  const q = useSearchParams();
  const s = q.get('scene') ?? '';
  const scene = ((HALF_SCENES as readonly string[]).includes(s) ? s : 'HALF-S002') as HalfScene;
  return <HalfStory scene={scene} />;
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <HalfPage />
    </Suspense>
  );
}
