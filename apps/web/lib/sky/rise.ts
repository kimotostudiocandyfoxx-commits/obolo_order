/**
 * Sky islands come and go with the friends' effect (owner 12/19: they popped in): a new island RISES from below the cloud layer (or out
 * of the sea) with brush strokes, overshoots a little and settles; one leaving SINKS away with the vanish strokes. Pure (rise.test.ts).
 * The scene keeps { k: rise 0..1, out: sink 0..1 or -1 } per island; this gives its scale and drop. Reduced motion: a short plain grow.
 */
import { appearScale } from '@/components/meadow/plazaFx';

export const RISE_S = 1.15;
export const SINK_S = 0.75;
/** how far below its place an island starts (world units: from under the cloud banks / the water) */
export const RISE_D = 34;
/** the island strokes are the friend strokes drawn this many times larger */
export const ISLE_FX_K = 22;
/** and each dab this many times larger again (island-sized strokes on the same paths) */
export const ISLE_DAB = 2.6;

const smooth = (t: number) => t * t * (3 - 2 * t);

export function islandLife(l: { k: number; out: number } | undefined, calm = false): { s: number; dy: number } {
  if (!l) return { s: 1, dy: 0 };
  if (l.out >= 0) {
    const e = smooth(Math.min(1, l.out));
    return { s: Math.max(0, 1 - e), dy: calm ? 0 : e * e * RISE_D };
  }
  const k = Math.min(1, Math.max(0, l.k));
  if (k >= 1) return { s: 1, dy: 0 };
  if (calm) return { s: k, dy: 0 };
  const e = 1 - Math.pow(1 - k, 3);
  return { s: Math.max(0, appearScale(Math.min(1, k * 1.15))), dy: (1 - e) * RISE_D };
}
