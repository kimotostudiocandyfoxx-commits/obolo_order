import type { HomePlanet, HomeWork } from '@obolo/shared';
import { castAsset, castOfWork } from '../planetTemplate/castWorks';
import { isAudioUrl } from '../planetTemplate/five';

/**
 * Client 2026-12-04: Venus (radio), Neptune (games) and Pluto (books) work like the Mars theater — a work tapped on the
 * home shows itself as before (it does not start there), with 〔<place>へ行く〕 and 〔とじる〕 under it. The first sends
 * you on a short trip in the planet's own way into THAT maker's own place, where the work is enjoyed full screen:
 * Venus 「〇〇のラジオ局」 (up the glowing tower into the on-air booth), Neptune 「〇〇のゲームセンター」 (down through the
 * sea into the shell-house arcade), Pluto 「〇〇の図書館」 (the snow, the crystal door opening into the quiet library).
 * Everyone has one of each, also opened from their profile (one's own: マイラジオ局 / マイゲームセンター / マイ図書館).
 */
export const PLACE_PLANETS = ['venus', 'neptune', 'pluto', 'jupiter', 'uranus'] as const;
export type PlacePlanet = (typeof PLACE_PLANETS)[number];
export const isPlacePlanet = (p: HomePlanet | string): p is PlacePlanet => (PLACE_PLANETS as readonly string[]).includes(p);

/** client 2026-12-06 (step 3): Jupiter's atelier (art) and Uranus's shop (goods) join the three */
export type PlaceKind = 'radio' | 'game' | 'book' | 'art' | 'goods';
export interface PlaceDef {
  kind: PlaceKind;
  /** 「〇〇の<place>」 */
  place: string;
  /** the button under the work on the home */
  go: string;
  /** one's own, on one's profile */
  mine: string;
  /** the place's own picture (portrait 9:16, a calm middle) */
  bg: string;
  /** the trip in: up the tower / down through the sea / through the crystal door */
  trip: 'tower' | 'dive' | 'door';
  /** the trip's own picture (Pluto's crystal door), if any */
  tripPic?: string;
  /**
   * how loud the story's / the planet's music stays inside (lib/planetTemplate/sfx holdMusic): silent under a radio show
   * and a game (their own sound — a game's frame cannot be heard by the page), only lowered in the library
   */
  music: number;
  /** the sign's glow */
  glow: string;
}

export const PLACES: Record<PlacePlanet, PlaceDef> = {
  venus: { kind: 'radio', place: 'ラジオ局', go: 'ラジオ局へ行く', mine: 'マイラジオ局', bg: '/places/venus-radio.webp', trip: 'tower', music: 0, glow: '#ffb35c' },
  neptune: { kind: 'game', place: 'ゲームセンター', go: 'ゲームセンターへ行く', mine: 'マイゲームセンター', bg: '/places/neptune-arcade.webp', trip: 'dive', music: 0, glow: '#5ff0ff' },
  pluto: { kind: 'book', place: '図書館', go: '図書館へ行く', mine: 'マイ図書館', bg: '/places/pluto-library.webp', trip: 'door', tripPic: '/places/pluto-door.webp', music: 0.5, glow: '#9fd8ff' },
  // client 2026-12-06 (step 3: Jupiter and Uranus as good as Mars): the maker's atelier / shop, in through the shared warp
  // (the tree / the shop door); its picture is the maker's own room (lib/player/planetRooms), the sky one until it is known
  jupiter: { kind: 'art', place: 'アトリエ', go: 'アトリエへ行く', mine: 'マイアトリエ', bg: '/planets/rooms/jupiter/c-sky.webp', trip: 'door', music: 0.5, glow: '#ffd27a' },
  uranus: { kind: 'goods', place: 'ショップ', go: 'ショップへ行く', mine: 'マイショップ', bg: '/planets/rooms/uranus/a-sky.webp', trip: 'door', music: 0.5, glow: '#4fe0ff' },
};

/** 「〇〇のラジオ局」 */
export const placeName = (maker: string, planet: PlacePlanet) => `${maker}の${PLACES[planet].place}`;
/** the profile's button: one's own 「マイ…」, else 「〇〇の…」 */
export const placeLabel = (planet: PlacePlanet, name: string, mine: boolean) => (mine ? PLACES[planet].mine : placeName(name, planet));

