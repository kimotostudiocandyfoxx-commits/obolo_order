import { SOURCES, type ShowItem, type ShowPools, type ShowSource } from './types';

/**
 * The Showtime play queue (pure; queue.test.ts). Client rules (2026-12-18):
 *  - sources in order: ダチ (friends near My Tree) -> 推し (the pushed categories) -> 推しの木 (the 8 oshi trees' butterflies),
 *    then endless: reshuffled rounds until the viewer leaves
 *  - only posts newer than 88 hours (older ones live inside the trees, not in Showtime); never the viewer's own posts
 *  - mixed softly against fatigue: while the leading source lasts, `primary` of it then `minor` of each later source (3 : 1 : 1)
 *  - deduped (an id plays once per round; a post in two sources counts in the earlier one)
 *  - unseen first (newest first), then the ones seen before (least recently seen first); later rounds are shuffled
 *  - a bumper card between segments (ここから推しの投稿 ...)
 */
export const FRESH_H = 88;
export const HOUR_MS = 3600_000;
export type SeenMap = Record<string, number>;
export type BumperKind = ShowSource | 'skip' | 'again';
export type QueueEntry =
  | { kind: 'item'; item: ShowItem; round: number; lead: ShowSource }
  | { kind: 'bumper'; bumper: BumperKind; source: ShowSource | null; text: string; sub?: string; round: number };
export type MixRatio = { primary: number; minor: number };
export const DEFAULT_MIX: MixRatio = { primary: 3, minor: 1 };

export const BUMPER_TEXT: Record<ShowSource, string> = { dachi: 'ダチの投稿', oshi: 'ここから推しの投稿', oshiTree: 'ここから推しの木の投稿' };
export const SOURCE_TAG: Record<ShowSource, string> = { dachi: 'ダチ', oshi: '推し', oshiTree: '推しの木' };

export const isFresh = (it: Pick<ShowItem, 'createdAt'>, now: number) => it.createdAt <= now + 5 * 60_000 && now - it.createdAt < FRESH_H * HOUR_MS;

/** the playable posts: fresh, not the viewer's own, each id once (the earliest source keeps it) */
export function eligible(pools: Partial<ShowPools>, now: number, selfId: string): ShowPools {
  const have = new Set<string>();
  const out = { dachi: [], oshi: [], oshiTree: [] } as ShowPools;
  for (const s of SOURCES)
    for (const it of pools[s] ?? []) {
      if (!it || it.authorId === selfId || !isFresh(it, now) || have.has(it.id)) continue;
      have.add(it.id);
      out[s].push({ ...it, source: s });
    }
  return out;
}

