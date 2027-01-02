import type { FollowerScene } from '@/lib/follower/placement';
import { newWorldArea, type AreaId } from '@/lib/core/newWorldAreas';

/**
 * THE PLANET REGISTRY: the one place that says what state each planet is in and which platform pieces it uses (design/spec/moon-core/PLANET-RECIPE-V2.md section 3, PLANET-AUDIT-V2.md P1-1).
 * It REPLACES the separate lists that used to disagree: `available` of lib/planet/planets.ts, the rocket sky list of lib/moon3d/planets.ts (and so the destinations), ROCKET_DEPART_PLANETS,
 * CORE_PLANETS of lib/core/corePlazaProvider.ts. Those now read this file. Still separate, and asserted equal by registry.test.ts: the core's `releasedPlanets` / `FLAGGED_PLANETS`
 * (packages/core-types/src/planets.ts, another package), Saturn's own flag (lib/saturnplay/flag.ts, to be switched to `newWorldArea('saturnScene')`), the old new-home switch (lib/planetHomes.ts).
 * Pure data, type-only imports of anything heavy: it must stay import-cycle free (planets.ts imports it).
 * A planet's id as a string literal belongs here, in its config entry and in its own folders; everywhere else read this table.
 */
export type SceneType = 'meadow' | 'reef' | 'saturn' | 'venus' | 'pluto' | 'neptune' | 'uranus' | 'mars' | 'none';
export type SkyPlanetId = 'jupiter' | 'mercury';
export type RegistryEntry = {
  /** the planet can be chosen (warp carousel, lab, furniture awake): the web switch that was PlanetConfig.available */
  available: boolean;
  /** the real production scene: 'meadow' / 'reef' = a plaza (MeadowCanvas + style pack), 'saturn' = the own scene (components/saturn), 'none' = not built for production */
  scene: SceneType;
  /** the core's state for this planet: released for good, opened by a server flag, or closed (packages/core-types planets.ts) */
  server: 'released' | 'flagged' | 'closed';
  /** plaza data comes from the core (GET /v1/me/around, /v1/plazas/...): was CORE_PLANETS; also the planets where a friend's plaza can be visited */
  coreProvider: boolean;
  /** the production route and the cutover area whose flag decides whether it shows the 3D scene (null = no such scene yet) */
  entry: { route: string; area: AreaId | null };
  /** SATURN EXPLORE (additive, optional): the cutover area that opens the explore mode of this planet (take-off ramps, the sky of courses, the race); absent = no explore mode */
  exploreArea?: AreaId;
  /** where the planet hangs over the Moon and its icon (null = not in the sky) */
  sky: { nameJa: string; icon: string; az: number; el: number; size: number; /** where the rocket goes today */ route: string } | null;
  rocket: {
    /** 'always' = a destination whenever the planet is available; an area id = only while that area is on; 'never' = not a destination */
    destination: 'always' | AreaId | 'never';
    /** the Moon's rocket lands in front of the My-entrance (components/meadow/rocketLanding.ts) */
    landing: boolean;
    /** the sky planet / exit opens the rocket destination card (lib/moon3d/departure.ts) */
    departure: boolean;
  };
  /** the Moon furniture slot (lib/moon3d/planetFurniture.ts PLANET_SLOTS): defined, provisional (a first guess nobody checked) or none */
  furnitureSlot: 'defined' | 'provisional' | 'none';
  /** how Bluena + Bati follow (lib/follower): the shared DOM layer, a 3D object inside an own scene, or not yet */
  followers: { mode: 'dom' | 'scene3d' | 'none'; scene: FollowerScene | null };
  /** the vehicle form of lib/rider (RideForm), null = none yet */
  ride: 'jupiter' | 'mercury' | 'trike' | 'venuscloud' | 'penguin' | 'whale' | 'popcart' | 'uranustop' | 'uranussaucer' | null;
  /** the 3D scene reports gl_ok / failures (lib/gl/report.ts reportGlOk) */
  glReport: boolean;
};

