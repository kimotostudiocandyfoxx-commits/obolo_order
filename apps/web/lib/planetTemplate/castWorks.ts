import { JOURNEY_LAST_DAY, PLANET_HOMES, type HomePlanet, type HomeRel, type HomeWork, type PlanetHomeView, type PlanetSongView } from '@obolo/shared';
import data from './castWorks.json';
import saturnMore from './castSaturnMore.json';
import songsMore from './castSongsMore.json';
import { dachiOf, KIMORIN, MIKIE, oshiOn, ROSTER_FIRST_DAY, ROSTER_LAST_DAY, type RosterPerson } from './roster';
import { MIKIE_DRILL_MV } from '../onboarding/lap2/mars';
import { kimorinName, KIMORIN_STAR_DAY } from '../story/kimorinStar';

/**
 * The works of the homes' cast on all eight planets (story M-R344, handoff planets-08 chapters 3 and 6): the seven
 * Sushimon, the eleven residents and KIMORIN⭐︎ each have ONE work per planet — a Saturn line in their own voice, a
 * Jupiter art whose title they read, a Mercury song with its lyrics, a Mars MV, a Venus radio show, a Uranus goods
 * item they announce, a Pluto picture book they read page by page and a Neptune tap game. Nothing here is a sample:
 * the words are the story team's (castWorks.json — copied by scripts/planet-home/cast-works.py, never reworded) and
 * the sound and pictures are theirs (public/planets/cast/<key>/, the M-R344 voices).
 *
 * The cast are characters, not members: their works are not rows of any store. A home shows them as HomeWork items
 * (`demo`: no 〔推す〕〔外す〕〔通報〕, nothing is asked of the API) whose id says whose and where: `cast-<key>-<planet>`.
 * MIKIE⭐︎DRILL's works came with the story's f66e3a1e (res.json `mikie`). M-R407 (client 2026-12-04): she is a ダチ from
 * day 2 (D03-S008), alongside KIMORIN⭐︎ — no longer one of the oshi, nor a ダチ only once an Obolo Order (M-R342 / M-R351);
 * her Mars work is still 『MIKIE⭐︎ドリル』 (MIKIE_DRILL_MV), a ダチ's work. Mars's resident is MISAKO⭐︎ (no works yet).
 */
export type CastGameKind = 'wobble' | 'puff' | 'jump' | 'spin' | 'ink' | 'scatter' | 'snap';
export interface CastWorks {
  key: string;
  group: 'sushimon' | 'resident' | 'dachi';
  name: string;
  /** Saturn: the line blown in */
  saturn: string;
  /** Jupiter: the art's title */
  art: string;
  /** Mercury / Mars: the song's title, and its words with the second each starts on */
  song: string;
  lyrics: [number, string][];
  genre: string | null;
  bpm: number | null;
  /** Venus: the show's title */
  radio: string;
  /** Uranus: the goods' name */
  goods: string;
  /** Pluto: the picture book's title and its pages (6 for a Sushimon, 3 for the others) */
  book: string;
  pages: string[];
  /** Neptune: the game's name and what a tap does */
  game: string;
  gameKind: CastGameKind;
  /** the Sushimon have a jacket, a radio picture and a looping MV of their own; the others use their Jupiter art */
  hasJacket: boolean;
  hasRadioPic: boolean;
  hasMv: boolean;
  /** Neptune: a flat anime picture of their own to tap (the Sushimon, cut from their reference picture); else their chibi */
  hasGamePic?: boolean;
  /** Neptune (client 2026-12-06): a painted game cover of their own (cover.webp) — the arcade's attract screen and games row */
  hasGameCover?: boolean;
}

export const CAST_WORKS: readonly CastWorks[] = data as CastWorks[];
const BY_KEY = new Map(CAST_WORKS.map((c) => [c.key, c]));
const BY_NAME = new Map(CAST_WORKS.map((c) => [c.name, c]));

