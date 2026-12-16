'use client';

import dynamic from 'next/dynamic';
import { NEPTUNE } from '@/lib/trip3d/skins';

/** 海王星のゲーム貝の旅 — the shared trip engine's second skin (design/spec/trip-engine.md "海王星"). three.js loads on this page only */
const TripLab = dynamic(() => import('@/components/trip3d/TripLab').then((m) => m.TripLab), { ssr: false });

export default function TripNeptunePage() {
  return <TripLab skin={NEPTUNE} />;
}
