import { HALL, type Area } from './hall';

/**
 * The places of the Temple. Only the hall exists (stage T1). The exterior / meadow / gate come later as more entries here (each with its own bounds, solids, stations and a way in/out:
 * a `door` to another area id); the world (components/temple/templeWorld.ts) builds whichever Area it is given and the page picks one by `?area=` (default 'hall').
 */
export const AREAS: Record<string, Area> = { hall: HALL };
export const DEFAULT_AREA = 'hall';
export const areaOf = (id: string | null | undefined): Area => (id && AREAS[id]) || AREAS[DEFAULT_AREA];