export const castByKey = (key: string): CastWorks | undefined => BY_KEY.get(key);
/** the cast member of this name who has works */
export const castByName = (name: string): CastWorks | undefined => BY_NAME.get(name);

/** a file of a cast member's works (public/planets/cast/<key>/) */
export const castAsset = (key: string, file: string) => `/planets/cast/${key}/${file}`;

// client 2026-12-01: a Sushimon's further Saturn lines end in -<n> (castSaturnId)
const ID = /^cast-([a-z]+)-([a-z]+)(?:-[2-9])?$/;
export const castAuthorId = (key: string) => `cast-${key}`;
export const castWorkId = (key: string, planet: HomePlanet) => `cast-${key}-${planet}`;
/** is this person one of the cast (never asked of the API) */
export const isCastPerson = (id: string | null | undefined): boolean => !!id && id.startsWith('cast-') && BY_KEY.has(id.slice(5));

/** whose work this is, when it is one of the cast's */
export function castOfWork(w: Pick<HomeWork, 'id'> | null | undefined): { cast: CastWorks; planet: HomePlanet } | null {
  const m = ID.exec(w?.id ?? '');
  const cast = m ? BY_KEY.get(m[1]) : undefined;
  return cast && m && m[2] in PLANET_HOMES ? { cast, planet: m[2] as HomePlanet } : null;
}

/** the picture a cast member's work shows on `planet` */
/** client 2026-12-07: a resident's Uranus goods cut out of its photo (transparent), to turn on the shop's pedestal */
export const castGoodsCut = (c: CastWorks): string => castAsset(c.key, 'goods-cut.webp');

export function castPicture(c: CastWorks, planet: HomePlanet): string | null {
  switch (planet) {
    case 'saturn':
      return null;
    case 'mercury':
      return castAsset(c.key, c.hasJacket ? 'jacket.webp' : 'art.webp');
    case 'venus':
      return castAsset(c.key, c.hasRadioPic ? 'radio.webp' : 'art.webp');
    case 'uranus':
      return castAsset(c.key, 'goods.webp');
    case 'pluto':
      return castAsset(c.key, 'book-1.webp');
    case 'neptune':
      return castGameCover(c);
    default:
      return castAsset(c.key, 'art.webp');
  }
}
/**
 * Neptune: who is tapped in the game. The seven Sushimon: their flat anime picture cut from the reference picture
 * (story 2026-11-28: never the 3D jumping chibi). The residents and KIMORIN⭐︎: their chibi (handoff 08 §6).
 */
export const castGamePicture = (c: CastWorks) => (c.hasGamePic ? castAsset(c.key, 'game.webp') : `/planets/sample/chibi-${c.key}.webp`);
/** Neptune's work picture (client 2026-12-06): the painted cover when there is one; else the picture tapped in the game */
export const castGameCover = (c: CastWorks) => (c.hasGameCover ? castAsset(c.key, 'cover.webp') : castGamePicture(c));

/** the voice that starts with the tap (handoff 08 §3: 「声は、タップの瞬間に鳴らす」): Jupiter the title, Uranus the goods' line, Pluto the book's title, Neptune the game's name */
export function castTapVoice(c: CastWorks, planet: HomePlanet): string | null {
  if (planet === 'jupiter') return castAsset(c.key, 'dadv.mp3');
  if (planet === 'uranus') return castAsset(c.key, 'goodsv.mp3');
  if (planet === 'pluto') return castAsset(c.key, 'bookv.mp3');
  if (planet === 'neptune') return castAsset(c.key, 'gamev.mp3');
  return null;
}

/** a cast member's figure on `planet` (the story team's art, scripts/planet-home/roster-figures.py) */
const figureOf = (planet: HomePlanet, pic: string) => `/planets/sample/fig-${planet}-${pic}.webp`;

