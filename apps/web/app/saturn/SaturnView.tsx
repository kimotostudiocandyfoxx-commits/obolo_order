'use client';

import { NewPlanetScreen } from '@/components/planetTemplate/NewPlanetScreen';
import { showsNewHome } from '@/lib/planetHomes';
import { DemoBanner } from '@/components/DemoBanner';
import { PlanetShell } from '@/components/PlanetShell';
import { RequireAuth } from '@/components/RequireAuth';
import { PlanetHome } from '@/components/planetHome/PlanetHome';
import dynamic from 'next/dynamic';
import { saturnPlayOn } from '@/lib/saturnplay/flag';

/** My Saturn v1 (SATURN-DESIGN d5): CLOSED unless ?saturn=1 / NEXT_PUBLIC_SATURN_ENABLED=1 (the core's SATURN_ENABLED is false too) */
const SaturnReal = dynamic(() => import('@/components/saturn/SaturnReal'), { ssr: false });

/** Saturn: your own record (M-R257), the first 星のホーム (M-R258). */
export function SaturnView() {
  if (saturnPlayOn()) return <RequireAuth><SaturnReal /></RequireAuth>;
  // M-R326: the new common home in place of this screen, only when the switch says so (lib/planetHomes.ts; off by default)
  if (showsNewHome('saturn')) return <NewPlanetScreen planet="saturn" auth />;
  return (
    <PlanetShell id="saturn" bare>
      <DemoBanner />
      <RequireAuth>
        <div className="h-svh">
          <PlanetHome planet="saturn" />
        </div>
      </RequireAuth>
    </PlanetShell>
  );
}
