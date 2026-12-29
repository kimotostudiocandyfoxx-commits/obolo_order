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
/**
 * Planets that can be opened by a server FLAG, default CLOSED (Saturn: SATURN_ENABLED, SATURN-DESIGN D11). `extra` = the flagged planets the server has switched on.
 * There are no age tiers here: age gating is deferred until the app is complete.
 */
export const FLAGGED_PLANETS: readonly PlanetId[] = ['saturn'];
export const isPlanetOpen = (s: unknown, extra: readonly PlanetId[] = []): s is PlanetId => isReleasedPlanet(s) || (isPlanetId(s) && FLAGGED_PLANETS.includes(s) && extra.includes(s));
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

/**
 * The per-kind rules of a work's main file (SATURN-DESIGN §d1). The core VALIDATES, it never converts (DECISIONS #6): `maxSeconds` / `maxBytes` are checked
 * against the probed file when a work is created (the generic upload preset only knows the media kind). `mainMedia` is the media kind of the main file, `role` its role in the version.
 * A voice is a short clip: 60 s (owner Q8), 2 MB (60 s mono at ~64 kbps is ~0.5 MB; a 4x margin), the same audio containers as songs.
 */
export interface KindRules {
  mainMedia: 'image' | 'audio';
  role: 'main' | 'audio';
  maxSeconds?: number;
  maxBytes?: number;
  mimes?: readonly string[];
}
export const kindRules: Readonly<Partial<Record<WorkKind, KindRules>>> = {
  art: { mainMedia: 'image', role: 'main' },
  song: { mainMedia: 'audio', role: 'audio', maxSeconds: 30 * 60 },
  voice: { mainMedia: 'audio', role: 'audio', maxSeconds: 60, maxBytes: 2_000_000, mimes: ['audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/ogg'] },
};
