'use client';

import { MarsShow } from '@/components/player/MarsShow';

/**
 * client 2026-12-13 — the Mars UFO chase alone, for checks and recordings (no home around it, no one signed in):
 * /lab/mars-chase?marsfilm=1 is the film mode (3D traffic UFOs; &ufo3d=0 for the pictures).
 */
export default function Page() {
  return <MarsShow people={[]} own={null} onClose={() => {}} auto="play" />;
}
