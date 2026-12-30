'use client';

import { useEffect, useState } from 'react';
import { NewPlanetScreen } from '@/components/planetTemplate/NewPlanetScreen';
import { showsNewHome } from '@/lib/planetHomes';
import { DemoBanner } from '@/components/DemoBanner';
import { PatapataWorld } from '@/components/jupiter/PatapataWorld';
import { PlanetShell } from '@/components/PlanetShell';
import { RequireAuth } from '@/components/RequireAuth';
import { Jupiter3DEntry } from '@/components/jupiter/Jupiter3DEntry';
import { jupiterMeadowOn } from '@/lib/moon3d/jupiterEntry';
import { newWorldArea } from '@/lib/core/newWorldAreas';

/** Jupiter — パタパタ: butterflies for 88 hours, your tree, your roots (client design 2026-10-05, docs/jupiter.md). */
export function JupiterView() {
  // owner 2026-12-29: the 3D meadow instead of the common home, GATED (lib/moon3d/jupiterEntry.ts): the cutover flag, ?meadow=1, or a rocket arrival from the Moon; null until the browser says
  const [meadow, setMeadow] = useState<boolean | null>(null);
  useEffect(() => { let st: Storage | null = null; try { st = window.sessionStorage; } catch { /* no storage */ } setMeadow(jupiterMeadowOn(newWorldArea('jupiterMeadow'), window.location.search, st)); }, []);
  if (meadow === null) return null;
  if (meadow) return (
    <PlanetShell id="jupiter" bare>
      <DemoBanner />
      <RequireAuth><div className="h-svh"><Jupiter3DEntry /></div></RequireAuth>
    </PlanetShell>
  );
  // M-R326: the new common home in place of this screen, only when the switch says so (lib/planetHomes.ts; off by default)
  if (showsNewHome('jupiter')) return <NewPlanetScreen planet="jupiter" auth />;
  return (
    <PlanetShell id="jupiter" bare>
      <DemoBanner />
      <RequireAuth>
        <div className="h-svh">
          <PatapataWorld live />
        </div>
      </RequireAuth>
    </PlanetShell>
  );
}
