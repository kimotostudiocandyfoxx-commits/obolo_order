import { NEW_WORLD } from './newWorld';

/**
 * THE NEW-WORLD CUTOVER, AREA BY AREA (owner 2026-12-30: "everything has to move to the new world some day; keep moving things over, the timing is yours").
 * `NEXT_PUBLIC_NEW_WORLD=1` (lib/core/newWorld.ts) is the MASTER switch: it turns every area that `followsMaster` on at once. Each area can also be flipped on its own with the build-time list
 *   NEXT_PUBLIC_NEW_WORLD_AREAS=jupiterMeadow,-moonEntry      (`name` = on, `-name` = off; an explicit entry wins over the master and the default; unknown names are ignored)
 * Code asks ONE helper, `newWorldArea('jupiterMeadow')`, never `process.env` or `NEW_WORLD` directly. Defaults today (nothing set) are ALL OFF, exactly the behaviour before this file existed.
 * Adding an area = adding a row here AND to the expected table in newWorldAreas.test.ts (the test fails otherwise): every area needs a default and a documented condition to flip it.
 * `flip` is the condition that must be true (and noted in the owner's frame review) before the default is changed to on for everyone.
 */
export type AreaDef = { /** the value with nothing set */ default: boolean; /** turned on by NEXT_PUBLIC_NEW_WORLD=1 too */ followsMaster: boolean; /** what this area is, where the code asks */ what: string; /** the condition to flip it on for everyone */ flip: string };

export const NEW_WORLD_AREAS = {
  moonEntry: { default: false, followsMaster: true, what: '/ and /moon send visitors to /enter (the 3D Moon plaza on the real core is the front door)', flip: 'production smoke test of the core passed (SEED-PLAN section 11), owner OK, rollback = unset the env and redeploy' },
  templeEntry: { default: false, followsMaster: true, what: 'login -> /temple/start (gate, reception, fitting room, rocket) -> Moon; also the revisit; the Moon after the launch', flip: 'owner iPad check of the temple start, GL telemetry live (gl_ok is the denominator), profile PUT in production' },
  rocketJourneys: { default: false, followsMaster: true, what: 'Moon <-> planets and Earth by rocket (landing, departure, destination card)', flip: 'every listed destination has a landing or a plain route on purpose (registry rocket flags), ROCKET_SPEED approved on an iPad' },
  jupiterMeadow: { default: false, followsMaster: true, what: '/jupiter shows the 3D meadow (the plaza with My Tree) instead of the common home', flip: 'the common-home features the meadow lacks (works / cast / goods / profile) are decided, Jupiter avatar alignment finished and approved on an iPad' },
  mercuryReef: { default: false, followsMaster: false, what: 'Mercury is a rocket destination and /mercury is the 3D reef (the old MercuryWorld stays until then)', flip: 'the 3D reef route exists, Mercury connected to the platform (registry: landing, departure, furniture slot, followers, 88 h), avatar alignment done; opened together with the final release, not by the master' },
  saturnScene: { default: false, followsMaster: false, what: '/saturn is My Saturn (the trike race scene) instead of the old home', flip: 'core SATURN_ENABLED on with migrations 0023 / 0024 deployed, house interior and the make-a-voice flow done, owner opens it; Saturn\'s old dunes plaza pack is retired at the same time' },
  saturnExplore: { default: false, followsMaster: false, what: 'My Saturn gets the explore mode: the cliff with three take-off ramps, the sky of record race courses and the course race (needs saturnScene on)', flip: 'saturnScene is on, the explore feed (core mode=explore) is deployed and tested, the sky scene and the course race passed an iPhone / iPad check, owner opens it' },
  venusHall: { default: false, followsMaster: false, what: '/venus is My Hall (the cloud bowl, cloud skateboard, floating radio orbs) instead of the old home', flip: 'core VENUS_ENABLED on (flag, radio kind rules, resume table migration), the legal list L-V1..L-V7 reviewed, avatar pose lab done, owner opens it; never by the master' },
  plutoLibrary: { default: false, followsMaster: false, what: '/pluto is My Library (the snow glade with the enterable library, the eight book places, the snow sled) instead of the old home', flip: 'core PLUTO_ENABLED on (flag, book kind rules, pages + position migration), the legal list for text works reviewed, sled mount checked on an iPad, owner opens it; never by the master' },
  neptuneBubble: { default: false, followsMaster: false, what: '/neptune is My Neptune (the sea-floor hollow with the enterable My Bubble, the eight oshi bubbles, the sea-going Bati) instead of the old home', flip: 'core NEPTUNE_ENABLED on (flag, game kind rules + sandbox limits, genre migration), the legal list for games reviewed, the Bati form picked and checked on an iPad, owner opens it; never by the master' },
  uranusBalloon: { default: false, followsMaster: false, what: '/uranus is My Uranus (the cloud planet with the enterable My Balloon, the eight oshi balloons with planet rings, the flying Bati) instead of the old home', flip: 'core URANUS_ENABLED on (flag, 3D work kind rules, genre migration), the legal list for 3D uploads reviewed, the Bati picked and checked on an iPad, owner opens it; never by the master' },
  marsTheatre: { default: false, followsMaster: false, what: '/mars is My Mars (the small desert planet with the enterable My Theatre, the eight oshi theatres, the popcorn cart Bati) instead of the old home', flip: 'core MARS_ENABLED on (flag, video kind rules, genre migration), the legal list for member videos closed, the owner has picked the final look and checked it on a phone' },
  friendsChat3d: { default: false, followsMaster: true, what: 'the core flag is on for everyone: friends, chat, Bluena, profile run on the real core (lib/core/flag.ts)', flip: 'core deployed (NEXT_PUBLIC_CORE_URL), contract tests green, old API frozen' },
  oldScreensRetired: { default: false, followsMaster: false, what: 'the old planet homes (lib/planetHomes.ts, components/planetHome, old worlds) are removed from the routes', flip: 'every other area has been on for everyone for a trial period without rollback, then the owner says retire; never follows the master' },
} as const satisfies Record<string, AreaDef>;

export type AreaId = keyof typeof NEW_WORLD_AREAS;
export const NEW_WORLD_AREA_IDS = Object.keys(NEW_WORLD_AREAS) as AreaId[];
export const isAreaId = (s: string): s is AreaId => s in NEW_WORLD_AREAS;

/** pure: the list `a,-b` -> explicit on / off per area (unknown names ignored) */
export function parseAreaList(raw: string | undefined | null): Partial<Record<AreaId, boolean>> {
  const out: Partial<Record<AreaId, boolean>> = {};
  for (const t of (raw ?? '').split(',')) {
    const s = t.trim(); if (!s) continue;
    const off = s.startsWith('-'), name = off ? s.slice(1) : s;
    if (isAreaId(name)) out[name] = !off;
  }
  return out;
}

/** pure: is the area on? explicit list > master (areas that follow it) > the table's default */
export function resolveArea(area: AreaId, o: { list?: string | null; master?: boolean } = {}): boolean {
  const ex = parseAreaList(o.list)[area];
  if (ex !== undefined) return ex;
  const d = NEW_WORLD_AREAS[area] as AreaDef;
  if (d.followsMaster && (o.master ?? NEW_WORLD)) return true;
  return d.default;
}

/** the helper the code uses. Next inlines NEXT_PUBLIC_* only when the variable is written out in full, hence the literal here. */
export const newWorldArea = (area: AreaId, o: { list?: string | null; master?: boolean } = {}): boolean => resolveArea(area, { list: o.list ?? process.env.NEXT_PUBLIC_NEW_WORLD_AREAS, master: o.master });
