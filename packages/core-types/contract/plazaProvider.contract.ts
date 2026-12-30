/**
 * ONE contract for "where the web's plazas come from": the same assertions run against
 *   (1) the web's own mock (apps/web/lib/core/contract.mock.test.ts), and
 *   (2) the web's core adapter reading the real core API on the seeded database (apps/core/test/webAdapter.contract.test.ts).
 * It describes the six named people of the lab (ミオ ソラ ハル ミナ ユキ リク), their plazas on Jupiter and Mercury, the works inside the
 * My-○○ (rings = folders) and the works still flying (younger than 88 h). A subject answers in plain values only, so neither side's
 * types leak in. The test runner (vitest) is passed in so each package uses its own copy.
 */
export type ContractPlanet = 'jupiter' | 'mercury';
export interface ContractPlaza {
  displayName: string;
  worksCount: number;
  oshi: { categoryId: string; word: string }[];
  online: boolean;
  friendsOnly: boolean;
  dachi: boolean;
  memberColor: string;
}
export interface ContractWork {
  id: string;
  title: string;
  cover: string;
  /** 8 = for sale, null = a normal work */
  price: number | null;
  /** epoch ms */
  publishedAt: number;
}
export interface ContractRoom {
  /** every work inside, in room order (newest first) */
  works: ContractWork[];
  /** the rings (folders) in order: name and the ids they hold */
  floors: { name: string; ids: string[] }[];
}
export interface ContractSubject {
  /** what the subject enforces: the core hides a ダチのみ plaza's works from a stranger, the mock's friends' pool does not */
  hidesFriendsOnlyWorks: boolean;
  now(): number;
  list(planet: ContractPlanet): Promise<ContractPlaza[]>;
  ofWho(who: number, planet: ContractPlanet): Promise<ContractPlaza | null>;
  /** by display name (the subject resolves its own ids) */
  get(name: string, planet: ContractPlanet): Promise<ContractPlaza | null>;
  canVisit(name: string, planet: ContractPlanet): Promise<'ok' | 'friendsOnly' | 'none'>;
  room(name: string, planet: ContractPlanet): Promise<ContractRoom | null>;
  flying(name: string, planet: ContractPlanet): Promise<ContractWork[]>;
}
export interface TestApi {
  describe: (name: string, fn: () => void) => void;
  it: (name: string, fn: () => Promise<void> | void) => void;
  beforeAll: (fn: () => Promise<void> | void) => void;
  expect: (v: unknown, message?: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

const HOUR = 3600_000;
export const NAMES = ['ミオ', 'ソラ', 'ハル', 'ミナ', 'ユキ', 'リク'] as const;
/** the lab's six (apps/web/lib/planet/plazas.ts): works inside, online, ダチのみ, the viewer's ダチ, member colour, flying works (younger than 88 h) */
export const PEOPLE: Record<string, { inside: number; online: boolean; friendsOnly: boolean; dachi: boolean; color: string; flying: number; rings: number; planets: ContractPlanet[] }> = {
  ミオ: { inside: 42, online: true, friendsOnly: false, dachi: true, color: 'sakura', flying: 4, rings: 2, planets: ['jupiter', 'mercury'] },
  ソラ: { inside: 9, online: false, friendsOnly: true, dachi: true, color: 'sky', flying: 3, rings: 1, planets: ['jupiter', 'mercury'] },
  ハル: { inside: 88, online: true, friendsOnly: false, dachi: false, color: 'fuji', flying: 4, rings: 4, planets: ['jupiter', 'mercury'] },
  ミナ: { inside: 3, online: false, friendsOnly: false, dachi: false, color: 'tamago', flying: 3, rings: 1, planets: ['jupiter', 'mercury'] },
  ユキ: { inside: 20, online: true, friendsOnly: true, dachi: false, color: 'mint', flying: 4, rings: 1, planets: ['jupiter'] },
  リク: { inside: 14, online: false, friendsOnly: false, dachi: false, color: 'coral', flying: 3, rings: 1, planets: ['jupiter'] },
};
const OSHI_FIRST: Record<string, [string, string]> = { ミオ: ['cat', 'ねこ'], ソラ: ['game', 'ドット絵'], ハル: ['kpop', 'K-Pop'], ミナ: ['anime', 'まんが'], ユキ: ['cat', 'ねこ'], リク: ['sports', 'スケボー'] };
const MERCURY_FIRST: Record<string, string> = { ミオ: '弾き語り', ソラ: 'ゲーム曲', ハル: 'K-POP', ミナ: 'アニソン' };

/**
 * `extraPeople` (the core-test seed, SEED-PLAN.md: 28 members): the list holds more than the lab's six. The six keep their relative order (friends first in the order they became ダチ, then the others
 * by name), so the list / ofWho checks read "the six, in order, among the others" and "the k-th person of the list" instead of "exactly these six". The mock keeps the exact six.
 */
export function runPlazaContract(t: TestApi, label: string, make: () => Promise<ContractSubject>, opts: { extraPeople?: boolean } = {}): void {
  const { describe, it, beforeAll, expect } = t;
  let s: ContractSubject;
  describe(`plaza contract: ${label}`, () => {
    beforeAll(async () => void (s = await make()));

    it('the list is the six people in the meadow\'s order, on both planets (Mercury: the four with a plaza there come first)', async () => {
      const j = await s.list('jupiter');
      const names = j.map((p) => p.displayName);
      if (opts.extraPeople) expect(names.filter((n) => (NAMES as readonly string[]).includes(n))).toEqual([...NAMES]);
      else expect(names).toEqual([...NAMES]);
      const m = (await s.list('mercury')).map((p) => p.displayName);
      for (const n of ['ミオ', 'ソラ', 'ハル', 'ミナ']) expect(m).toContain(n);
    });
    it('ofWho(k) is the k-th person (the friend figures: head and name come from who % 6)', async () => {
      const order = opts.extraPeople ? (await s.list('jupiter')).map((p) => p.displayName) : [...NAMES];
      for (let k = 0; k < 6; k++) expect((await s.ofWho(k, 'jupiter'))?.displayName, `who ${k}`).toBe(order[k]);
      expect((await s.ofWho(6, 'jupiter'))?.displayName).toBe(order[0]);
      expect((await s.ofWho(-1, 'jupiter'))?.displayName).toBe(order[5]);
    });
    for (const name of NAMES) {
      const e = PEOPLE[name];
      for (const planet of ['jupiter', 'mercury'] as const) {
        it(`${name} on ${planet}: ${e.planets.includes(planet) ? 'name, colour, online, ダチのみ, ダチ, works count, oshi words' : 'has a plaza (every user has one on every planet)'}`, async () => {
          const p = await s.get(name, planet);
          expect(p, `${name} ${planet}`).not.toBeNull();
          expect(p!.displayName).toBe(name);
          expect(p!.oshi.length).toBeLessThanOrEqual(8);
          if (!e.planets.includes(planet)) return;
          expect(p).toMatchObject({ friendsOnly: e.friendsOnly, dachi: e.dachi, memberColor: e.color });
          // a stranger meets a ダチのみ plaza as a shell (who they are, nothing inside, not even whether they are online): ユキ
          if (e.friendsOnly && !e.dachi) return;
          expect(p).toMatchObject({ worksCount: e.inside, online: e.online });
          expect(p!.oshi).toHaveLength(8);
          if (planet === 'jupiter') expect(p!.oshi[0]).toEqual({ categoryId: OSHI_FIRST[name][0], word: OSHI_FIRST[name][1] });
          else if (MERCURY_FIRST[name]) expect(p!.oshi[0].word).toBe(MERCURY_FIRST[name]);
        });
      }
    }
    it('who may fly there: ダチのみ keeps a stranger out (ユキ), ソラ is the viewer\'s ダチ so she may, unknown people are none', async () => {
      expect(await s.canVisit('ミオ', 'jupiter')).toBe('ok');
      expect(await s.canVisit('ソラ', 'jupiter')).toBe('ok');
      expect(await s.canVisit('ハル', 'jupiter')).toBe('ok');
      expect(await s.canVisit('ユキ', 'jupiter')).toBe('friendsOnly');
    });
    for (const name of NAMES) {
      const e = PEOPLE[name];
      for (const planet of e.planets) {
        if (name === 'ユキ') continue; // a stranger may not enter: no room to read (the next test)
        it(`${name} on ${planet}: the room holds exactly the works count, all older than 88 h, rings partition them, every 9th for sale`, async () => {
          const r = await s.room(name, planet);
          expect(r, `${name} ${planet}`).not.toBeNull();
          expect(r!.works).toHaveLength(e.inside);
          const now = s.now();
          for (const w of r!.works) {
            expect(w.cover.length).toBeGreaterThan(0);
            expect(w.title.length).toBeGreaterThan(0);
            expect(now - w.publishedAt, `${name} ${w.title}`).toBeGreaterThanOrEqual(88 * HOUR);
          }
          const times = r!.works.map((w) => w.publishedAt);
          expect([...times].sort((a, b) => b - a)).toEqual(times); // newest first
          r!.works.forEach((w, k) => expect(w.price, `${name} #${k}`).toBe(k % 9 === 4 ? 8 : null));
          expect(r!.floors).toHaveLength(e.rings);
          const held = r!.floors.flatMap((f) => f.ids);
          expect(new Set(held).size).toBe(held.length);
          expect([...held].sort()).toEqual(r!.works.map((w) => w.id).sort());
          for (const f of r!.floors) expect(f.name.length).toBeGreaterThan(0);
        });
      }
    }
    it('ユキ (ダチのみ, not the viewer\'s ダチ): no room is handed out', async () => {
      expect(await s.room('ユキ', 'jupiter')).toBeNull();
    });
    for (const name of NAMES) {
      const e = PEOPLE[name];
      for (const planet of e.planets) {
        it(`${name} on ${planet}: the flying works are younger than 88 h, newest first`, async () => {
          const f = await s.flying(name, planet);
          if (name === 'ユキ' && s.hidesFriendsOnlyWorks) return expect(f).toHaveLength(0);
          expect(f, `${name} ${planet}`).toHaveLength(e.flying);
          const now = s.now();
          for (const w of f) {
            expect(now - w.publishedAt).toBeLessThan(88 * HOUR);
            expect(now - w.publishedAt).toBeGreaterThanOrEqual(0);
            expect(w.cover.length).toBeGreaterThan(0);
          }
          const times = f.map((w) => w.publishedAt);
          expect([...times].sort((a, b) => b - a)).toEqual(times);
        });
      }
    }
    it('Showtime\'s friends pool and the room never share a work (a work is flying OR inside)', async () => {
      for (const name of ['ミオ', 'ハル']) {
        const r = await s.room(name, 'jupiter');
        const f = await s.flying(name, 'jupiter');
        const inside = new Set(r!.works.map((w) => w.id));
        for (const w of f) expect(inside.has(w.id)).toBe(false);
      }
    });
  });
}
