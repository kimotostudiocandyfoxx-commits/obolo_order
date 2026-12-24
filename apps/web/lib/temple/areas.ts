import { HALL, type Area } from './hall';
import { GATE, GATE_GEN } from './gate';

/**
 * The places of the Temple. Two areas: the gate front / meadow (stage T4) and the hall (T1), joined by `exits` (a rectangle that sends the walker to another area id); the world (components/temple/templeWorld.ts) builds whichever Area it is given and the page picks one by `?area=` (default 'hall').
 */
export const AREAS: Record<string, Area> = { gate: GATE, hall: HALL };
/** the member arrives at the gate front (from the plaza menu); the door of the building leads on to the hall */
export const DEFAULT_AREA = 'gate';
/** the gate front with (default; `?gate=proc` keeps the procedural gate) the generated arch (its pillars are wider apart than the procedural ones) */
export const areaFor = (id: string, gen: boolean): Area => (id === 'gate' && gen ? GATE_GEN : AREAS[id]) ?? areaOf(null);
export const areaOf = (id: string | null | undefined): Area => (id && AREAS[id]) || AREAS[DEFAULT_AREA];

/** the generated hall (painted floor, lathed painted columns, generated dais / pedestals / lamps; design/spec/moon-core/HALL-ASSETS-PLAN.md): `?hall=gen` / `?hall=proc` force it, otherwise HALL_GEN_DEFAULT */
export const HALL_GEN_DEFAULT = false;
export const hallIsGen = (search: string): boolean => { const v = new URLSearchParams(search).get('hall'); return v === 'gen' ? true : v === 'proc' ? false : HALL_GEN_DEFAULT; };

/** the generated gate is the default; `?gate=proc` keeps the procedural one */
export const gateIsGen = (search: string): boolean => new URLSearchParams(search).get('gate') !== 'proc';
