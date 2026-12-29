import { sql } from 'drizzle-orm';
import type { Db } from '../db/db';
import { rows } from '../chat/sql';
import { allCastIds, findHero, findHeroByPrefix } from '../cast/seed';

/**
 * "Finding the old testers without a list" (SEED-PLAN.md section 7b). READ-ONLY: this file never writes. The real core holds NO real members yet, so every account except the owner's own
 * login(s) is an old tester / half-made account. The scan lists them MASKED (8-character id prefix, created DAY, kind, status, avatar summary, counts, last-seen DAY: no e-mail, no name, no
 * full id), marks the owner's account(s), and proposes "everything else" as the old-tester set, but only when every safety stop passes. The deleting steps (suspend -> close + purge) are
 * separate, explicit, owner-approved runs of the existing admin routes; nothing here calls them.
 */
export interface TesterScanOptions {
  /** the owner's login e-mails (masked in any log; only ever hashed for the lookup). Zero or more. */
  ownerEmails?: readonly string[];
  /** the owner's user ids' first 8 characters (alternative; each must match exactly one active member) */
  ownerPrefixes?: readonly string[];
  pepper?: string;
  /** an account created ON OR AFTER this day (YYYY-MM-DD) could be a real member: it stops the proposal. Required. */
  cutoffDay: string;
  /** more "others" than this stops the proposal (default 30) */
  maxOthers?: number;
  now: Date;
}
export interface ScanRow {
  id8: string;
  created: string;
  kind: string;
  status: string;
  avatar: string;
  works: number;
  friends: number;
  chats: number;
  messagesSent: number;
  paidOrders: number;
  lastSeen: string | null;
  owner: boolean;
  cast: boolean;
}
export interface TesterScan {
  /** false = the proposal is withheld (see `stops`) */
  safe: boolean;
  stops: string[];
  owners: number;
  rows: ScanRow[];
  /** the proposed old-tester set: id8 list (everything that is not an owner and not the cast), empty while `safe` is false */
  proposed: string[];
  counts: { total: number; active: number; suspended: number; deleted: number; owners: number; cast: number; proposed: number };
}

const day = (d: Date | null | undefined): string | null => (d ? d.toISOString().slice(0, 10) : null);

export async function scanOldTesters(db: Db, o: TesterScanOptions): Promise<TesterScan> {
  const stops: string[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.cutoffDay)) throw new Error('cutoffDay must be YYYY-MM-DD');
  const maxOthers = o.maxOthers ?? 30;
  // 1. who is the owner (never guessed): by login hash and / or id prefix
  const ownerIds = new Set<string>();
  for (const e of o.ownerEmails ?? []) { if (!e.trim()) continue; const h = await findHero(db, o.pepper ?? '', e); if (h) ownerIds.add(h.id); else stops.push('an owner e-mail matched no active account'); }
  for (const p of o.ownerPrefixes ?? []) { if (!p.trim()) continue; const h = await findHeroByPrefix(db, p); if (h) ownerIds.add(h.id); else stops.push(`owner prefix ${p.slice(0, 8)} matched zero or several accounts`); }
  if (!ownerIds.size) stops.push('no owner account was identified: nothing may be proposed');
  const cast = new Set(allCastIds());
  // 2. everybody, with counts (one query; counts by subselect so the read stays cheap)
  const all = await rows<{
    id: string; created_at: Date; kind: string; status: string; avatar_kind: string | null; avatar_id: string | null; member_color: string | null; avatar_look: string | null; avatar_robe: string | null;
    last_seen_at: Date | null; works: string; friends: string; chats: string; msgs: string; paid: string; test: boolean;
  }>(db, sql`SELECT u.id, u.created_at, u.kind, u.status, u.avatar_kind, u.avatar_id, u.member_color, u.avatar_look, u.avatar_robe, u.last_seen_at, u.test,
      (SELECT count(*)::text FROM works w WHERE w.owner_id = u.id AND w.deleted_at IS NULL) AS works,
      (SELECT count(*)::text FROM friendships f WHERE f.user_id = u.id AND f.status = 'mutual') AS friends,
      (SELECT count(*)::text FROM thread_members tm WHERE tm.user_id = u.id AND tm.left_at IS NULL) AS chats,
      (SELECT count(*)::text FROM messages m WHERE m.sender_id = u.id) AS msgs,
      (SELECT count(*)::text FROM orders od WHERE od.user_id = u.id AND od.status = 'paid') AS paid
    FROM users u ORDER BY u.created_at, u.id`);
  const out: ScanRow[] = all.map((u) => ({
    id8: u.id.slice(0, 8), created: day(new Date(u.created_at))!, kind: u.kind, status: u.status,
    avatar: u.avatar_kind === 'animal' ? [u.avatar_id, u.member_color, u.avatar_look ?? 'normal', u.avatar_robe ?? 'classic'].join('/') : (u.avatar_kind ?? 'none'),
    works: Number(u.works), friends: Number(u.friends), chats: Number(u.chats), messagesSent: Number(u.msgs), paidOrders: Number(u.paid), lastSeen: day(u.last_seen_at ? new Date(u.last_seen_at) : null),
    owner: ownerIds.has(u.id), cast: cast.has(u.id),
  }));
  const others = out.filter((r) => !r.owner && !r.cast && r.status !== 'deleted');
  // 3. the safety stops
  if (others.length > maxOthers) stops.push(`${others.length} accounts would be proposed, more than the limit ${maxOthers}: something is not as expected`);
  for (const r of others) {
    if (r.created >= o.cutoffDay) stops.push(`${r.id8} was created on ${r.created}, on or after the cutoff ${o.cutoffDay}: it may be a real member`);
    if (r.lastSeen && r.lastSeen >= o.cutoffDay) stops.push(`${r.id8} was last seen ${r.lastSeen}, on or after the cutoff: it may be in use`);
    if (r.paidOrders > 0) stops.push(`${r.id8} has ${r.paidOrders} paid order(s): real money, never proposed`);
  }
  // two ordinary members who are friends with each other (neither the owner nor the cast nor a test / npc row) look like real use: stop. (The owner's own friendships do not.)
  const kindOf = new Map(all.map((u) => [u.id, u.kind] as const));
  const pairs = await rows<{ a: string; b: string }>(db, sql`SELECT f.user_id::text AS a, f.friend_id::text AS b FROM friendships f WHERE f.status = 'mutual' AND f.user_id < f.friend_id`);
  const plain = (i: string) => !ownerIds.has(i) && !cast.has(i) && kindOf.get(i) === 'member';
  for (const pr of pairs) if (plain(pr.a) && plain(pr.b)) stops.push(`${pr.a.slice(0, 8)} and ${pr.b.slice(0, 8)} are friends with each other: two ordinary members know each other, this may be real use`);
  const counts = {
    total: out.length, active: out.filter((r) => r.status === 'active').length, suspended: out.filter((r) => r.status === 'suspended').length, deleted: out.filter((r) => r.status === 'deleted').length,
    owners: out.filter((r) => r.owner).length, cast: out.filter((r) => r.cast).length, proposed: 0,
  };
  const safe = stops.length === 0;
  const proposed = safe ? others.map((r) => r.id8) : [];
  counts.proposed = proposed.length;
  return { safe, stops, owners: ownerIds.size, rows: out, proposed, counts };
}
