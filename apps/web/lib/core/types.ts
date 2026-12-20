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