const none = { mode: 'none', scene: null } as const;
const closed = { server: 'closed', coreProvider: false, entry: { route: '', area: null }, sky: null, rocket: { destination: 'never', landing: false, departure: false }, furnitureSlot: 'none', followers: none, ride: null, glReport: false } as const;

export const REGISTRY = {
  jupiter: {
    available: true, scene: 'meadow', server: 'released', coreProvider: true,
    entry: { route: '/jupiter', area: 'jupiterMeadow' },
    sky: { nameJa: 'ジュピター', icon: '/ui/planets/wc/jupiter-256.webp', az: 0.3, el: -96, size: 34, route: '/jupiter' },
    rocket: { destination: 'always', landing: true, departure: true },
    furnitureSlot: 'defined', followers: { mode: 'dom', scene: 'jupiter' }, ride: 'jupiter', glReport: false,
  },
  saturn: {
    available: false, scene: 'saturn', server: 'flagged', coreProvider: false,
    entry: { route: '/saturn', area: 'saturnScene' }, exploreArea: 'saturnExplore', sky: null,
    rocket: { destination: 'never', landing: false, departure: false },
    furnitureSlot: 'provisional', followers: { mode: 'scene3d', scene: 'saturn' }, ride: 'trike', glReport: false,
  },
  mercury: {
    // owner 2026-12-30: a rocket destination NOW (route = the 3D reef lab page); the cutover area `mercuryReef` only decides the PRODUCTION route /mercury (still the old world until its cutover).
    // Departure from Mercury uses the shared rocket card (data only; the landing needs the Jupiter guard in MeadowCanvas.tsx lifted: still open).
    available: true, scene: 'reef', server: 'released', coreProvider: true,
    entry: { route: '/mercury', area: 'mercuryReef' },
    sky: { nameJa: 'マーキュリー', icon: '/ui/planets/wc/mercury-256.webp', az: -0.25, el: -110, size: 26, route: '/lab/planet/mercury' },
    rocket: { destination: 'always', landing: false, departure: true },
    furnitureSlot: 'defined', followers: { mode: 'dom', scene: 'mercury' }, ride: 'mercury', glReport: false,
  },
  venus: {
    // VENUS-DESIGN-V2: My Hall (a cloud bowl), the cloud skateboard, floating radio orbs. Own lab scene first (components/venus, /lab/venus), closed everywhere: not available, core flag not built yet (server stays 'closed' until VENUS_ENABLED exists), area off.
    available: false, scene: 'venus', server: 'closed', coreProvider: false,
    entry: { route: '/venus', area: 'venusHall' }, sky: null,
    rocket: { destination: 'never', landing: true, departure: false },
    furnitureSlot: 'provisional', followers: { mode: 'dom', scene: 'venus' }, ride: 'venuscloud', glReport: true,
  },
  pluto: {
    // PLUTO-DESIGN-V2: My Library (the player's own enterable library in a snow-globe glade), 8 oshi book places, the penguin Bati, snowfall, books as the content. Own lab scene first (components/pluto, /lab/pluto), closed everywhere:
    // not available, server closed (no PLUTO_ENABLED yet), area off, no sky entry, not a rocket destination yet; its scene plays the landing (shared rocket.ts) when it is one.
    available: false, scene: 'pluto', server: 'closed', coreProvider: false,
    entry: { route: '/pluto', area: 'plutoLibrary' }, sky: null,
    rocket: { destination: 'never', landing: true, departure: false },
    furnitureSlot: 'defined', followers: { mode: 'dom', scene: 'pluto' }, ride: 'penguin', glReport: true,
  },
  mars: {
    // MARS-DESIGN-V2 round 3: My Theatre (the enterable striped tent with the past films inside), 8 oshi theatres, the popcorn cart Bati, videos as the content. Own lab scene first (components/marsplay, /lab/mars), closed everywhere:
    // not available, server closed (no MARS_ENABLED yet), area off, no sky entry; the rocket lands and leaves in the lab scene, but Mars is no destination yet. The old /mars screens stay as they are.
    available: false, scene: 'mars', server: 'closed', coreProvider: false,
    entry: { route: '/mars', area: 'marsTheatre' }, sky: null,
    rocket: { destination: 'never', landing: true, departure: false },
    furnitureSlot: 'none', followers: { mode: 'dom', scene: 'mars' }, ride: 'popcart', glReport: true,
  },
  uranus: {
    // URANUS-DESIGN-V2 section 5: My Balloon (the enterable patchwork balloon with the past 3D works inside), 8 oshi balloons with planet rings, 3D makings as the content. Own lab scene first (components/uranusBalloon, /lab/uranus-balloon), closed everywhere:
    // not available, server closed (no URANUS_ENABLED yet), area off, no sky entry; the rocket lands and leaves in the scene, but is no destination yet. `ride` = the spinning top (the owner's pick, 2027-01-02); the saucer stays only behind ?bati=saucer.
    available: false, scene: 'uranus', server: 'closed', coreProvider: false,
    entry: { route: '/uranus', area: 'uranusBalloon' }, sky: null,
    rocket: { destination: 'never', landing: true, departure: false },
    furnitureSlot: 'none', followers: { mode: 'dom', scene: 'uranus' }, ride: 'uranustop', glReport: true,
  },
  neptune: {
    // NEPTUNE-DESIGN-V2: My Bubble (the player's own enterable soap-bubble house on the sea floor), 8 oshi bubbles, the WHALE Bati (ride 'whale', owner 2027-01-02), games as the content. Own lab scene first (components/neptune, /lab/neptune), closed everywhere:
    // not available, server closed (no NEPTUNE_ENABLED yet), area off, no sky entry, no rocket.
    available: false, scene: 'neptune', server: 'closed', coreProvider: false,
    entry: { route: '/neptune', area: 'neptuneBubble' }, sky: null,
    rocket: { destination: 'never', landing: true, departure: false },
    furnitureSlot: 'provisional', followers: { mode: 'dom', scene: 'neptune' }, ride: 'whale', glReport: true,
  },
} as const satisfies Record<string, RegistryEntry>;

