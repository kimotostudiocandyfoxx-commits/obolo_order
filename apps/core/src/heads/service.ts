import { and, eq, inArray } from 'drizzle-orm';
import type { HeadDto } from '@obolo/core-types';
import type { Db } from '../db/db';
import { headAssets, media } from '../db/schema';
import { mediaUrl } from '../works/mapping';

/** the record of a user's current head from `head_assets` (core stores finished files, it does not make them; DECISIONS Q18) */
export async function headOf(db: Db, userId: string, version: number | null, mediaBase: string): Promise<HeadDto> {
  if (version == null) return { userId, version: null, status: 'none', tiers: {} };
  const rows = await db
    .select({ tier: headAssets.tier, status: headAssets.status, fit: headAssets.fit, key: media.storageKey, state: media.state })
    .from(headAssets)
    .leftJoin(media, eq(media.id, headAssets.mediaId))
    .where(and(eq(headAssets.userId, userId), eq(headAssets.version, version), inArray(headAssets.tier, ['R', 'M', 'S', 'card'])));
  if (!rows.length) return { userId, version, status: 'none', tiers: {} };
  const tiers: HeadDto['tiers'] = {};
  for (const r of rows) {
    if (r.status === 'ready' && r.key && r.state === 'ready') tiers[r.tier as 'R' | 'M' | 'S' | 'card'] = { url: mediaUrl(mediaBase, r.key), fit: r.fit ?? null };
  }
  const any = rows.some((r) => r.status === 'pending');
  const status: HeadDto['status'] = Object.keys(tiers).length ? 'ready' : any ? 'pending' : rows.some((r) => r.status === 'failed') ? 'failed' : 'none';
  return { userId, version, status, tiers };
}
