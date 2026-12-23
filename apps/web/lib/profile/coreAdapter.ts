import { coreRequest, type CoreFail } from '@/lib/core/request';
import type { ErrorCode, Profile, ProfileAdapter, Res } from './adapter';
import type { ProfileInput } from './flow';

/**
 * The profile adapter over the core's HTTP API (GET / PUT /v1/me/profile, contract: design/spec/moon-core/PROFILE-CONTRACT.md). Same two calls as the localStorage mock.
 * The member's bearer token comes from lib/core/session.ts. The server's rules answer (tiers, birth lock, flags); this file only maps shapes and error codes.
 */
type Fetcher = { fetchImpl?: typeof fetch; baseUrl?: string; token?: () => string | null };

const KNOWN: ErrorCode[] = ['BAD_REQUEST', 'AGE_RESTRICTED', 'FEATURE_DISABLED', 'STATE_CONFLICT', 'UNAUTHENTICATED', 'RATE_LIMITED'];
/** the core's error -> the screen's error (field + stable reason travel along; unknown codes become BAD_REQUEST, no connection = NETWORK) */
export function mapError(e: CoreFail): { code: ErrorCode; field?: string; reason?: string } {
  if (e.status === 0 || e.code === 'UPSTREAM_UNAVAILABLE') return { code: 'NETWORK' };
  const code = (KNOWN as string[]).includes(e.code) ? (e.code as ErrorCode) : e.status === 401 ? 'UNAUTHENTICATED' : 'BAD_REQUEST';
  return { code, field: e.field, reason: e.reason };
}

/** the core's ProfileDto -> the screens' Profile (the core has no `maskId`: it is the proposed, hidden shirushi mask) */
export function fromCore(d: Omit<Profile, 'maskId'> & Partial<Pick<Profile, 'maskId'>>): Profile {
  return { ...d, maskId: null } as Profile;
}
/** the PUT body: the screens' ProfileInput minus the proposed `maskId` (the core's body is strict and refuses unknown keys) */
export function toCore(i: ProfileInput): Omit<ProfileInput, 'maskId'> {
  const { maskId, ...rest } = i;
  void maskId;
  return rest;
}

export function createCoreAdapter(o: Fetcher = {}): ProfileAdapter {
  const run = async (method: 'GET' | 'PUT', body?: unknown): Promise<Res<Profile>> => {
    const r = await coreRequest<Parameters<typeof fromCore>[0]>(method, '/v1/me/profile', body, o);
    return r.ok ? { ok: true, value: fromCore(r.value) } : { ok: false, error: mapError(r.error) };
  };
  return {
    get: () => run('GET'),
    put: (body) => run('PUT', toCore(body)),
  };
}

/**
 * Is the face (photo) path open on this core? `GET /v1/profile/options` says so from the server flags (FACE_PHOTO_ENABLED AND the legal gate). It is asked separately because
 * `permissions.facePhoto` of GET /v1/me/profile is false until a birth is stored, so a NEW account cannot read it from there before the birth step.
 */
export async function coreFacePhotoOpen(o: Fetcher = {}): Promise<boolean> {
  const r = await coreRequest<{ facePhoto?: boolean }>('GET', '/v1/profile/options', undefined, o);
  return r.ok && r.value.facePhoto === true;
}

/**
 * Should the profile flow offer the PHOTO path at all? Only when the core can use the photo: face photo open AND the figure generation job open (options.faceFigure; an older core
 * that does not say is treated as closed). Otherwise the member picks an animal or a mask and nothing waits for a figure job, so no screen can dead-end.
 */
export async function corePhotoPathOpen(o: Fetcher = {}): Promise<boolean> {
  const r = await coreRequest<{ facePhoto?: boolean; faceFigure?: boolean }>('GET', '/v1/profile/options', undefined, o);
  return r.ok && r.value.facePhoto === true && r.value.faceFigure === true;
}
