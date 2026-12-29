import { coreActive } from '@/lib/core/flag';
import { coreRequest } from '@/lib/core/request';
import type { CoreWork } from '@/lib/core/types';
import { mapWorkFail } from './coreWorks';
import type { WorkFailCode } from './store';

/**
 * "Fly it to its planet" ("とばす"): POST /v1/works/:id/post (apps/core/src/works/create.ts postWork). The core sets `posted_at` ONCE, there is no planet argument (the work's kind decides it) and the 88 hours
 * start from that moment (packages/core-types/src/flying.ts); the member's OWN works only (a collected one answers NOT_FOUND). Free (price 0): the price (8) is a later, separate choice.
 * Core off (the lab): an in-memory mock with the same answers (the second post of one id is ALREADY_POSTED), so the Moon's furniture can be walked through without a server.
 * The answers the Moon's furniture handles: NETWORK (offline), ALREADY_POSTED, PLAZA_FULL, PLANET_NOT_OPEN, NOT_FOUND, UNAUTHENTICATED; anything else is OTHER.
 */
export type PostFailCode = WorkFailCode | 'ALREADY_POSTED' | 'PLAZA_FULL' | 'STATE_CONFLICT';
export type PostResult = { ok: true; work: CoreWork | null; /** ms since the epoch: when the 88 hours end (null when the answer did not say) */ flyUntil: number | null } | { ok: false; code: PostFailCode };
export type PostOpts = { fetchImpl?: typeof fetch; baseUrl?: string; token?: () => string | null; devUser?: () => string | null; /** force the mock / the core regardless of the flag (tests) */ mode?: 'mock' | 'core' };

const mockPosted = new Set<string>();
export const resetMockPosted = () => mockPosted.clear();
/** the lab's picker hides what the mock has already posted */
export const mockHasPosted = (id: string) => mockPosted.has(id);
/** the lab can make "offline" happen (?postfail=network) */
let mockFail: PostFailCode | null = null;
export const setMockPostFail = (c: PostFailCode | null) => { mockFail = c; };

export async function postWork(id: string, o: PostOpts = {}): Promise<PostResult> {
  const core = o.mode ? o.mode === 'core' : coreActive();
  if (!core) {
    await new Promise((r) => setTimeout(r, 60));
    if (mockFail) return { ok: false, code: mockFail };
    if (mockPosted.has(id)) return { ok: false, code: 'ALREADY_POSTED' };
    mockPosted.add(id);
    return { ok: true, work: null, flyUntil: Date.now() + 88 * 3600_000 };
  }
  const r = await coreRequest<CoreWork>('POST', `/v1/works/${encodeURIComponent(id)}/post`, {}, o);
  if (r.ok) return { ok: true, work: r.value, flyUntil: r.value?.flyUntil ?? null };
  if (r.error.code === 'ALREADY_POSTED' || r.error.code === 'PLAZA_FULL' || r.error.code === 'STATE_CONFLICT') return { ok: false, code: r.error.code };
  return { ok: false, code: mapWorkFail(r.error).code };
}
