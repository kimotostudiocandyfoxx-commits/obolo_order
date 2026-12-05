import { stableHash } from './mercuryShip';

/**
 * Client 2026-12-05 (火星の作り直し, phase 2): every person on the Mars home rides their own UFO — a flying stage with them
 * performing on top. Sixteen UFO designs were painted once (Seedream Pro, design/cast/mars2 ufo-01..16, cut out: public
 * /planets/mars-ufo/ufo-NN.webp); each member is given one at random, fixed per member and look (a stable hash, whatever
 * planet they chose on day 2), and per look ONE picture is painted: FLUX.2 klein repaints that empty UFO with their chibi
 * performing on its stage (references: the UFO on light grey, their chibi), cut by the background-removal model and
 * checked (a clean cut; one character standing on the UFO's stage; the UFO kept) — one repaint, then the empty UFO (never
 * a pasted figure, never another person). It replaces the old painted Mars figure (PAINTED_PLANET_FIGURES). Residents,
 * KIMORIN⭐︎, MIKIE⭐︎ and MISAKO⭐︎ have theirs painted once on Flash (public/planets/mars-ufo/cast-*.webp).
 *
 * Their theater room (= Mercury's island): one of the painted rooms, also at random and fixed per person (roomOfPerson).
 */
export const MARS_UFO_CATALOG = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16'] as const;
export const MARS_UFO_MODEL = 'runware:400@4';
export const MARS_UFO_SIZE: readonly [number, number] = [1024, 1024];
export const MARS_UFO_STORED: readonly [number, number] = [512, 512];
export const MARS_UFO_TRIES = 2;
export const MARS_UFO_KEY = 'look.ufo';

/** a member's UFO for a look: random among the sixteen, fixed per member and look */
export function ufoOfLook(userId: string, look: string | null | undefined, catalog: readonly string[] = MARS_UFO_CATALOG): string {
  return catalog[stableHash(`ufo|${userId}|${look ?? ''}`) % catalog.length];
}

export interface MarsUfoRecord {
  /** the look (avatar URL) it was painted for */
  of: string;
  /** the catalog UFO */
  ufo: string;
  /** their painted UFO with them on it (cut out, alpha); missing until painted, or when every try failed */
  url?: string;
  tries?: number;
  failed?: boolean;
}

export function marsUfoRecordOf(json: Record<string, unknown> | null | undefined): MarsUfoRecord | null {
  const raw = json?.[MARS_UFO_KEY];
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const r = JSON.parse(raw) as MarsUfoRecord;
    return r && typeof r.of === 'string' && typeof r.ufo === 'string' ? r : null;
  } catch {
    return null;
  }
}

/** whether a look's UFO is still to paint */
export function marsUfoToMake(r: MarsUfoRecord | null, look: string): boolean {
  const same = r && r.of === look ? r : null;
  return !same?.url && !same?.failed && (same?.tries ?? 0) < MARS_UFO_TRIES;
}

export interface MarsUfoView {
  ufo: string;
  url: string | null;
}

/** the view of a member's UFO for the look worn now: the catalog UFO, and their painted one when there is one */
export function marsUfoViewOf(userId: string, look: string | null | undefined, json: Record<string, unknown> | null | undefined): MarsUfoView {
  const ufo = ufoOfLook(userId, look);
  const r = marsUfoRecordOf(json);
  return { ufo, url: r && look && r.of === look && r.ufo === ufo ? (r.url ?? null) : null };
}

/** the painted theater rooms (public/planets/mars-room/room-NN.webp); filled when the rooms are kept */
export const MARS_ROOMS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18'] as const;

/** a person's theater room: random among the kept rooms, fixed per person */
export function roomOfPerson(personId: string, rooms: readonly string[] = MARS_ROOMS): string {
  return rooms[stableHash(`room|${personId}`) % rooms.length];
}
