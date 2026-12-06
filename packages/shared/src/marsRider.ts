// no import of the price / look modules (manaPrice reads MARS_RIDER_MODEL: no cycle)
import { GACHA_PALETTE } from './lookGachaData';
import { stableHash } from './mercuryShip';

/**
 * Client 2026-12-06 (火星を GPT-Image-2.5 Sunburst で一から): every person on the Mars home is a RIDER — drawn near-realistic
 * (their own look and outfit, never the chibi) standing on a thin semi-transparent circular disc that glows in their
 * member colour, seen from below like the home's low camera. Per member and look ONE picture is painted on GPT-Image-2.5
 * Sunburst (medium) with their look's standee as reference (MARS_RIDER_PROMPT in @obolo/ai), cut by the background-removal
 * model with the disc's glowing rim kept from the painting, and checked (one person, on the disc, the same person) — one
 * repaint, then given up: the app shows an empty glowing disc of their colour. It replaces the phase-2 UFOs (16 Seedream
 * UFOs + the klein repaint, retired). Residents, KIMORIN⭐︎, MIKIE⭐︎ and MISAKO⭐︎ were painted once the same way
 * (design/cast/mars4, public/planets/mars-rider/cast-*.webp).
 *
 * The member colour is the favourite colour picked on day 2 (`d2.f_d03_colour`, one of the 10 GACHA_PALETTE colours); for
 * おまかせ (or none) the colour nearest their look's main hue, measured when the rider is painted and kept in the record.
 *
 * Their theater room (= Mercury's island): one of the 8 room designs (random, fixed per person) painted in their colour.
 */
export const MARS_RIDER_MODEL = 'openai:gpt-image@2.5-sunburst';
export const MARS_RIDER_SIZE: readonly [number, number] = [1024, 1536];
/** kept at 2:3 (the home shows a rider at about 120 px wide on a phone, the room a little larger) */
export const MARS_RIDER_STORED: readonly [number, number] = [512, 768];
export const MARS_RIDER_TRIES = 2;
export const MARS_RIDER_KEY = 'look.rider';

/** the 10 member colours (the day-2 palette without おまかせ) */
export const MARS_COLOURS = GACHA_PALETTE.filter((c) => c.hex).map((c) => c.id) as readonly string[];
const hexOf = (id: string) => GACHA_PALETTE.find((c) => c.id === id)?.hex ?? null;
/** the colour's hex (for the empty disc and the glow) */
export const marsColourHex = (id: string): string => hexOf(id) ?? '#E03A45';

/** a hex colour's hue (0..360) */
const hueOfHex = (hex: string): number => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => x / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
const hueGap = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/** the member colour nearest a hue / saturation / lightness (black for a dark look, white for a pale grey one) */
export function marsColourOfHsl(h: number, s: number, l: number): string {
  if (l < 0.2) return 'black';
  if (s < 0.14) return l > 0.6 ? 'white' : 'black';
  let best = 'red';
  let gap = Infinity;
  for (const id of MARS_COLOURS) {
    if (id === 'white' || id === 'black') continue;
    const g = hueGap(h, hueOfHex(hexOf(id)!));
    if (g < gap) {
      gap = g;
      best = id;
    }
  }
  return best;
}

/** a member's colour: their day-2 pick; else (おまかせ / none) the one measured from their look; else a stable hash */
export function marsColourOf(o: { colour?: string | null; measured?: string | null; id: string }): string {
  if (o.colour && MARS_COLOURS.includes(o.colour)) return o.colour;
  if (o.measured && MARS_COLOURS.includes(o.measured)) return o.measured;
  return MARS_COLOURS[stableHash(`colour|${o.id}`) % MARS_COLOURS.length];
}

export interface MarsRiderRecord {
  /** the look (avatar URL) it was painted for */
  of: string;
  /** the glow colour it was painted in (a MARS_COLOURS id) */
  colour: string;
  /** their rider (cut out, alpha); missing until painted, or when every try failed */
  url?: string;
  tries?: number;
  failed?: boolean;
}

export function marsRiderRecordOf(json: Record<string, unknown> | null | undefined): MarsRiderRecord | null {
  const raw = json?.[MARS_RIDER_KEY];
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const r = JSON.parse(raw) as MarsRiderRecord;
    return r && typeof r.of === 'string' && typeof r.colour === 'string' ? r : null;
  } catch {
    return null;
  }
}

/** whether a look's rider is still to paint (a new look, or a new day-2 colour, paints again) */
export function marsRiderToMake(r: MarsRiderRecord | null, look: string, colour?: string | null): boolean {
  const same = r && r.of === look && (!colour || r.colour === colour) ? r : null;
  return !same?.url && !same?.failed && (same?.tries ?? 0) < MARS_RIDER_TRIES;
}

export interface MarsRiderView {
  /** the glow colour (a MARS_COLOURS id) */
  colour: string;
  /** their painted rider; null: an empty glowing disc of the colour */
  url: string | null;
}

/** the view of a member's rider for the look worn now: their colour, and their painted rider when there is one */
export function marsRiderViewOf(userId: string, look: string | null | undefined, json: Record<string, unknown> | null | undefined, day2?: string | null): MarsRiderView {
  const r = marsRiderRecordOf(json);
  const mine = r && look && r.of === look ? r : null;
  const colour = marsColourOf({ colour: day2, measured: r?.colour, id: userId });
  return { colour, url: mine && mine.colour === colour ? (mine.url ?? null) : null };
}

/** the 8 theater room designs (design/cast/mars4 room-<design>-<colour>, public/planets/mars-room) */
export const MARS_ROOM_DESIGNS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

/** a person's theater room: their colour, in one of the designs at random (fixed per person) */
export function roomOfPerson(personId: string, colour: string, designs: readonly string[] = MARS_ROOM_DESIGNS): string {
  const c = MARS_COLOURS.includes(colour) ? colour : marsColourOf({ id: personId });
  return `${designs[stableHash(`room|${personId}`) % designs.length]}-${c}`;
}