/**
 * M-R395 (client 2026-12-02, D04-S003): a cast member's first Saturn line as the script now has it, over the story team's
 * copied one (castWorks.json is never reworded) — いかチョロ's kororin says 「連帯保証人を探しています。」. Its voice was made
 * by the Story voices run of design/story-voices-round40-saturn.json and copied here as cast/ika/saturn-r395.mp3 — in his
 * made again in his deep, dandy voice (M-R395, Gemini Charon) by round43, as are his further lines (saturn-2…6).
 */
export const CAST_SATURN_FIRST: Readonly<Record<string, { text: string; voice: string | null }>> = {
  ika: { text: '連帯保証人を探しています。', voice: 'saturn-r395.mp3' },
};

/** one cast member's work on `planet`, as a home shows it */
export function castWork(planet: HomePlanet, c: CastWorks, rel: HomeRel, flownAt: string): HomeWork {
  const kind = PLANET_HOMES[planet].store ?? 'saturn_post';
  const fig = figureOf(planet, c.key);
  const author: HomeWork['author'] = planet === 'saturn' ? { id: castAuthorId(c.key), name: c.name, pic: null, figure: `/planets/sample/mini-${c.key}.webp`, ball: fig } : { id: castAuthorId(c.key), name: c.name, pic: null, figure: fig };
  const base = { id: castWorkId(c.key, planet), kind, author, rel, flownAt, demo: true, thumbUrl: castPicture(c, planet) } as const;
  switch (planet) {
    case 'saturn': {
      // M-R395: a first line the script set over the copied one (its own voice file, or words only until it is made)
      const set = CAST_SATURN_FIRST[c.key];
      if (set) return { ...base, text: set.text, url: set.voice ? castAsset(c.key, set.voice) : null };
      return { ...base, text: c.saturn, url: castAsset(c.key, 'saturn.mp3') };
    }
    case 'jupiter':
      return { ...base, text: '', title: c.art, url: castAsset(c.key, 'art.webp') };
    case 'mercury':
      return { ...base, text: '', title: c.song, url: castAsset(c.key, 'song.mp3') };
    case 'mars':
      // M-R351: MIKIE⭐︎DRILL's is her MV 『MIKIE⭐︎ドリル（feat. KIMORIN⭐︎）』 (the song over her poster until the video is made)
      if (c.key === MIKIE.pic) return { ...base, text: '', title: MIKIE_DRILL_MV.title, url: MIKIE_DRILL_MV.video ?? MIKIE_DRILL_MV.src, thumbUrl: MIKIE_DRILL_MV.poster };
      // the Sushimon's MV loops without sound under their song; the others' is their art moving slowly under the song
      return { ...base, text: '', title: c.song, url: castAsset(c.key, 'song.mp3') };
    case 'venus':
      return { ...base, text: '', title: c.radio, url: castAsset(c.key, 'radiov.mp3') };
    case 'uranus':
      return { ...base, text: '', title: c.goods, url: null };
    case 'pluto':
      return { ...base, text: c.pages[0] ?? '', title: c.book, url: null };
    case 'neptune':
      return { ...base, text: '', title: c.game, url: null };
  }
}

/**
 * Client 2026-12-01: the Sushimon's further Saturn lines — about five more each, so a popped kororin is always followed by
 * one not heard yet (castSaturnMore.json; their voices made by the Story voices workflow in each Sushimon's own Fish
 * voice, design/story-voices-saturn-sushimon.json, and kept as public/planets/cast/<key>/saturn-<n>.mp3, n = 2…).
 * The first line stays the story team's own (castWorks.json `saturn`, saturn.mp3).
 */
export const CAST_SATURN_MORE: Readonly<Record<string, readonly string[]>> = saturnMore;
/**
 * The Sushimon whose further lines have their voice files. A key not listed: its lines are shown as words only (a
 * placeholder until the voices are made — url null, the bubble stays as long as a voiced line would).
 */