/** what a place shows: the work tapped first, then that person's other works on that planet, each once */
export function placeList(first: HomeWork | null, others: readonly HomeWork[]): HomeWork[] {
  const out: HomeWork[] = first ? [first] : [];
  for (const w of others) if (!out.some((x) => x.id === w.id)) out.push(w);
  return out;
}

/** the trip is long the first time on each planet, short after (remembered on this device when it can be) */
export const TRIP_MS = { first: 1000, again: 400 } as const;
const seen = new Set<string>();
const tripKey = (p: PlacePlanet) => `obolo.placeTrip.${p}`;
export function tripMs(p: PlacePlanet): number {
  if (!seen.has(p)) {
    try {
      if (window.localStorage.getItem(tripKey(p))) seen.add(p);
    } catch {
      // no storage: this visit only
    }
  }
  return seen.has(p) ? TRIP_MS.again : TRIP_MS.first;
}
export function markTripSeen(p: PlacePlanet): void {
  seen.add(p);
  try {
    window.localStorage.setItem(tripKey(p), '1');
  } catch {
    // no storage: this visit only
  }
}
/** for the tests */
export function forgetTrips(): void {
  seen.clear();
}

/** a radio show in the booth: its sound (the show in its maker's voice), its picture and its title */
export interface RadioSource {
  audio: string | null;
  pic: string | null;
  title: string;
}
export function radioOf(w: HomeWork): RadioSource {
  const cast = castOfWork(w)?.cast;
  const pic = w.thumbUrl || null;
  const title = w.title || w.text || '';
  if (cast) return { audio: w.url && isAudioUrl(w.url) ? w.url : castAsset(cast.key, 'radiov.mp3'), pic, title: cast.radio || title };
  return { audio: w.url && isAudioUrl(w.url) ? w.url : null, pic, title };
}

/** a book in the library: its pages (a picture and the words of each) and its title */
export interface BookPage {
  pic: string | null;
  text: string;
  /** a cast member reads their own book aloud, page by page */
  voice: string | null;
}
export interface BookSource {
  title: string;
  pages: BookPage[];
}
/** about this many characters to a page of a member's book (split at line ends, then at 。) */
export const BOOK_PAGE_CHARS = 140;
export function bookOf(w: HomeWork): BookSource {
  const cast = castOfWork(w)?.cast;
  if (cast)
    return {
      title: cast.book || w.title || '',
      pages: cast.pages.map((text, i) => ({ pic: castAsset(cast.key, `book-${i + 1}.webp`), text, voice: castAsset(cast.key, `page${i + 1}.mp3`) })),
    };
  const title = w.title || '';
  const chunks = bookPages(w.text ?? '', BOOK_PAGE_CHARS);
  const pages: BookPage[] = chunks.map((text, i) => ({ pic: i === 0 ? w.thumbUrl || null : null, text, voice: null }));
  if (!pages.length) pages.push({ pic: w.thumbUrl || null, text: '', voice: null });
  return { title, pages };
}
/** a member's text in pages of about `max` characters: whole lines kept together, a long line cut after 。！？ */
export function bookPages(text: string, max: number): string[] {
  const parts: string[] = [];
  for (const line of text.split(/\n+/).map((l) => l.trim()).filter(Boolean)) {
    if (line.length <= max) parts.push(line);
    else {
      let rest = line;
      while (rest.length > max) {
        const cut = Math.max(rest.lastIndexOf('。', max), rest.lastIndexOf('！', max), rest.lastIndexOf('？', max));
        const at = cut > max * 0.4 ? cut + 1 : max;
        parts.push(rest.slice(0, at));
        rest = rest.slice(at);
      }
      if (rest) parts.push(rest);
    }
  }
  const pages: string[] = [];
  for (const p of parts) {
    const last = pages.at(-1);
    if (last !== undefined && last.length + 1 + p.length <= max) pages[pages.length - 1] = `${last}\n${p}`;
    else pages.push(p);
  }
  return pages;
}
