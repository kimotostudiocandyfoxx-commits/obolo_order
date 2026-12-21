import { PLANETS } from '@/lib/moon3d/planets';

/**
 * Bati's look changes per planet (owner rule): whenever Bati is tapped on a planet, the chat must show THAT planet's Bati.
 * One place maps a planet id to its look; the chat overlay (components/moon/ChatThread.tsx) reads it, the Moon passes 'moon'.
 * The old standing Bati (/talk/bati/stand.webp) is not used by any look.
 *
 *   image    the picture shown while Bati is quiet (a transparent webp, standing on the floor)
 *   imageAlt the optional second picture shown while Bati is talking (a mouth-open swap); without it the picture stays and only nods
 *   accent   the planet's colour: a soft tint behind the speaker
 *   glb      (reference) the 3D model the picture is made from
 *
 * Moon: the owner's original Moon Bati (a plump peach mochi with one swirl). public/lab/moon/bati-original.webp is the TEMPORARY art
 * (the original, no wings); the winged version replaces that one file later, same path.
 * Jupiter (winged, pink) and Mercury (jellyfish-like, pink): rendered from their real 3D models by scripts/moonassets/render-bati-2d.mjs
 * (page /lab/bati2d) into public/lab/bati/<planet>.webp; rerun the script when a model changes. The models have no mouth rig, so there is no imageAlt.
 */
export type BatiLook = { name: string; image: string; imageAlt?: string; accent: string; glb?: string };

export const BATI_LOOKS: Readonly<Record<string, BatiLook>> = {
  moon: { name: 'バティ', image: '/lab/moon/bati-original.webp', accent: '#f4b6aa' },
  jupiter: { name: 'バティ', image: '/lab/bati/jupiter.webp', accent: '#f1b9cc', glb: '/lab/planet-mini/bati-jupiter-v5.glb' },
  mercury: { name: 'バティ', image: '/lab/bati/mercury.webp', accent: '#efb4c8', glb: '/lab/planet-mini/mercury-slime.glb' },
};

/** the look used for a planet that has none of its own yet: the Moon's (never the old standing Bati) */
export const DEFAULT_BATI_LOOK: BatiLook = BATI_LOOKS.moon;

/** the planets that must have their own look: the Moon and every planet of the jump sky */
export const BATI_PLANET_IDS: readonly string[] = ['moon', ...PLANETS.map((p) => p.id)];

export const batiLook = (planetId: string | null | undefined): BatiLook => (planetId && Object.hasOwn(BATI_LOOKS, planetId) ? BATI_LOOKS[planetId] : DEFAULT_BATI_LOOK);

/** the soft background tint of the chat for a look: a little of the planet's colour over the old sky blue */
export const batiTint = (l: BatiLook): string => `color-mix(in srgb, ${l.accent} 28%, #cfe0f5)`;
