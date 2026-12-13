'use client';

import { MarsShow } from '@/components/player/MarsShow';
import { PEOPLE } from './people';

/**
 * client 2026-12-13 — the Mars 旅 alone, for checks and recordings (no one signed in: the server has no strangers for this
 * browser, so the trip falls back to these sample makers — synthetic names, the cast's ムーフォー, the app's own clips).
 * /lab/mars-trip?marsfilm=1
 */
export default function Page() {
  return <MarsShow people={PEOPLE} own={null} onClose={() => {}} auto="play" />;
}
