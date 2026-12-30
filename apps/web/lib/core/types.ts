/**
 * The core's JSON as the web reads it (the shapes of @obolo/core-types: PlazaDto, WorkDto, MediaDto, the error body). Declared here by
 * hand so the web does not depend on a new workspace package; the contract run in apps/core (test/webAdapter.contract.test.ts) feeds the
 * adapter the real server's answers and fails if these drift. No runtime code.
 */
export type CorePlanet = 'jupiter' | 'mercury';
export type CoreOshi = { categoryId: string; word: string };
export type CoreRing = { id: string; name: string; order: number; workIds: string[] };
export type CorePlaza = {
  userId: string;
  planet: string;
  displayName: string;
  memberColor: string | null;
  worksCount: number;
  stage: number;
  oshi: CoreOshi[];
  online: boolean;
  /** the owner's ダチのみ switch as it really applies */
  friendsOnly: boolean;
  relation: 'self' | 'dachi' | 'guest';
  /** a stranger meets a ダチのみ plaza (list shell): nothing inside is revealed */
  gated: boolean;
  rings: CoreRing[];
  form: Record<string, unknown> | null;
  version: number;
};
type Highlight = { start: number; len: number; clip?: string };
export type CoreMedia =
  | { t: 'art'; src: string }
  | { t: 'voice'; src: string; sec: number; text?: string; photo?: string }
  | { t: 'audio'; src: string; sec: number; cover: string; hl: Highlight; lyrics?: string }
  | { t: 'video'; src: string; poster: string; sec: number; hl: Highlight }
  | { t: 'text'; cover: string; pages: { img?: string; text?: string }[] }
  | { t: 'model3d'; src: string; cover: string }
  | { t: 'game'; cover: string; entry: string; demo?: { src: string; poster: string } };
export type CoreWork = {
  id: string;
  kind: 'art' | 'voice' | 'song' | 'radio' | 'book' | 'video' | 'model3d' | 'game';
  planet: string | null;
  authorId: string;
  authorName: string;
  title: string;
  cover: string;
  media: CoreMedia;
  createdAt: number;
  publishedAt: number | null;
  categoryId?: string;
  tags: string[];
  /** a voice's genre id (Saturn; voices only) */
  genre?: 'food' | 'pet' | 'vent' | 'retire' | 'fan' | 'game' | 'murmur' | 'voiceplay';
  /** 0 = a normal work, 8 = for sale */
  price: number | null;
  pinned: boolean;
  flying: boolean;
  flyUntil: number | null;
};
export type CoreWorksPage = { items: CoreWork[]; nextCursor: string | null };
export type CorePlazaList = { planet: string; items: CorePlaza[] };
/** the error body of every non-2xx answer */
export type CoreErrorBody = { code: string; message: string };

/**
 * GET /v1/me/around?planet=jupiter|mercury (core-types AroundDto): the viewer's mutual friends AND the people the viewer oshi'd, each with the works still flying (< 88 h) and the number inside.
 * `relation` = 'friend' (a friend is always 'friend') or 'oshi'. A stranger never comes. Look fields are the same as the ring / chat member (draw the rider with them).
 * Types only (nothing reads it yet; the meadow wiring is a later web lane, SEED-PLAN.md section 5).
 */
export type CoreAroundRelation = 'friend' | 'oshi';
export type CoreAroundMember = {
  userId: string;
  displayName: string;
  memberColor: string | null;
  robeStyle: string | null;
  avatar: { kind: string; id: string | null } | null;
  glassesId: string | null;
  glassesWear: string | null;
  earsId: string | null;
  avatarLook?: 'soft' | 'normal' | 'bold' | null;
  avatarRobe?: 'classic' | 'whitish' | 'ombre' | 'deep' | 'midnight' | null;
  relation: CoreAroundRelation;
  online: boolean;
  /** works inside the member's tree (0..88) */
  insideCount: number;
  flying: CoreWork[];
};
export type CoreAround = { planet: CorePlanet; members: CoreAroundMember[] };
/** GET /v1/me/oshi (core-types OshiPeopleDto): the people the viewer follows, newest first (no counts; `friend` marks a friend who is also followed; `open` false = their plaza is closed to the viewer now, shown greyed). PUT / DELETE /v1/me/oshi/:userId follow / unfollow (idempotent; 403 FRIENDS_ONLY or AGE_RESTRICTED under_15 for a stranger; 429). Oshi and friends are separate: following never makes a friend. */
export type CoreOshiPerson = Omit<CoreAroundMember, 'relation' | 'online' | 'insideCount' | 'flying'> & { open: boolean; friend: boolean };
/** `max` = 8888 people; `nextCursor` null = the last page (GET /v1/me/oshi?limit=100..200&cursor=) */
export type CoreOshiPeople = { items: CoreOshiPerson[]; max: number; nextCursor: string | null };

/** one ボイス玉 of GET /v1/planets/saturn/orbs (Saturn, Phase 1). `text` is ALWAYS present: the poster's text or the genre's calm default */
export type CoreSaturnOrb = {
  workId: string;
  /** home: friend / oshi / recent; explore: genre (a public genre course) or host (a friend's course), friend / oshi inside a genre course */
  source: 'friend' | 'oshi' | 'recent' | 'genre' | 'host';
  author: { userId: string; displayName: string; avatarSpec: unknown | null };
  genre: NonNullable<CoreWork['genre']>;
  text: string;
  durationSec: number;
  postedAt: number;
  flyUntil: number;
  sizeClass: 1 | 2 | 3;
  mediaUrl: string;
};
export type CoreSaturnFeed = { rows: { rowId: string; orbs: CoreSaturnOrb[] }[]; cursor: string | null; course?: CoreSaturnExploreCourse };
/** Saturn explore (mode=explore): the stable shape of the course the feed belongs to. `shape` 0-2 picks one of the 3 fixed shapes; `seed` is hash32 of "<genre>:<course>" or "host:<hostUserId>" (FNV-1a, 32-bit unsigned) */
export type CoreSaturnExploreCourse = { kind: 'genre' | 'host'; genre?: CoreSaturnOrb['genre']; host?: string; shape: 0 | 1 | 2; seed: number };
/** GET /v1/planets/saturn/explore/courses: booleans only, 7 public genres (no ぐち) in the fixed genre order, never a count */
export type CoreSaturnExploreCourses = { genres: { genre: CoreSaturnOrb['genre']; awake: boolean }[] };
/** the query of GET /v1/planets/saturn/orbs in explore mode: exactly one of genre (+ optional course instance id) or host; 403 NOT_FRIEND for a non-mutual host, 400 for genre=vent */
export type CoreSaturnExploreQuery = { mode: 'explore'; genre?: CoreSaturnOrb['genre']; course?: string; host?: string; cursor?: string; rows?: number };