// M-R396 (client 2026-12-02): the takoyaki siblings' tips, in their own voices (round43)
export const CAST_SATURN_MORE_VOICED: ReadonlySet<string> = new Set<string>(['sapon', 'gari', 'ebi', 'uni', 'ika', 'shari', 'kani', 'sister', 'brother']);
/** the id of a cast member's n-th Saturn line (n ≥ 2; the first is castWorkId(key, 'saturn')) */
export const castSaturnId = (key: string, n: number) => `${castWorkId(key, 'saturn')}-${n}`;

/** all of a cast member's Saturn lines, newest first: the first (their own) and then the further ones, a second apart */
export function castSaturnWorks(c: CastWorks, rel: HomeRel, flownAt: string): HomeWork[] {
  const first = castWork('saturn', c, rel, flownAt);
  const t = Date.parse(flownAt) || 0;
  const voiced = CAST_SATURN_MORE_VOICED.has(c.key);
  const more = (CAST_SATURN_MORE[c.key] ?? []).map(
    (text, i): HomeWork => ({ ...first, id: castSaturnId(c.key, i + 2), text, url: voiced ? castAsset(c.key, `saturn-${i + 2}.mp3`) : null, flownAt: new Date(t - (i + 1) * 1000).toISOString() }),
  );
  return [first, ...more];
}

/** the cast work an id names, as a home shows it (a further Saturn line by its number too); null when none */
export function castWorkById(id: string, rel: HomeRel, flownAt: string): HomeWork | null {
  const m = castOfWork({ id });
  if (!m) return null;
  if (m.planet === 'saturn') return castSaturnWorks(m.cast, rel, flownAt).find((w) => w.id === id) ?? null;
  if (m.planet === 'mercury') return castMercuryWorks(m.cast, rel, flownAt).find((w) => w.id === id) ?? null;
  return castWork(m.planet, m.cast, rel, flownAt);
}

/**
 * Client 2026-12-05: the cast's further Mercury songs — 2 more each, songs they would make (design/cast-songs-more.json,
 * sung on ACE-Step by scripts/planet-home/cast-songs.py, jackets by the UI art run; exported by cast-songs-export.py to
 * castSongsMore.json and public/planets/cast/<key>/song-<n>.mp3, jacket-<n>.webp, n = 2, 3). Their words are timed evenly
 * (no alignment); the [Chorus] lines are lit as the chorus. The first song stays the story team's own.
 */
export interface CastSongMore {
  n: number;
  title: string;
  lyrics: [number, string][];
  chorus: number[];
  jacket: boolean;
  /** client 2026-12-05: the line times come from the music service's alignment (else spread evenly) */
  timed?: boolean;
  /** client 2026-12-05: the title read in the character's own story voice (public/planets/cast/<key>/stitle-<n>.mp3) */
  titleVoice?: boolean;
}
export const CAST_SONGS_MORE: Readonly<Record<string, readonly CastSongMore[]>> = songsMore as unknown as Record<string, CastSongMore[]>;
/** the id of a cast member's n-th Mercury song (n ≥ 2; the first is castWorkId(key, 'mercury')) */
export const castSongId = (key: string, n: number) => `${castWorkId(key, 'mercury')}-${n}`;
const songNo = (id: string): number => Number(/-(\d)$/.exec(id)?.[1] ?? 1);

/** all of a cast member's Mercury songs, newest first: their own first song, then the further ones a second apart */
export function castMercuryWorks(c: CastWorks, rel: HomeRel, flownAt: string): HomeWork[] {
  const first = castWork('mercury', c, rel, flownAt);
  const t = Date.parse(flownAt) || 0;
  const more = (CAST_SONGS_MORE[c.key] ?? []).map(
    (s, i): HomeWork => ({ ...first, id: castSongId(c.key, s.n), title: s.title, url: castAsset(c.key, `song-${s.n}.mp3`), thumbUrl: s.jacket ? castAsset(c.key, `jacket-${s.n}.webp`) : first.thumbUrl, flownAt: new Date(t - (i + 1) * 1000).toISOString() }),
  );
  return [first, ...more];
}

