import { sql } from 'drizzle-orm';
import { CHAT_LIMITS, RING_PAGE_DEFAULT, ringBandOf, type RingDto } from '@obolo/core-types';
import { blockedBetween, cutoffSql, iso, isoOrNull, rows, uid, type ChatCtx } from './sql';
import { unreadTotal } from './service';
import { lookOfRow } from './look';

/**
 * GET /v1/me/moon/friends?cursor=&limit=12 : the friends of the Moon's ring (MOON-UI).
 * Order: friends with a chat first, most recent chat first (near <= 7 d, mid <= 30 d, then far); then friends who never chatted (or whose
 * chat expired), in the order they became ダチ, newest first. Mutual ダチ only; a blocked person and a person who left are not in it.
 * The cursor is an offset (the ring streams 12 at a time as the player walks outward).
 */
export async function friendRing(ctx: ChatCtx, viewerId: string, o: { offset?: number; limit?: number } = {}): Promise<RingDto> {
  const now = ctx.clock();
  const limit = Math.min(Math.max(o.limit ?? RING_PAGE_DEFAULT, 1), CHAT_LIMITS.threadsPageMax);
  const rs = await rows<{ id: string; display_name: string; member_color: string | null; robe_style: string | null; avatar_kind: string | null; avatar_id: string | null; glasses_id: string | null; glasses_wear: string | null; ears_id: string | null; avatar_look: string | null; avatar_robe: string | null; figure_version: number | null; figure_key: string | null; figure_thumb_key: string | null; head3d_version: number | null; head3d: Parameters<typeof lookOfRow>[0]['head3d']; head: number | null; since: string | Date; thread_id: string | null; last_chat: string | Date | null; unread: number | null }>(
    ctx.db,
    sql`SELECT u.id, u.display_name, u.member_color, u.robe_style, u.avatar_kind, u.avatar_id, u.glasses_id, u.glasses_wear, u.ears_id, u.avatar_look, u.avatar_robe, u.figure_version, u.figure_key, u.figure_thumb_key, u.head3d_version, u.head3d, u.current_head_version AS head, f.created_at AS since, d.thread_id, d.last_chat, d.unread
        FROM friendships f
        JOIN users u ON u.id = f.friend_id AND u.status = 'active'
        LEFT JOIN LATERAL (
          SELECT t.id AS thread_id, CASE WHEN t.last_message_at > ${cutoffSql('t', now)} THEN t.last_message_at END AS last_chat, tm.unread_count AS unread
          FROM threads t JOIN thread_members tm ON tm.thread_id = t.id AND tm.user_id = f.user_id AND tm.left_at IS NULL
          WHERE t.type = 'dm' AND t.deleted_at IS NULL
            AND t.pair_key = (LEAST(f.user_id, f.friend_id)::text || ':' || GREATEST(f.user_id, f.friend_id)::text)
        ) d ON TRUE
        WHERE f.user_id = ${uid(viewerId)} AND f.status = 'mutual' AND NOT ${blockedBetween(uid(viewerId), sql`f.friend_id`)}
        ORDER BY (d.last_chat IS NULL), d.last_chat DESC, f.created_at DESC, u.id
        LIMIT ${limit + 1} OFFSET ${o.offset ?? 0}`,
  );
  const page = rs.slice(0, limit);
  return {
    items: page.map((r) => {
      const last = r.last_chat ? new Date(r.last_chat) : null;
      return {
        userId: r.id,
        displayName: r.display_name,
        memberColor: r.member_color as RingDto['items'][number]['memberColor'],
        ...lookOfRow({ robeStyle: r.robe_style, avatarKind: r.avatar_kind, avatarId: r.avatar_id, glassesId: r.glasses_id, glassesWear: r.glasses_wear, earsId: r.ears_id, avatarLook: r.avatar_look, avatarRobe: r.avatar_robe, figureVersion: r.figure_version, figureKey: r.figure_key, figureThumbKey: r.figure_thumb_key, head3dVersion: r.head3d_version, head3d: r.head3d }, ctx.mediaBase),
        headVersion: r.head,
        lastChatAt: isoOrNull(last),
        band: ringBandOf(last, now),
        unread: r.unread ?? 0,
        threadId: r.thread_id,
        dachiSince: iso(r.since),
      };
    }),
    nextCursor: rs.length > limit ? String((o.offset ?? 0) + page.length) : null,
    unreadTotal: await unreadTotal(ctx, viewerId),
  };
}
