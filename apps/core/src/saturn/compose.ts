import { FLY_MS, STRANGER_HIDDEN_GENRES, type OrbSource, type SaturnGenreId } from '@obolo/core-types';

/**
 * THE ORB ROW COMPOSER (SATURN-DESIGN §b3). PURE: no database, no real clock, no Math.random: `now`, the candidates, the seen set and the seed go in, rows come out,
 * and the same input always gives the same rows (unit-tested). NOTHING here reads a like, a play count, a follower count or any ranking: the only inputs are who made
 * the voice, its genre and when it was posted.
 *
 * Rules (owner Q2/Q3/Q7/Q8, D8):
 *  - only voices posted within 88 h of `now` are eligible (87:59 in, 88:00 out, the same arithmetic as core-types flyingSince); never the viewer's own; never a heard / skipped one.
 *  - a row = 3 lanes. Three slots per row: friend (mutual ダチ only), oshi (the viewer's followed GENRES), recent (strangers, at most 1 per row). The slot ORDER rotates by row
 *    (F-O-R, O-R-F, R-F-O) so a lane position is not a ranking either. An empty slot falls back to another source so a lane is never empty while any voice exists.
 *  - the pools of strangers do not overlap: a stranger's voice of a followed genre is a 推し voice, every other stranger's voice is a 'recent' one.
 *  - ぐち (vent) voices never come through the strangers' recent slot; a stranger's vent voice reaches only the viewers who follow ぐち as 推し.
 *  - inside a pool the pick is a seeded shuffle with (1) author round-robin (an author's next orb only after every other author had one; at most 1 per author per 3 rows, never twice
 *    in a row) and (2) equal shares of three recency bands (0-8 h, 8-40 h, 40-88 h) so new voices do not bury older ones.
 */
export interface OrbCandidate {
  workId: string;
  authorId: string;
  genre: SaturnGenreId;
  /** epoch ms */
  postedAt: number;
  /** the author is one of the viewer's mutual ダチ */
  friend: boolean;
  /** the author is a PERSON the viewer oshi'd (and may see now): treated like a friend for the stranger rules, source 'oshi' */
  oshiPerson?: boolean;
}
export interface ComposeViewer {
  id: string;
  /** the viewer's followed genres (at most 8) */
  oshiGenres: ReadonlySet<SaturnGenreId>;
}
export interface ComposedRow {
  /** the absolute row number (startRow + position) */
  index: number;
  picks: { candidate: OrbCandidate; source: OrbSource }[];
}
export interface ComposeOptions {
  /** rows to produce (default 6) */
  rows?: number;
  /** absolute number of the first row: continues the slot rotation across pages (default 0) */
  startRow?: number;
  /** the authors of the rows just before `startRow` (oldest first, at most the last 2): keeps "1 per author per 3 rows" across pages */
  prevRows?: readonly (readonly string[])[];
  /** strangers per row while a friend / oshi voice is still available (default 1, the owner's rule) */
  maxRecentPerRow?: number;
}

export const ORB_BANDS_MS = [8 * 3600_000, 40 * 3600_000, FLY_MS] as const;
export const LANES = 3;
/** the rotating slot plan: row r uses PLANS[r % 3] */
const PLANS: readonly (readonly OrbSource[])[] = [['friend', 'oshi', 'recent'], ['oshi', 'recent', 'friend'], ['recent', 'friend', 'oshi']];
const AUTHOR_GAP_ROWS = 3;

/** FNV-1a over the text: the 32-bit unsigned hash used for seeds and course shapes (same function in the tests; the web generator may mirror it) */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h >>> 0;
}