/** Mars: the looping film under the song (the Sushimon only) */
export const castMv = (c: CastWorks): string | null => (c.hasMv ? castAsset(c.key, 'mv.mp4') : null);

/** Mercury: a cast member's song the Mercury way — the sound, the jacket, the title in their voice, the words in time */
export function castSong(w: Pick<HomeWork, 'id'>): PlanetSongView | null {
  const m = castOfWork(w);
  if (!m) return null;
  const c = m.cast;
  const n = m.planet === 'mercury' ? songNo(w.id) : 1;
  const more = n > 1 ? CAST_SONGS_MORE[c.key]?.find((s) => s.n === n) : undefined;
  if (more) {
    const chorus = new Set(more.chorus);
    const lyrics = more.lyrics.map(([t, text], i) => ({ t, end: more.lyrics[i + 1]?.[0] ?? t + 6, text, ...(chorus.has(i) ? { chorus: true } : {}) }));
    return { kind: 'planet_post', id: w.id, title: more.title, url: castAsset(c.key, `song-${n}.mp3`), art: more.jacket ? castAsset(c.key, `jacket-${n}.webp`) : castPicture(c, 'mercury'), seconds: null, titleVoice: more.titleVoice ? castAsset(c.key, `stitle-${n}.mp3`) : null, lyrics };
  }
  // the cast's songs keep no sections: a line sung 3 times or more is taken as the chorus (Mercury's player lights it up)
  const times = new Map<string, number>();
  for (const [, text] of c.lyrics) times.set(text, (times.get(text) ?? 0) + 1);
  const lyrics = c.lyrics.map(([t, text], i) => ({ t, end: c.lyrics[i + 1]?.[0], text, ...((times.get(text) ?? 0) >= 3 ? { chorus: true } : {}) }));
  return { kind: 'planet_post', id: w.id, title: c.song, url: castAsset(c.key, 'song.mp3'), art: castPicture(c, 'mercury'), seconds: null, titleVoice: castAsset(c.key, 'stitle.mp3'), lyrics };
}

// --- who comes ---------------------------------------------------------------------------------------------------

export interface CastDay {
  /** the first journey's day whose roster comes (3–10; ≥ 10: all eighteen; < 3: nobody) */
  day: number;
  /** an Obolo Order (M-R407: nothing depends on it any more — MIKIE⭐︎DRILL is a ダチ from day 2) */
  ordered: boolean;
}

/**
 * M-R342 / M-R343: is this member an Obolo Order — joined once (`orderedAt`), as the server's MIKIE ダチ thread rule reads
 * it (dachi-voice.service mikieThreadShown: `!!u.orderedAt`). A lapsed subscription keeps her a ダチ; nobody: no.
 */
export const isOrderedMember = (me: { orderedAt?: string | null } | null | undefined): boolean => !!me?.orderedAt;


/**
 * The day of the roster a member is on (M-R341): the residents of every planet whose day they have FINISHED — the
 * day they are playing counts once it is done (`journeyCompletedAt`). After the journey (day 11 on): everyone.
 * KIMORIN⭐︎ is met on day 2 (the Moon); from the first planet day he comes as the ダチ.
 */
export function rosterDayOfMember(me: { journeyDay: number; journeyCompletedAt: string | null } | null | undefined): number {
  if (!me) return 0;
  if (me.journeyDay > JOURNEY_LAST_DAY) return ROSTER_LAST_DAY;
  return me.journeyCompletedAt ? me.journeyDay : me.journeyDay - 1;
}

/** the cast who come to a member's real home: the roster day they reached and whether they are an Obolo Order */
export function castDayOfMember(me: { journeyDay: number; journeyCompletedAt: string | null; orderedAt?: string | null }): CastDay {
  return { day: rosterDayOfMember(me), ordered: isOrderedMember(me) };
}

