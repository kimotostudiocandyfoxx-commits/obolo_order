// The real source: the core's Saturn routes (apps/core/src/saturn, contract final in f84e11b1c). Closed behind SATURN_ENABLED on the core (PLANET_NOT_OPEN until the owner opens it); collect also needs COLLECT_CORE_ENABLED.
//   GET  /v1/planets/saturn/orbs?mode=home&rows=&cursor=       POST /v1/planets/saturn/orbs/:workId/seen {action}
//   POST /v1/planets/saturn/orbs/:workId/collect (the explicit tap; contract being adjusted by the core lane: valid shortly after pick)
//   GET/PUT /v1/me/saturn/oshi-genres
import { coreRequest } from '@/lib/core/request';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { SATURN_GENRES_LOCAL, type GenreId } from './config';
import type { CourseAwake, ExploreArgs, HeardResult, Orb, OrbPage, SaturnSource, SeenAction } from './types';

const GENRES = new Set<string>(SATURN_GENRES_LOCAL.map((g) => g.id));
type RawOrb = { workId: string; source: Orb['source']; author: { userId: string; displayName: string; avatarSpec: Record<string, unknown> | null }; genre: string; text?: string | null; caption?: string | null; durationSec: number; postedAt: number; flyUntil: number; sizeClass: 1 | 2 | 3; mediaUrl: string };
export type CoreOrbFeed = { rows: { rowId: string; orbs: RawOrb[] }[]; cursor: string | null };

/** pure: the DTO to the scene's shapes (unknown genre -> dropped, an avatar spec the web cannot draw -> null = the silhouette) */
export function mapFeed(f: CoreOrbFeed): OrbPage {
  return { cursor: f.cursor, rows: f.rows.map((r) => ({ rowId: r.rowId, orbs: r.orbs.filter((o) => GENRES.has(o.genre)).map((o) => ({ workId: o.workId, source: o.source, author: { userId: o.author.userId, displayName: o.author.displayName, avatarSpec: o.author.avatarSpec ? avatarSpecOf(o.author.avatarSpec as Parameters<typeof avatarSpecOf>[0]) : null }, genre: o.genre as GenreId, text: o.text ?? o.caption ?? null, durationSec: o.durationSec, postedAt: o.postedAt, flyUntil: o.flyUntil, sizeClass: o.sizeClass, mediaUrl: o.mediaUrl })) })).filter((r) => r.orbs.length > 0) };
}
/** what the app tells the core about an orb: finished maps to the existing `heard` (mark-only) until the core lane's `picked` / `finished` lands */
export const seenBody = (a: SeenAction): { action: string } => ({ action: a === 'finished' ? 'heard' : a });
/** the core's final contract (2026-12-29): POST …/picked the moment the orb is picked (plays at once, consumed, never collects); …/heard on the end (optional); …/seen {skipped} on a skip; …/collect on the explicit tap */
export const seenRequest = (id: string, a: SeenAction): { path: string; body?: { action: string } } => a === 'picked' ? { path: `/v1/planets/saturn/orbs/${id}/picked` } : a === 'finished' ? { path: `/v1/planets/saturn/orbs/${id}/heard` } : { path: `/v1/planets/saturn/orbs/${id}/seen`, body: { action: 'skipped' } };

export type CoreSourceOpts = { fetchImpl?: typeof fetch; devUser?: () => string | null };
export function coreSource(o: CoreSourceOpts = {}): SaturnSource {
  const opt = { fetchImpl: o.fetchImpl, devUser: o.devUser };
  return {
    mode: 'real',
    async nextRows(cursor, rows) {
      const q = new URLSearchParams({ mode: 'home', rows: String(Math.max(1, Math.min(6, rows))) }); if (cursor) q.set('cursor', cursor);
      const r = await coreRequest<CoreOrbFeed>('GET', `/v1/planets/saturn/orbs?${q}`, undefined, opt);
      if (!r.ok) throw Object.assign(new Error(r.error.code), { code: r.error.code, status: r.error.status });
      return mapFeed(r.value);
    },
    async exploreRows(a: ExploreArgs) {
      const q = new URLSearchParams({ mode: 'explore', rows: String(Math.max(1, Math.min(6, a.rows))), course: a.course.slice(0, 64) }); if (a.genre) q.set('genre', a.genre); else if (a.host) q.set('host', a.host); if (a.cursor) q.set('cursor', a.cursor);
      const r = await coreRequest<CoreOrbFeed>('GET', `/v1/planets/saturn/orbs?${q}`, undefined, opt);
      if (!r.ok) throw Object.assign(new Error(r.error.code), { code: r.error.code, status: r.error.status });
      return mapFeed(r.value);
    },
    async exploreCourses(): Promise<CourseAwake[]> {
      const r = await coreRequest<{ genres: { genre: string; awake: boolean; stage?: number }[] }>('GET', '/v1/planets/saturn/explore/courses', undefined, opt);
      if (!r.ok) throw Object.assign(new Error(r.error.code), { code: r.error.code, status: r.error.status });
      return r.value.genres.filter((g) => GENRES.has(g.genre)).map((g) => ({ genre: g.genre as GenreId, awake: !!g.awake, stage: typeof g.stage === 'number' ? g.stage : undefined }));
    },
    async seen(id, action) { const q = seenRequest(id, action); await coreRequest('POST', q.path, q.body ?? {}, opt); },
    async collect(id): Promise<HeardResult> {
      const r = await coreRequest<HeardResult>('POST', `/v1/planets/saturn/orbs/${id}/collect`, {}, opt);
      if (!r.ok) throw Object.assign(new Error(r.error.code), { code: r.error.code, status: r.error.status });
      return r.value;
    },
    async ownVoices() { // GET /v1/me/works?state=posted (limit 88, cursor): the voices only; up to 3 pages
      const out: import('./interiorLayout').OwnVoice[] = []; let cursor: string | null = null;
      for (let page = 0; page < 3; page++) {
        const r: Awaited<ReturnType<typeof coreRequest<{ items: { id: string; kind: string; genre?: string; publishedAt: number | null; media: { t: string; src?: string; sec?: number; text?: string } }[]; nextCursor: string | null }>>> = await coreRequest('GET', `/v1/me/works?state=posted&limit=88${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, undefined, opt);
        if (!r.ok) break;
        for (const w of r.value.items) if (w.kind === 'voice' && w.publishedAt && w.media?.t === 'voice' && w.media.src && w.genre && GENRES.has(w.genre)) out.push({ id: w.id, genre: w.genre as GenreId, text: w.media.text ?? null, durationSec: w.media.sec ?? 0, postedAt: w.publishedAt, mediaUrl: w.media.src });
        cursor = r.value.nextCursor; if (!cursor) break;
      } return out;
    },
    async getOshi() { const r = await coreRequest<{ genres: GenreId[] }>('GET', '/v1/me/saturn/oshi-genres', undefined, opt); return r.ok ? r.value.genres : []; },
    async putOshi(ids) { const r = await coreRequest<{ genres: GenreId[] }>('PUT', '/v1/me/saturn/oshi-genres', { genres: ids }, opt); if (!r.ok) throw Object.assign(new Error(r.error.code), { code: r.error.code }); return r.value.genres; },
  };
}
