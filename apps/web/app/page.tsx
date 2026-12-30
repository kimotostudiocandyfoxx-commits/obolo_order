'use client';

import { BluenaEntry } from '@/components/bluena/BluenaEntry';
import { DemoBanner } from '@/components/DemoBanner';
import { HomeGate } from '@/components/HomeGate';
import { Lap2Chip } from '@/components/lap2/Lap2Chip';
import { OshiShelf } from '@/components/OshiShelf';
import { SolarSystem } from '@/components/SolarSystem';
import { useI18n } from '@/lib/i18n/client';
import { ROUTES } from '@/lib/core/newWorld';
import { newWorldArea } from '@/lib/core/newWorldAreas';
import { useEffect } from 'react';

export default function HomePage() {
  const { m } = useI18n();
  // the cutover switch (lib/core/newWorld.ts): on = the new world is the front door; off = this page, exactly as before
  useEffect(() => { if (newWorldArea('moonEntry')) window.location.replace(ROUTES.enter); }, []);
  if (newWorldArea('moonEntry')) return null;
  return (
    <HomeGate>
      <SolarHome hint={m.home.hint} legend={m.home.liveLegend} tagline={m.home.tagline} />
    </HomeGate>
  );
}

function SolarHome({ hint, legend, tagline }: { hint: string; legend: string; tagline: string }) {
  return (
    <main className="pt-safe pb-safe flex min-h-svh flex-col">
      <p className="mt-1 text-center text-xs text-white/55">{tagline}</p>
      <DemoBanner />
      <div className="flex flex-1 items-center justify-center py-2">
        <SolarSystem />
      </div>
      <p className="text-center text-xs text-white/45">{hint}</p>
      {/* client 2026-12-11: no top bar — the doors that sat in it (つくる・ブルーナ・推し・二周目) float low; mana is in
          settings, where it is spent and with {bati}; the language is in settings */}
      <div className="mx-auto mt-2 flex items-center gap-2">
        <Lap2Chip />
        <BluenaEntry />
        <OshiShelf />
      </div>
      <p className="pb-4 pt-1 text-center text-[11px] text-white/40">
        <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-300 align-middle" />
        {legend}
      </p>
    </main>
  );
}
