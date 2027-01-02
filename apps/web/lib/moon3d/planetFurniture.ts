import { PLANETS, type PlanetId } from '@/lib/planet/planets';
import { FURNITURE, FURN_SCALE, furnitureOfPlanet, stateOf, type FurnitureDef, type FurnitureTheme } from './furniture';
import { themeOf, type FurnLayout } from './furnitureLayout';

/**
 * The member's Moon furniture at the entrance of every planet's "My ~" (owner 2026-12-29): the piece linked to a planet stands at the LEFT of the entrance of that planet's My-<planet> (Jupiter: My Tree,
 * Mercury: My Island, Saturn: My Record ...), drawn in the design the member chose on the Moon. Decoration only (no launch, no tap). Pure data + rules here (tested); the three.js part is
 * components/planet/planetFurniture.ts and the reading of the layout is lib/moon3d/furnitureLayoutSource.ts.
 *
 * Units: the planet plaza's world units (the hero is 2.9 tall = one "avatar height"), My-<planet> at (0, 0) with its entrance toward +z (the camera looks north from the south, so LEFT = -x).
 * Orientation (decided, not synced): the planet-side piece has its OWN fixed orientation, facing the camera / the walkers coming up the path (`yaw`), whatever turn the member gave it on the Moon: the
 * Moon's turn is relative to the sofa and means "how I like my room", and a piece turned away from the entrance would look broken on the planet. Only the DESIGN is synced.
 */
export type PlanetSlot = { x: number; z: number; /** radians about +y: faces the first-view camera */ yaw: number; /** walk collider radius (world units) */ r: number; /** true = a first guess nobody has checked on screen yet */ provisional?: boolean };
const faceCam = (x: number, z: number) => Math.atan2(0 - x, 60 - z); // the plaza camera is far south (+z) of My-<planet>
export const PLANET_SLOTS: Partial<Record<PlanetId, PlanetSlot>> = {
  // Jupiter: left of My Tree's door (the door faces +z), clear of the sofa (right, at 18 degrees), the walk path (x 0) and the landing rocket (LANDING_AT -6.5, 14)
  jupiter: { x: -3.3, z: 4.6, yaw: faceCam(-3.3, 4.6), r: 1.25 },
  // Mercury: left of My Island's door, in front of the conch's left flank (the house is much wider than My Tree, so the piece stands out on the sand toward the camera)
  mercury: { x: -3.6, z: 8.0, yaw: faceCam(-3.6, 8.0), r: 1.25 },
  // Saturn: PROVISIONAL: My Record's entrance is not built yet; the Saturn lane checks this point on screen and edits it here (the mount is generic and already reads this table)
  saturn: { x: -5, z: 5, yaw: faceCam(-5, 5), r: 1.5, provisional: true },
  // Venus: PROVISIONAL like Saturn (My Hall's entrance on the near rim is a lab scene first; components/venus shifts the group to the left of the rim path)
  venus: { x: -5, z: 5, yaw: faceCam(-5, 5), r: 1.5, provisional: true },
  // Pluto: left of My Library's steps, checked on screen (components/pluto/PlutoPlay.tsx scales the slot to its smaller animal and moves it to FURNITURE_AT)
  pluto: { x: -5, z: 5, yaw: faceCam(-5, 5), r: 1.5 },
  // Neptune: PROVISIONAL (My Bubble's entrance is a lab scene first; components/neptune places the group left of the steps)
  neptune: { x: -5, z: 5, yaw: faceCam(-5, 5), r: 1.5, provisional: true },
};
export const slotOf = (planet: string): PlanetSlot | null => PLANET_SLOTS[planet as PlanetId] ?? null;

/** what stands at a planet's entrance now, or null (no slot, no piece, or the planet's piece still sleeps: nothing is drawn for a planet that is not open) */
export function entranceFurniture(planet: string, layout: FurnLayout, released: (p: PlanetId) => boolean = (p) => PLANETS[p].available): { def: FurnitureDef; theme: FurnitureTheme; slot: PlanetSlot } | null {
  const slot = slotOf(planet), def = furnitureOfPlanet(planet);
  if (!slot || !def || stateOf(def, released) !== 'active') return null;
  return { def, theme: themeOf(layout, def), slot };
}
/** how much bigger than the Moon's avatar-height units: the planet's hero is 2.9 tall, and the Moon's piece is drawn at FURN_SCALE avatar heights */
export const PLANET_HERO_H = 2.9;
export const planetScale = () => FURN_SCALE * PLANET_HERO_H;
/** the walk collider of the piece (lib/meadow/world.ts Solid) */
export const entranceSolid = (planet: string): { x: number; z: number; yaw: number; half: number; r: number } | null => { const s = slotOf(planet); return s ? { x: s.x, z: s.z, yaw: 0, half: 0, r: s.r } : null; };
/** every planet that has a slot (the mount reads this; tests use it to keep slots apart from the fixed things) */
export const slotPlanets = (): PlanetId[] => FURNITURE.map((f) => f.planet).filter((p) => !!PLANET_SLOTS[p]);
