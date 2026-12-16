'use client';

import dynamic from 'next/dynamic';
import { SATURN } from '@/lib/trip3d/skins';

/** 土星のコロリンの旅 — a rolling skin on the shared trip engine (design/spec/trip-engine.md) */
const TripLab = dynamic(() => import('@/components/trip3d/TripLab').then((m) => m.TripLab), { ssr: false });

export default function TripSaturnPage() {
  return <TripLab skin={SATURN} />;
}
