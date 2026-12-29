import { coreRequest, type CoreFail } from '@/lib/core/request';
import type { ErrorCode, Profile, ProfileAdapter, Res } from './adapter';
import type { ProfileInput } from './flow';
import { isRobeId } from './robePattern';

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
export function fromCore(d: Omit<Profile, 'maskId' | 'avatarLook'> & Partial<Pick<Profile, 'maskId' | 'avatarLook'>>, fallbackLook: Profile['avatarLook'] = null, fallbackRobe: Profile['avatarRobe'] = null): Profile {
  return { ...d, maskId: null, avatarLook: d.avatarLook ?? (d.avatar?.kind === 'animal' ? fallbackLook : null), avatarRobe: d.avatarRobe ?? (d.avatar?.kind === 'animal' ? fallbackRobe : null) } as Profile;
}
/**
 * An older core (before the avatar_look column, migration 0021) refuses the unknown body field `avatarLook` (strict body) and never returns it. `GET /v1/profile/options` says whether this core
 * knows looks (`avatarLooks`); until it does, the look is kept on this device only (localStorage) so the member's own screens still show their choice; friends see ふつう. See PROFILE-FLOW.md.
 */
const LOOK_KEY = 'obolo.profile.look.v1';
export const localLook = {
  get: (): Profile['avatarLook'] => { try { const v = localStorage.getItem(LOOK_KEY); return v === 'soft' || v === 'normal' || v === 'bold' ? v : null; } catch { return null; } },
  set: (v: Profile['avatarLook']) => { try { if (v) localStorage.setItem(LOOK_KEY, v); else localStorage.removeItem(LOOK_KEY); } catch { /* private mode */ } },
};
/** the same for the robe pattern (migration 0022, `avatarRobes` of the options): an older core refuses `avatarRobe`, so the robe is then kept on this device only */
const ROBE_KEY = 'obolo.profile.robe.v1';
export const localRobe = {
  get: (): Profile['avatarRobe'] => { try { const v = localStorage.getItem(ROBE_KEY); return isRobeId(v) ? v : null; } catch { return null; } },
  set: (v: Profile['avatarRobe']) => { try { if (v) localStorage.setItem(ROBE_KEY, v); else localStorage.removeItem(ROBE_KEY); } catch { /* private mode */ } },
};
/** the PUT body: the screens' ProfileInput minus the proposed `maskId` (the core's body is strict and refuses unknown keys). `classic` is never sent: absent = classic (the PUT replaces the whole profile) */
export function toCore(i: ProfileInput, withLook = true, withRobe = true): Omit<ProfileInput, 'maskId'> {
  const { maskId, avatarLook, avatarRobe, ...rest } = i;
  void maskId;
  return { ...rest, ...(withLook && avatarLook ? { avatarLook } : {}), ...(withRobe && avatarRobe && avatarRobe !== 'classic' ? { avatarRobe } : {}) };
}

export function createCoreAdapter(o: Fetcher = {}): ProfileAdapter {
  let caps: Promise<{ looks: boolean; robes: boolean }> | null = null;
  // asked once per adapter, and only a SUCCESSFUL answer is kept (a failed one is asked again at the next PUT, so a network blip never turns the look / robe off for good)
  const knows = () => {
    if (caps) return caps;
    const p = coreRequest<{ avatarLooks?: unknown; avatarRobes?: unknown }>('GET', '/v1/profile/options', undefined, o).then((r) => { if (!r.ok) caps = null; return { looks: r.ok && Array.isArray(r.value.avatarLooks), robes: r.ok && Array.isArray(r.value.avatarRobes) }; });
    caps = p;
    return p;
  };
  const run = async (method: 'GET' | 'PUT', body?: unknown): Promise<Res<Profile>> => {
    const r = await coreRequest<Parameters<typeof fromCore>[0]>(method, '/v1/me/profile', body, o);
    return r.ok ? { ok: true, value: fromCore(r.value, localLook.get(), localRobe.get()) } : { ok: false, error: mapError(r.error) };
  };
  return {
    get: () => run('GET'),
    put: async (body) => {
      const k = await knows();
      const r = await run('PUT', toCore(body, k.looks, k.robes));
      if (r.ok && !k.looks) { localLook.set(body.avatar.kind === 'animal' ? body.avatarLook ?? null : null); if (body.avatar.kind === 'animal') r.value.avatarLook = body.avatarLook ?? null; }
      if (r.ok && !k.robes) { const rb = body.avatar.kind === 'animal' && body.avatarRobe && body.avatarRobe !== 'classic' ? body.avatarRobe : null; localRobe.set(rb); r.value.avatarRobe = rb; }
      return r;
    },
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
