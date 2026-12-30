'use client';
// /saturn with the flag open (?saturn=1 or NEXT_PUBLIC_SATURN_ENABLED=1): My Saturn on the REAL core feed, with the signed-in member's own animal on the trike.
import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useCoreLooks } from '@/lib/core/useCoreLooks';
import { coreSource } from '@/lib/saturnplay/coreSource';
import { SaturnPlay } from './SaturnPlay';
import ExploreHost from './ExploreHost';
import { saturnExploreOn } from '@/lib/saturnplay/exploreFlag';

export default function SaturnReal() {
  const router = useRouter(); const looks = useCoreLooks(); const source = useMemo(() => coreSource(), []);
  const spec = looks.me?.spec;
  if (looks.state === 'loading' || looks.state === 'off') return <div style={{ position: 'fixed', inset: 0, background: '#f6d6bf' }} />;
  const avatar = { animal: spec?.animal ?? 'dog', colour: spec?.colour ?? 'sakura', look: spec?.look ?? null };
  // SATURN EXPLORE (area `saturnExplore`, default off): the flow host runs My Saturn -> take-off -> sky -> course race -> landing on the REAL feed (coreSource.exploreRows / exploreCourses)
  if (saturnExploreOn()) return <ExploreHost source={source} avatar={avatar} savePlace visit={new URLSearchParams(window.location.search).get('visit')} onExit={() => router.push('/moon')} />;
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <SaturnPlay source={source} avatar={{ animal: spec?.animal ?? 'dog', colour: spec?.colour ?? 'sakura', look: spec?.look ?? null }} onExit={() => router.push('/moon')} />
    </div>
  );
}