export function shuffle<T>(a: readonly T[], rand: () => number): T[] {
  const o = a.slice();
  for (let i = o.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
}

/** one source's order for a round: round 0 = unseen newest first, then seen (least recently seen first); later rounds = unseen first, the rest shuffled */
export function orderSource(items: readonly ShowItem[], seen: SeenMap, round: number, rand: () => number): ShowItem[] {
  const unseen = items.filter((i) => seen[i.id] == null).sort((a, b) => b.createdAt - a.createdAt);
  const old = items.filter((i) => seen[i.id] != null);
  return [...unseen, ...(round === 0 ? old.sort((a, b) => seen[a.id] - seen[b.id]) : shuffle(old, rand))];
}

/** interleave the ordered sources: the leading source (first one with posts left) gives `primary`, each later one `minor`, repeat */
export function mixSources(ordered: ShowPools, mix: MixRatio = DEFAULT_MIX): { item: ShowItem; lead: ShowSource }[] {
  const q = { dachi: ordered.dachi.slice(), oshi: ordered.oshi.slice(), oshiTree: ordered.oshiTree.slice() };
  const out: { item: ShowItem; lead: ShowSource }[] = [];
  const p = Math.max(1, Math.floor(mix.primary)), m = Math.max(0, Math.floor(mix.minor));
  for (;;) {
    const li = SOURCES.findIndex((s) => q[s].length > 0);
    if (li < 0) break;
    const lead = SOURCES[li];
    for (let k = 0; k < p && q[lead].length; k++) out.push({ item: q[lead].shift()!, lead });
    // the minor sources only while the lead still has posts (so a segment ends on its own posts, not on borrowed ones)
    if (!q[lead].length) continue;
    for (const s of SOURCES.slice(li + 1)) for (let k = 0; k < m && q[s].length; k++) out.push({ item: q[s].shift()!, lead });
  }
  return out;
}

/** one round with its bumpers. `avoidFirst`: the id that just played (a reshuffled round never starts with it) */
export function buildRound(pools: ShowPools, o: { seen: SeenMap; round: number; rand: () => number; mix?: MixRatio; avoidFirst?: string | null; /** false = no bumper cards (a single-source feed, e.g. one tree's seat) */ bumpers?: boolean }): QueueEntry[] {
  const ordered = { dachi: [], oshi: [], oshiTree: [] } as ShowPools;
  for (const s of SOURCES) ordered[s] = orderSource(pools[s], o.seen, o.round, o.rand);
  const mixed = mixSources(ordered, o.mix);
  if (!mixed.length) return [];
  if (o.avoidFirst && mixed.length > 1 && mixed[0].item.id === o.avoidFirst) {
    // swap with the next post of the same lead (or the next one at all)
    const j = mixed.findIndex((e, i) => i > 0 && e.lead === mixed[0].lead);
    const k = j > 0 ? j : 1;
    [mixed[0], mixed[k]] = [{ ...mixed[k], lead: mixed[0].lead }, { ...mixed[0], lead: mixed[k].lead }];
  }
  const out: QueueEntry[] = [];
  let lead: ShowSource | null = null;
  for (const e of mixed) {
    if (e.lead !== lead) {
      if (lead == null && o.round > 0) out.push({ kind: 'bumper', bumper: 'again', source: e.lead, text: 'もういちど ひとめぐり', sub: 'あたらしい順に まぜなおしたよ', round: o.round });
      else if (lead == null && e.lead !== 'dachi') out.push({ kind: 'bumper', bumper: 'skip', source: e.lead, text: BUMPER_TEXT[e.lead], sub: 'ダチの新しい投稿は まだないみたい', round: o.round });
      else out.push({ kind: 'bumper', bumper: e.lead, source: e.lead, text: BUMPER_TEXT[e.lead], round: o.round });
      lead = e.lead;
    }
    out.push({ kind: 'item', item: e.item, round: o.round, lead: e.lead });
  }
  return o.bumpers === false ? out.filter((e) => e.kind === 'item') : out;
}

/**
 * The endless queue: rounds are appended as the cursor reaches the end. `prev` / `next` move between posts (bumpers are only passed
 * forward). The seen map is read at each new round (the caller writes it as posts play).
 */
export type ShowQueue = {
  current(): QueueEntry | null;
  next(): QueueEntry | null;
  prev(): QueueEntry | null;
  /** how many posts are playable right now (0 = the empty state) */
  size(): number;
  index(): number;
  entries(): readonly QueueEntry[];
};
export function createShowQueue(src: Partial<ShowPools>, o: { now: () => number; selfId: string; seen: () => SeenMap; rand?: () => number; mix?: MixRatio; maxRounds?: number; bumpers?: boolean }): ShowQueue {
  const rand = o.rand ?? Math.random;
  const list: QueueEntry[] = [];
  let i = 0;
  let round = 0;
  let poolSize = 0;
  const append = () => {
    const pools = eligible(src, o.now(), o.selfId);
    poolSize = SOURCES.reduce((n, s) => n + pools[s].length, 0);
    if (!poolSize || (o.maxRounds != null && round >= o.maxRounds)) return false;
    const last = [...list].reverse().find((e) => e.kind === 'item');
    const r = buildRound(pools, { seen: o.seen(), round, rand, mix: o.mix, avoidFirst: last?.kind === 'item' ? last.item.id : null, bumpers: o.bumpers });
    round++;
    if (!r.length) return false;
    list.push(...r);
    return true;
  };
  append();
  return {
    current: () => list[i] ?? null,
    next() {
      if (!list.length) return null;
      if (i + 1 >= list.length && !append()) return list[i] ?? null;
      i = Math.min(list.length - 1, i + 1);
      return list[i];
    },
    prev() {
      for (let j = i - 1; j >= 0; j--) if (list[j].kind === 'item') return (i = j), list[j];
      return list[i] ?? null;
    },
    size: () => poolSize,
    index: () => i,
    entries: () => list,
  };
}
