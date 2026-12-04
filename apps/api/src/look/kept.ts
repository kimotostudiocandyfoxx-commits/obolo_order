/**
 * Client 2026-12-04 (the profile look's cost, ≤ ¥30): each of a look's own picture sets — its standee, its chibi, its
 * back view and its talk pictures — is painted ONCE per look. The app shows one look at a time (onboardingJson's
 * 'look.standee' / 'look.chibi' / 'look.back' / 'talk.me' hold the worn look's), so before this a look worn again (a
 * look put back from Bluena, a tester's 〔ペルソナを作り直す〕 that picks the same look) painted the whole set again.
 *
 * Now every finished set is also kept per look under 'look.kept' (only for the looks still in the member's history),
 * and putting a look back restores its sets into the worn slots — nothing is painted. A set is painted at most
 * SET_TRIES times for one look in all (one painting and one retry), counted BEFORE each painting so a crash, a queue
 * retry or a re-enqueue never paints more. A new look is a new key: it is painted anew (a paid change pays for it).
 * The planet figures and the MV poses keep their own per-look counters (figures.ts FIGURE_TRIES, mvPoses.ts).
 */

/** the sets of a look counted here */
export const LOOK_SETS = ['standee', 'chibi', 'back', 'talk'] as const;
export type LookSet = (typeof LOOK_SETS)[number];
/** paintings of one set of one look in all: one, and one retry when it failed */
export const SET_TRIES = 2;
/** onboardingJson key: look URL → its kept sets and counters (JSON) */
export const KEPT_KEY = 'look.kept';

export interface KeptSets {
  standee?: string;
  chibi?: string;
  back?: string;
  /** the talk look (TalkLook JSON) as 'talk.me' holds it */
  talk?: string;
  /** paintings started per set */
  tries?: Partial<Record<LookSet, number>>;
}
export type KeptStore = Record<string, KeptSets>;

export function keptOf(j: Record<string, string> | null | undefined): KeptStore {
  try {
    const v = j?.[KEPT_KEY] ? (JSON.parse(j[KEPT_KEY]) as unknown) : null;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as KeptStore) : {};
  } catch {
    return {};
  }
}

const write = (j: Record<string, string>, store: KeptStore): Record<string, string> => ({ ...j, [KEPT_KEY]: JSON.stringify(store) });

/** the kept result of one set of one look (null: not made for it) */
export function keptSet(j: Record<string, string> | null | undefined, look: string | null | undefined, set: LookSet): string | null {
  if (!look) return null;
  const v = keptOf(j)[look]?.[set];
  return typeof v === 'string' && v ? v : null;
}

/** paintings already started for one set of one look */
export const triesOf = (j: Record<string, string> | null | undefined, look: string, set: LookSet): number => Number(keptOf(j)[look]?.tries?.[set] ?? 0);

/** whether one more painting of the set may start for this look (it is not kept, and its tries are not spent) */
export const mayPaintSet = (j: Record<string, string> | null | undefined, look: string, set: LookSet): boolean => !keptSet(j, look, set) && triesOf(j, look, set) < SET_TRIES;

/** the story with one more painting of the set counted for this look */
export function countTry(j: Record<string, string>, look: string, set: LookSet): Record<string, string> {
  const store = keptOf(j);
  const e = store[look] ?? {};
  return write(j, { ...store, [look]: { ...e, tries: { ...(e.tries ?? {}), [set]: Number(e.tries?.[set] ?? 0) + 1 } } });
}

/** the story with the set's result kept for this look */
export function keepSet(j: Record<string, string>, look: string, set: LookSet, value: string): Record<string, string> {
  const store = keptOf(j);
  return write(j, { ...store, [look]: { ...(store[look] ?? {}), [set]: value } });
}

/**
 * The worn slots a look's kept sets fill when it is worn (only the sets kept for it; the others stay as they are and
 * are made, if their tries allow, by the talk job the wear enqueues).
 */
export function restoreSlots(j: Record<string, string> | null | undefined, look: string): Record<string, string> {
  const e = keptOf(j)[look];
  if (!e) return {};
  const out: Record<string, string> = {};
  for (const k of ['standee', 'chibi', 'back'] as const) {
    if (e[k]) {
      out[`look.${k}`] = e[k]!;
      out[`look.${k}.of`] = look;
    }
  }
  if (e.talk) out['talk.me'] = e.talk;
  return out;
}

/**
 * The story with the worn slots that belong to `look` kept for it (sets made before 'look.kept' existed, or by a path
 * that did not keep them): called before another look takes the slots, so putting this one back paints nothing.
 */
export function seedFromSlots(j: Record<string, string>, look: string | null | undefined): Record<string, string> {
  if (!look) return j;
  let out = j;
  for (const k of ['standee', 'chibi', 'back'] as const) if (j[`look.${k}`] && j[`look.${k}.of`] === look && !keptSet(out, look, k)) out = keepSet(out, look, k, j[`look.${k}`]);
  try {
    const t = j['talk.me'] ? (JSON.parse(j['talk.me']) as { of?: string; making?: boolean }) : null;
    if (t?.of === look && !t.making && !keptSet(out, look, 'talk')) out = keepSet(out, look, 'talk', j['talk.me']);
  } catch {
    /* an unreadable talk look: not kept */
  }
  return out;
}

/** every picture URL a kept entry holds (its talk look's pictures too) */
export function urlsOf(e: KeptSets | undefined): string[] {
  if (!e) return [];
  const out = [e.standee, e.chibi, e.back].filter((x): x is string => !!x);
  try {
    const t = e.talk ? (JSON.parse(e.talk) as { stand?: string; faces?: Record<string, { url?: string; blink?: string; mouth?: string }> }) : null;
    if (t?.stand) out.push(t.stand);
    for (const f of Object.values(t?.faces ?? {})) for (const x of [f?.url, f?.blink, f?.mouth]) if (x) out.push(x);
  } catch {
    /* an unreadable talk look: nothing of it */
  }
  return out;
}

/** a URL any kept look still uses (so it is not removed when a worn slot moves on) */
export const keptUses = (j: Record<string, string> | null | undefined, url: string): boolean => Object.values(keptOf(j)).some((e) => urlsOf(e).includes(url));

/**
 * The kept sets of the looks still in the history; the rest go (their pictures are returned to be removed, unless the
 * look worn now or another kept look still uses them — the look itself is never among them).
 */
export function pruneKept(j: Record<string, string>, keep: ReadonlySet<string>): { story: Record<string, string>; dropped: string[] } {
  const store = keptOf(j);
  const next: KeptStore = {};
  const gone: KeptSets[] = [];
  for (const [look, e] of Object.entries(store)) {
    if (keep.has(look)) next[look] = e;
    else gone.push(e);
  }
  if (!gone.length) return { story: j, dropped: [] };
  const still = new Set(Object.values(next).flatMap(urlsOf));
  const dropped = [...new Set(gone.flatMap(urlsOf))].filter((u) => !still.has(u) && !keep.has(u));
  return { story: write(j, next), dropped };
}
