import { doorLift, doorHeroScale, enterGeo, DOOR_R, type Circle, type Enter2, type EnterGeo } from '@/lib/moon3d/rocket';
import { SWAP_AT } from './swap';

/**
 * BOARDING (TEMPLE-START.md section 19): the Moon's rear door, in the Temple. The state machine is the Moon's own (lib/moon3d/rocket.ts `enterStep`: walkTo -> opening -> goIn -> closing -> inside, and the way out openingOut -> goOut ->
 * closingOut -> idle); this file only gives it the temple's places (pure, tested in boarding.test.ts):
 *   - the ROCKET: on the dais at SWAP_AT, 4.7 tall, turned so its porthole looks 36 deg to the left of the entrance and its back door 45 deg to the right of straight back (north-east): the walker reaches it round the dais' east side, and the
 *     camera (from the north-east corner, inside the walls) sees the door. The hero walks up the dais, round the rocket, to the door (it climbs the sill, `doorLift`), the door swings open, it walks in and is clipped by the doorway's back wall.
 *   - the BOOTH: the same machine with a doorway on the dome tent's front (a striped cloth flap that parts): the hero walks up onto the deck, the flap parts, it steps in and is clipped; the way out is the reverse.
 */
export const ROCKET_AT = { x: SWAP_AT.x, z: SWAP_AT.z, h: 4.7 };
/** the rocket group's turn about +y (the Moon's `rocketDoorYaw` idea): the door at -z of the model faces (sin 45, -cos 45) = north-east; the porthole (9 deg off the model's +z) looks 36 deg left of the entrance */
export const ROCKET_YAW = -Math.PI / 4;
/** (the Moon puts the stand spot 1.0 beyond the door plane; this rocket is 2x its size, so that would be inside its own collider: the stand spot is moved just outside it, still on the door's axis) */
export function rocketEnterGeo(walkerR: number, others: Circle[] = []): EnterGeo {
  const g = enterGeo(ROCKET_AT, ROCKET_YAW, walkerR, others), r = g.collider.r + 0.45;
  return { ...g, stand: { x: ROCKET_AT.x + g.dir.x * r, z: ROCKET_AT.z + g.dir.z * r } };
}

/** the dais' top height the hero stands on (set by the hall once its dais model is in; the generated dais is about this high) and the radius it climbs from */
export const DAIS_TOP = 0.72, DAIS_R0 = 4.3, DAIS_R1 = 3.0;
const sm = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** the walking surface at distance `d` from the dais' centre: the dais' own (a ramp up the front stairs) plus the rocket's doorway sill (model units scaled by the rocket's height) */
export const daisLift = (d: number, top = DAIS_TOP) => top * sm((DAIS_R0 - d) / (DAIS_R0 - DAIS_R1));
export function rocketHeroFx(hero: Enter2, top = DAIS_TOP): { lift: number; scale: number } {
  const d = Math.hypot(hero.x - ROCKET_AT.x, hero.z - ROCKET_AT.z);
  return { lift: daisLift(d, top) + doorLift(d / ROCKET_AT.h) * ROCKET_AT.h, scale: doorHeroScale(d, ROCKET_AT.h) };
}
/** the camera of the boarding: in the hall's north-east corner (inside the walls), looking at the door, the hero standing at the sill in view */
export function rocketBoardCam(g: EnterGeo): { pos: { x: number; y: number; z: number }; look: { x: number; y: number; z: number }; /** a wider lens (deg, vertical) so the rocket's back and the hero at the door are both in the narrow portrait screen */ fov: number } {
  return { pos: { x: g.door.x + 3.8, y: 4.8, z: g.door.z - 2.0 }, look: { x: g.door.x + g.dir.x * 0.9, y: 1.4, z: g.door.z + g.dir.z * 0.9 }, fov: 72 };
}
/** the camera keeps out of this circle; the hero's walk round the rocket (on the dais, ghost) uses the smaller one so the east side stays inside the walkable bounds */
export const ROCKET_COLLIDER: Circle = { x: ROCKET_AT.x, z: ROCKET_AT.z, r: 2.9 };
export const ROCKET_WALK: Circle = { x: ROCKET_AT.x, z: ROCKET_AT.z, r: 2.3 };

// ---- the booth's doorway ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------
/** the booth's door plane is this far in front of its centre (the flap hangs there), the hero is clipped this far further in, it rests at the centre, and the way out stands 1.2 beyond the flap */
export const BOOTH_DOOR_R = 1.45, BOOTH_CLIP_R = 0.5;
export function boothEnterGeo(): EnterGeo {
  const dir = { x: 0, z: 1 }, c = SWAP_AT, back = { x: c.x, z: c.z + BOOTH_CLIP_R };
  return {
    doorR: BOOTH_DOOR_R, dir, door: { x: c.x, z: c.z + BOOTH_DOOR_R }, stand: { x: c.x, z: c.z + BOOTH_DOOR_R + 1.2 }, inside: { x: c.x, z: c.z + 0.1 },
    plane: { nx: dir.x, nz: dir.z, c: -(dir.x * back.x + dir.z * back.z) }, collider: { x: c.x, z: c.z, r: 1.7 }, others: [],
  };
}
/**
 * The walking surface in and round the booth (owner 2026-12-29: the animal sank into the floor). Along the whole route, measured on the dome's own geometry (its model is 4.6 tall; inner floor 0.32 of a model unit up; shown at 1.12 x 1.3 x):
 * the deck (flush, 0) -> the round plinth's thin step (0.052, r 2.6..2.4) -> the dome's own step up to its inner floor (0.466, from r 1.78 to 1.30). `boothLift(d)` is that height field at distance d from the booth's centre (smooth, only upward toward the middle).
 */
export const BOOTH_PLINTH = 0.052, BOOTH_STEP = 0.466;
export const BOOTH_FLOOR = BOOTH_PLINTH + BOOTH_STEP;
export const boothLift = (d: number) => BOOTH_PLINTH * sm((2.62 - d) / 0.25) + BOOTH_STEP * sm((1.78 - d) / 0.48);
export const boothHeroFx = (hero: Enter2): { lift: number; scale: number } => ({ lift: boothLift(Math.hypot(hero.x - SWAP_AT.x, hero.z - SWAP_AT.z)), scale: 1 });
void DOOR_R;
