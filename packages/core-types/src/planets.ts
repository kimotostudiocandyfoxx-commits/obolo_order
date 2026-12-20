/**
 * Planets and kinds (CORE-DESIGN §1, DECISIONS #1, #4). The planet of a work is NEVER stored: it is derived from the work's kind.
 * Only Jupiter and Mercury are released; every other planet is paused until Moon<->Jupiter and Moon<->Mercury are complete.
 */
export const PLANET_IDS = ['jupiter', 'saturn', 'mercury', 'venus', 'pluto', 'mars', 'uranus', 'neptune'] as const;
export type PlanetId = (typeof PLANET_IDS)[number];

/** the eight work kinds (= the web's WorkKind) */
export const WORK_KINDS = ['art', 'voice', 'song', 'radio', 'book', 'video', 'model3d', 'game'] as const;
export type WorkKind = (typeof WORK_KINDS)[number];

/** art -> jupiter, song -> mercury, voice -> saturn, video -> mars, radio -> venus, book -> pluto, game -> neptune, model3d -> uranus */
export const planetOfKind: Readonly<Record<WorkKind, PlanetId>> = {
  art: 'jupiter',
  song: 'mercury',
  voice: 'saturn',
  video: 'mars',
  radio: 'venus',
  book: 'pluto',
  game: 'neptune',
  model3d: 'uranus',
};

/** the planets the core serves (M1) */
export const releasedPlanets: readonly PlanetId[] = ['jupiter', 'mercury'];

export const isPlanetId = (s: unknown): s is PlanetId => typeof s === 'string' && (PLANET_IDS as readonly string[]).includes(s);
export const isReleasedPlanet = (s: unknown): s is PlanetId => isPlanetId(s) && releasedPlanets.includes(s);
export const isWorkKind = (s: unknown): s is WorkKind => typeof s === 'string' && (WORK_KINDS as readonly string[]).includes(s);

/** the kinds whose works live on a planet (e.g. jupiter -> ['art']) */
export const kindsOfPlanet = (planet: PlanetId): WorkKind[] => WORK_KINDS.filter((k) => planetOfKind[k] === planet);

/** a My-○○ shows at most this many posted works inside (R-DATA-06, DECISIONS #9 Q5) */
export const MY_PLAZA_CAP = 88;
/** a My-○○'s growth stage thresholds over the works inside (same table as apps/web lib/planet/planets.ts) */
export const GROWTH_THRESHOLDS = [1, 3, 6, 11, 20, 33, 55, 88] as const;
export const growthStage = (worksInside: number): number => {
  const n = Math.max(0, Math.min(MY_PLAZA_CAP, Math.floor(worksInside) || 0));
  return GROWTH_THRESHOLDS.filter((t) => n >= t).length;
};
