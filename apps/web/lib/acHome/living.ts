/**
 * Client 2026-12-14 (生きている絵 — design/style-ac/brush/living-plan.md): each home's living painting, as data for
 * lib/brush/gl/living.ts. Places are the still's own pixels (1024×1536). The rounds are in living-rounds.md.
 */
import type { Living } from '@/lib/brush/gl/living';

const WHITE = [1, 0.98, 0.92] as const;
const STAR = [0.92, 0.95, 1] as const;

export const LIVING: Partial<Record<string, Living>> = {
  // the moonlit sea and the castle towns: the painted aurora traced (its curtains, folds and colours), taken out of the sky,
  // and painted again so it sways; the stars twinkle, the moon's path and the aurora's light glitter on the sea
  mercury: {
    plate: '/ac/living/mercury-sky-clean.webp',
    layers: [
      { kind: 'twinkle', id: 'stars', rect: [0, 0, 1024, 540], n: 70, brush: ['star', 'glitter'], colours: [STAR, WHITE], size: [4, 11], alpha: [0.5, 0.95] },
      {
        kind: 'traced',
        id: 'aurora',
        src: '/ac/living/mercury-aurora.json',
        motion: 'aurora',
        palette: [
          [0.62, 1, 0.55],
          [0.62, 0.46, 1],
          [0.3, 1, 0.8],
        ],
        hue: 0.06,
        glow: 0.3,
      },
      { kind: 'mist', id: 'sea-mist', rect: [-120, 640, 1024, 720], n: 12, brush: ['smoke', 'cloud'], colours: [[0.75, 0.82, 1]], size: [160, 260], alpha: [0.04, 0.08], wind: 5 },
      { kind: 'twinkle', id: 'moon-path', rect: [540, 690, 700, 1500], n: 90, brush: ['sparkle', 'glitter', 'mote'], colours: [WHITE, [1, 0.95, 0.8]], size: [5, 14], alpha: [0.45, 0.9], life: 2.6 },
      { kind: 'twinkle', id: 'aurora-light', rect: [0, 700, 1024, 1350], n: 70, brush: ['mote', 'glitter'], colours: [[0.45, 1, 0.8], [0.7, 0.55, 1], [1, 0.85, 0.5]], size: [4, 10], alpha: [0.35, 0.75], life: 3.2 },
    ],
  },
};
