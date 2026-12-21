import { PLANETS } from '@/lib/moon3d/planets';

/**
 * Bati's look changes per planet (owner rule): whenever Bati is tapped on a planet, the chat must show THAT planet's Bati.
 * One place maps a planet id to its look; the chat overlay (components/moon/ChatThread.tsx) reads it, the Moon passes 'moon'.
 *
 *   image    the picture shown while Bati is quiet (a transparent webp, drawn standing on the floor)
 *   imageAlt the optional second picture shown while Bati is talking (the mouth-open swap); without it the picture stays and only nods
 *   accent   the planet's colour: a soft tint behind the speaker
 *   glb      (reference only) the 3D Bati the planet's own page uses; the 2D chat has no painted version of it yet and
 *            shows the standing 2D Bati until its art arrives (swap the `image` line, nothing else changes)
 *
 * Moon: the owner's original Moon Bati (a plump peach mochi with one swirl). public/lab/moon/bati-original.webp is the TEMPORARY art
 * (the original, no wings); the winged version replaces that one file later, same path.
 */
export type BatiLook = { name: string; image: string; imageAlt?: string; accent: string; glb?: string };

const STAND: Pick<BatiLook, 'image' | 'imageAlt'> = { image: '/talk/bati/stand.webp', imageAlt: '/talk/bati/stand-talk.webp' };

export const BATI_LOOKS: Readonly<Record<string, BatiLook>> = {
  moon: { name: 'バティ', image: '/lab/moon/bati-original.webp', accent: '#f4b6aa' },
  jupiter: { name: 'バティ', ...STAND, accent: '#e8b878', glb: '/lab/planet-mini/bati-jupiter-v5.glb' },
  mercury: { name: 'バティ', ...STAND, accent: '#b9c4d6', glb: '/lab/planet-mini/mercury-slime.glb' },
};

/** the look used for a planet that has none of its own yet */
export const DEFAULT_BATI_LOOK: BatiLook = { name: 'バティ', ...STAND, accent: '#bcd3ee' };

/** the planets that must have their own look: the Moon and every planet of the jump sky */
export const BATI_PLANET_IDS: readonly string[] = ['moon', ...PLANETS.map((p) => p.id)];

export const batiLook = (planetId: string | null | undefined): BatiLook => (planetId && Object.hasOwn(BATI_LOOKS, planetId) ? BATI_LOOKS[planetId] : DEFAULT_BATI_LOOK);

/** the soft background tint of the chat for a look: a little of the planet's colour over the old sky blue */
export const batiTint = (l: BatiLook): string => `color-mix(in srgb, ${l.accent} 28%, #cfe0f5)`;