/** a small deterministic generator (mulberry32 over an FNV-1a hash of the seed text) */
export function seededRng(seed: string): () => number {
  let a = hash32(seed) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 0 = under 8 h old, 1 = 8-40 h, 2 = 40-88 h */
export function bandOf(ageMs: number): 0 | 1 | 2 {
  return ageMs < ORB_BANDS_MS[0] ? 0 : ageMs < ORB_BANDS_MS[1] ? 1 : 2;
}

/** the voices that may be offered at all (the 88 h window, not seen, not the viewer's own). Exported for the tests and the loader. */
export function eligible(now: number, candidates: readonly OrbCandidate[], seen: ReadonlySet<string>, viewerId: string): OrbCandidate[] {
  const since = now - FLY_MS; // flyingSince(now)
  const out = new Map<string, OrbCandidate>();
  for (const c of candidates) {
    if (c.postedAt <= since || c.postedAt > now) continue; // 88:00 and later is out; a post in the future is not a thing
    if (seen.has(c.workId) || c.authorId === viewerId) continue;
    out.set(c.workId, c);
  }
  return [...out.values()].sort((a, b) => (a.workId < b.workId ? -1 : a.workId > b.workId ? 1 : 0)); // input order never matters
}

export function composeRows(now: Date | number, candidates: readonly OrbCandidate[], seen: ReadonlySet<string>, seed: string, viewer: ComposeViewer, opts: ComposeOptions = {}): ComposedRow[] {
  const nowMs = now instanceof Date ? now.getTime() : now;
  const want = Math.max(0, Math.min(opts.rows ?? 6, 12));
  const start = Math.max(0, opts.startRow ?? 0);
  const maxRecent = Math.max(0, opts.maxRecentPerRow ?? 1);
  const rng = seededRng(seed);
  const all = eligible(nowMs, candidates, seen, viewer.id);

  const used = new Set<string>();
  const isStrangerHidden = (c: OrbCandidate) => !c.friend && !c.oshiPerson && STRANGER_HIDDEN_GENRES.includes(c.genre);
  /** which voices a slot may draw from */
  const inPool = (src: OrbSource, c: OrbCandidate): boolean =>
    src === 'friend' ? c.friend : src === 'oshi' ? viewer.oshiGenres.has(c.genre) || !!c.oshiPerson : !c.friend && !c.oshiPerson && !isStrangerHidden(c) && !viewer.oshiGenres.has(c.genre);

  const authorCount = new Map<string, number>(); // orbs served per author in this composition (round-robin)
  const lastRow = new Map<string, number>(); // the last row an author appeared in
  const prev = (opts.prevRows ?? []).slice(-(AUTHOR_GAP_ROWS - 1));
  prev.forEach((authors, i) => authors.forEach((a) => lastRow.set(a, start - prev.length + i)));
  const bandCount = [0, 0, 0];

  function pick(src: OrbSource, rowIdx: number, rowAuthors: Set<string>): OrbCandidate | null {
    let pool = all.filter((c) => !used.has(c.workId) && inPool(src, c) && !rowAuthors.has(c.authorId));
    if (!pool.length) return null;
    const spaced = pool.filter((c) => rowIdx - (lastRow.get(c.authorId) ?? -1e9) >= AUTHOR_GAP_ROWS);
    if (spaced.length) pool = spaced; // else relax: an author may come back sooner only when nobody else is left in this pool
    const least = Math.min(...pool.map((c) => authorCount.get(c.authorId) ?? 0));
    pool = pool.filter((c) => (authorCount.get(c.authorId) ?? 0) === least); // round-robin: authors who had fewer orbs go first
    const bands = [...new Set(pool.map((c) => bandOf(nowMs - c.postedAt)))];
    const lowest = Math.min(...bands.map((b) => bandCount[b]));
    const cand = bands.filter((b) => bandCount[b] === lowest);
    const band = cand[Math.floor(rng() * cand.length)]; // equal shares of the three recency bands
    pool = pool.filter((c) => bandOf(nowMs - c.postedAt) === band);
    const chosen = pool[Math.floor(rng() * pool.length)];
    used.add(chosen.workId);
    authorCount.set(chosen.authorId, (authorCount.get(chosen.authorId) ?? 0) + 1);
    lastRow.set(chosen.authorId, rowIdx);
    bandCount[bandOf(nowMs - chosen.postedAt)]++;
    rowAuthors.add(chosen.authorId);
    return chosen;
  }

  const rows: ComposedRow[] = [];
  for (let r = 0; r < want; r++) {
    const idx = start + r;
    const plan = PLANS[idx % PLANS.length];
    const rowAuthors = new Set<string>();
    const picks: ComposedRow['picks'] = [];
    let recents = 0;
    for (const slot of plan) {
      // 1. the slot's own pool (the strangers' slot is capped at maxRecent while another source can still fill a lane)
      let src: OrbSource = slot;
      let c = slot === 'recent' && recents >= maxRecent ? null : pick(slot, idx, rowAuthors);
      // 2. fall back to another source so a lane is never empty (friend, then oshi, then recent)
      if (!c) {
        for (const alt of ['friend', 'oshi', 'recent'] as const) {
          if (alt === slot || (alt === 'recent' && recents >= maxRecent)) continue;
          c = pick(alt, idx, rowAuthors);
          if (c) { src = alt; break; }
        }
      }
      if (c) {
        picks.push({ candidate: c, source: src });
        if (src === 'recent') recents++;
      }
    }
    // 3. nothing but strangers is left (no friend / oshi voice): they may fill the other lanes, the lanes are never empty (documented relaxation of "max 1 per row")
    while (picks.length < LANES) {
      const c = pick('recent', idx, rowAuthors);
      if (!c) break;
      picks.push({ candidate: c, source: 'recent' });
    }
    if (!picks.length) break; // the pool is dry: a calm end state
    rows.push({ index: idx, picks });
  }
  return rows;
}
