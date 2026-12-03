import type { Me } from '@obolo/shared';

/**
 * Client 2026-12-03 (「ユーザーの後ろ姿が、たびたび、ユーザーが作ったプロフィール画像ではない後ろ姿になっている」): the
 * member's back is always their own. Their look's back view (Me.lookBack) when it is made; until then (it is painted in
 * the background after the look — or its cut-out failed) their own standing look drawn as a dark silhouette, never the
 * talk cast's stand-in back (another person). The silhouette is marked on its URL (the fragment is not sent) so any
 * <img> that shows a back can darken it (SILHOUETTE_FILTER).
 */
export const SILHOUETTE = '#own-silhouette';
export const SILHOUETTE_FILTER = 'brightness(0.06) saturate(0) contrast(1.2)';

type Who = Pick<Me, 'lookBack' | 'lookStandee' | 'avatarUrl'> & { talk?: { stand?: string } | null };

export function ownBack(me: Partial<Who> | null | undefined): string | null {
  if (me?.lookBack) return me.lookBack;
  const front = me?.lookStandee ?? me?.talk?.stand ?? null;
  return front ? `${front}${SILHOUETTE}` : null;
}

export const isSilhouette = (url: string | null | undefined) => !!url?.endsWith(SILHOUETTE);
/** the CSS filter for a back picture (empty for a real back view) */
export const backFilter = (url: string | null | undefined) => (isSilhouette(url) ? SILHOUETTE_FILTER : '');

/** a stand-in's views without its back (the member's back is theirs alone: no back → no over-the-shoulder shot) */
export function withoutBack<T extends { back?: unknown }>(v: T | null | undefined): Omit<T, 'back'> | undefined {
  if (!v) return undefined;
  const { back: _back, ...rest } = v;
  return rest;
}
