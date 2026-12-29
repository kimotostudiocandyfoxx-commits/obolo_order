import { DEFAULT_VOICE_GENRE, voiceTextOf, flyUntil, isFlying, isSaturnGenreId, planetOfKind, type MediaDto, type WorkDto, type WorkKind } from '@obolo/core-types';
import type { media, works, workVersions } from '../db/schema';

type WorkRow = typeof works.$inferSelect;
type MediaRow = typeof media.$inferSelect;
type VersionRow = typeof workVersions.$inferSelect;

/** url = public base + storage key (the DB row is the authority; no raw URL is ever stored in a work) */
export const mediaUrl = (base: string, key: string): string => (base ? `${base.replace(/\/+$/, '')}/${key}` : key);

export interface MapCtx {
  mediaBase: string;
  now: Date;
  authorNames: Map<string, string>;
  mediaById: Map<string, MediaRow>;
  versions: Map<string, VersionRow>; // key `${workId}:${version}`
}

const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** which media a version points at, by role */
function refOf(v: VersionRow | undefined, role: string, ctx: MapCtx): MediaRow | undefined {
  const r = v?.mediaRefs.find((x) => x.role === role);
  return r ? ctx.mediaById.get(r.mediaId) : undefined;
}

/** a work row -> the web's WorkRef shape; null when it cannot be shown (kind not released in M1, or its media is missing) */
export function toWorkDto(w: WorkRow, ctx: MapCtx): WorkDto | null {
  const kind = w.kind as WorkKind;
  const v = ctx.versions.get(`${w.id}:${w.currentVersion}`);
  const coverRow = (w.coverMediaId ? ctx.mediaById.get(w.coverMediaId) : undefined) ?? refOf(v, 'cover', ctx);
  const mainRow = refOf(v, kind === 'song' || kind === 'voice' ? 'audio' : 'main', ctx);
  const url = (m: MediaRow | undefined) => (m ? mediaUrl(ctx.mediaBase, m.storageKey) : '');
  let media: MediaDto;
  let cover = url(coverRow);
  if (kind === 'art') {
    if (!mainRow) return null;
    media = { t: 'art', src: url(mainRow) };
    if (!cover) cover = url(mainRow);
  } else if (kind === 'song') {
    if (!mainRow) return null;
    const hl = (v?.payload.hl ?? {}) as { start?: unknown; len?: unknown };
    media = {
      t: 'audio',
      src: url(mainRow),
      sec: num(v?.payload.sec, 0),
      cover,
      hl: { start: num(hl.start, 0), len: num(hl.len, 12) },
      ...(typeof v?.payload.lyrics === 'string' ? { lyrics: v.payload.lyrics } : {}),
    };
  } else if (kind === 'voice') {
    if (!mainRow) return null;
    media = { t: 'voice', src: url(mainRow), sec: num(v?.payload.sec, 0), text: voiceTextOf(v?.payload.text, isSaturnGenreId(w.genre) ? w.genre : DEFAULT_VOICE_GENRE) };
  } else {
    return null; // the other five kinds are paused (DECISIONS #4)
  }
  const posted = w.postedAt;
  return {
    id: w.id,
    kind,
    planet: posted ? planetOfKind[kind] : null,
    authorId: w.ownerId,
    authorName: ctx.authorNames.get(w.ownerId) ?? '',
    title: w.title,
    cover,
    media,
    createdAt: w.createdAt.getTime(),
    publishedAt: posted ? posted.getTime() : null,
    ...(w.categoryId ? { categoryId: w.categoryId } : {}),
    tags: w.tags,
    ...(kind === 'voice' && isSaturnGenreId(w.genre) ? { genre: w.genre } : {}),
    price: w.priceYen,
    pinned: w.pinned,
    flying: isFlying(posted, ctx.now),
    flyUntil: posted ? flyUntil(posted).getTime() : null,
  };
}
