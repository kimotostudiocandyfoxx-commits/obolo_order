'use client';

import { useMemo } from 'react';
import { PlanetTrip } from '@/components/player/trip/PlanetTrip';
import { TRIP_PLANETS, type TripPlanet } from '@/lib/player/trip';
import { PEOPLE } from '../mars-trip/people';

/**
 * client 2026-12-13 — the trip's 'instant' mode (Saturn's kororins, Jupiter's art: had in a moment) on a stub of the Mars
 * set (no Saturn / Jupiter art yet): what you take opens full size at once — ♡, 〔お気に入り〕, the maker's page,
 * 〔つぎへ〕; flicked away = いらない. No slots, no 今日の収穫. /lab/trip-instant
 */
export default function Page() {
  const cfg = useMemo<TripPlanet>(() => ({ ...TRIP_PLANETS.mars!, mode: 'instant', slotName: undefined }), []);
  return (
    <div className="fixed inset-0 bg-black">
      <PlanetTrip cfg={cfg} people={PEOPLE} ownIcon="/planets/mars-rider/cast-kimorin.webp" ownColour="#ff7a59" paused={false} onTheater={() => {}} onOpenPerson={() => {}} />
    </div>
  );
}