/** the cast who come on that day, in the order they come around: the ダチ first, then the day's oshi (roster.ts) */
export function castOn(o: CastDay): { person: RosterPerson; rel: HomeRel; cast: CastWorks }[] {
  if (o.day < ROSTER_FIRST_DAY) return [];
  const dachi = dachiOf(o.ordered).map((p) => ({ person: p, rel: 'dachi' as HomeRel }));
  // M-R407: the ダチ are KIMORIN⭐︎ and MIKIE⭐︎DRILL (MISAKO⭐︎ joins the oshi once her art is made)
  const oshi = oshiOn(o.day, o.ordered).map((p) => ({ person: p, rel: 'oshi' as HomeRel }));
  return [...dachi, ...oshi].flatMap((x) => {
    const cast = BY_KEY.get(x.person.pic);
    return cast ? [{ ...x, cast }] : [];
  });
}

/** the cast's works on `planet` that day, newest first from `before` (one minute apart, in the order they come around; Saturn: all their lines) */
export function castAround(planet: HomePlanet, o: CastDay, before = Date.now()): HomeWork[] {
  return castOn(o).flatMap((x, i) => {
    const at = new Date(before - (i + 1) * 60_000).toISOString();
    // Saturn: every line of theirs (client 2026-12-01 — the Sushimon have several), the rest one work each
    // Mercury (client 2026-12-05): their further songs too
    const ws = planet === 'saturn' ? castSaturnWorks(x.cast, x.rel, at) : planet === 'mercury' ? castMercuryWorks(x.cast, x.rel, at) : [castWork(planet, x.cast, x.rel, at)];
    return ws.map((w) => withKimorinName(w, o.day));
  });
}

/**
 * M-R351: KIMORIN's name tag reads 「KIMORIN」 until his star (day 6, MIKIE⭐︎DRILL names him): on a roster day before it
 * (days 3–5 finished) his work carries the plain name.
 */
export function withKimorinName(w: HomeWork, rosterDay: number): HomeWork {
  if (w.author.id !== castAuthorId(KIMORIN.pic) || rosterDay >= KIMORIN_STAR_DAY) return w;
  return { ...w, author: { ...w.author, name: kimorinName(false) } };
}

/**
 * A member's real feed with the cast in it (the live planet routes, the switch on): the real ダチ・推し keep their
 * place — their works first, as they were — and the cast come after them (their works dated just before the oldest
 * real one, so the order on screen is: real people, KIMORIN⭐︎ (and MIKIE⭐︎DRILL for an Obolo Order), the day's oshi). A member a cast member shares a name
 * with is left alone (ids differ). The far scenery (real strangers) is untouched.
 */
export function withCast(view: PlanetHomeView, o: CastDay, now = Date.now()): PlanetHomeView {
  const oldest = view.around.reduce((t, w) => Math.min(t, Date.parse(w.flownAt) || t), now);
  const cast = castAround(view.planet, o, oldest);
  return cast.length ? { ...view, live: true, around: [...view.around, ...cast] } : view;
}

/** the names of the cast who have works (for the tests and the inventory) */
export const CAST_WITH_WORKS: ReadonlySet<string> = new Set(CAST_WORKS.map((c) => c.name));
/** in the roster but without works yet */
export const CAST_WITHOUT_WORKS: readonly string[] = [KIMORIN, MIKIE].map((p) => p.name).filter((n) => !BY_NAME.has(n));

/**
 * ▶ (story 2026-11-28): a cast member's picture book is read to its last page — then it closes, flies away, and the next
 * work comes. No 5.2 s cut for a book; every other work keeps the planet's own time.
 */
export const castReadsToEnd = (w: Pick<HomeWork, 'id'> | null | undefined): boolean => castOfWork(w)?.planet === 'pluto';