export type RegistryId = keyof typeof REGISTRY;
export const REGISTRY_IDS = Object.keys(REGISTRY) as RegistryId[];
export const registryOf = (id: string | null | undefined): RegistryEntry | null => (id && id in REGISTRY ? (REGISTRY[id as RegistryId] as RegistryEntry) : null);
export const isAvailable = (id: string): boolean => registryOf(id)?.available ?? false;

/** is the planet a rocket destination now? available, in the sky, and its destination rule holds (`on` = the area test, injectable for tests) */
export function rocketListed(id: string, on: (a: AreaId) => boolean = newWorldArea): boolean {
  const e = registryOf(id); if (!e || !e.available || !e.sky || e.scene === 'none') return false;
  const d = e.rocket.destination;
  return d === 'always' ? true : d === 'never' ? false : on(d);
}
export const skyPlanetIds = (): RegistryId[] => REGISTRY_IDS.filter((i) => registryOf(i)!.sky !== null);
/** the planets whose plaza data comes from the core */
export const corePlanetIds = (): RegistryId[] => REGISTRY_IDS.filter((i) => registryOf(i)!.coreProvider);
/** the planets with the rocket landing / departure code */
export const landingPlanetIds = (): RegistryId[] => REGISTRY_IDS.filter((i) => registryOf(i)!.rocket.landing);
export const departurePlanetIds = (): RegistryId[] => REGISTRY_IDS.filter((i) => registryOf(i)!.rocket.departure);
/** the planet's 3D scene is the production entry now (its cutover area is on) */
export const sceneLive = (id: string, on: (a: AreaId) => boolean = newWorldArea): boolean => { const e = registryOf(id); return !!e && e.entry.area !== null && on(e.entry.area); };
