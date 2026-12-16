'use client';

import dynamic from 'next/dynamic';

/** 木星の蝶の旅 — the shared trip engine's first skin (client 2026-12-16; design/spec/trip-engine.md). three.js loads on this page only */
const TripLab = dynamic(() => import('@/components/trip3d/TripLab').then((m) => m.TripLab), { ssr: false });

export default function TripJupiterPage() {
  return <TripLab />;
}
