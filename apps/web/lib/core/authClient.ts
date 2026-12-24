import { coreRequest, type CoreRes, type CoreFail } from './request';

type Net = { baseUrl?: string; fetchImpl?: typeof fetch };
import { coreSession, type CoreSession } from './session';

/** Core-native login (design/spec/moon-core/CORE-TEST-ENV.md section 5): e-mail one-time code, sign-up only with an invite code. Nothing here logs the address, the code or the token. */
export const CODE_LENGTH = 6;
export const cleanCode = (s: string): string => s.replace(/\D/g, '').slice(0, CODE_LENGTH);
export const isEmailLike = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
/**
 * Invite codes: the SAME normalisation as the core (apps/core/src/auth/invites.ts normalizeInvite): upper case, no spaces or hyphens, O -> 0, I / L -> 1;
 * 10 characters of the Crockford alphabet (0-9 A-Z without I L O U). The server never says whether a code is valid, so the screen checks the shape itself.
 */
export const INVITE_LENGTH = 10;
export const inviteChars = (s: string): string => s.normalize('NFKC').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-HJKMNP-TV-Z]/g, '').slice(0, INVITE_LENGTH);
/** what is shown in the field while typing / after a paste: XXXXX-XXXXX */
export const formatInvite = (s: string): string => { const c = inviteChars(s); return c.length > 5 ? `${c.slice(0, 5)}-${c.slice(5)}` : c; };
/** a complete code shape (10 valid characters); the core does the real check */
export const inviteShapeOk = (s: string): boolean => inviteChars(s).length === INVITE_LENGTH;
export const cleanInvite = formatInvite;

export type LoginMode = 'new' | 'back';
/** the send button: a first-timer needs a valid-looking e-mail AND a complete invite code; a returning member needs only the e-mail */
export const canSend = (mode: LoginMode, email: string, invite: string): boolean => isEmailLike(email) && (mode === 'back' || inviteShapeOk(invite));
const MODE_KEY = 'obolo.core.loginMode';
export const rememberedMode = (store: Pick<Storage, 'getItem'> | null = (() => { try { return localStorage; } catch { return null; } })()): LoginMode | null => { try { const v = store?.getItem(MODE_KEY); return v === 'new' || v === 'back' ? v : null; } catch { return null; } };
export const rememberMode = (m: LoginMode, store: Pick<Storage, 'setItem'> | null = (() => { try { return localStorage; } catch { return null; } })()): void => { try { store?.setItem(MODE_KEY, m); } catch { /* private mode */ } };

export type VerifyOut = { session: CoreSession; isNewAccount: boolean };

export async function requestCode(email: string, inviteCode?: string, net: Net = {}): Promise<CoreRes<{ ok: true; resendAfterSeconds: number }>> {
  const invite = inviteCode && inviteShapeOk(inviteCode) ? formatInvite(inviteCode) : '';
  return coreRequest('POST', '/v1/auth/code/request', { email: email.trim(), ...(invite ? { inviteCode: invite } : {}) }, { ...net, token: () => null });
}

export async function verifyCode(email: string, code: string, net: Net = {}): Promise<CoreRes<VerifyOut>> {
  const r = await coreRequest<{ token: string; expiresAt: string; userId: string; isNewAccount: boolean }>('POST', '/v1/auth/code/verify', { email: email.trim(), code: cleanCode(code) }, { ...net, token: () => null });
  if (!r.ok) return r;
  const session = { token: r.value.token, expiresAt: r.value.expiresAt, userId: r.value.userId };
  coreSession.set(session);
  return { ok: true, value: { session, isNewAccount: r.value.isNewAccount } };
}

/** revokes the session on the core (best effort) and always forgets it here */
export async function logout(net: Net = {}): Promise<void> {
  try { await coreRequest('POST', '/v1/auth/logout', {}, net); } finally { coreSession.clear(); }
}

export type LoginReason = 'email' | 'code' | 'wait' | 'network' | 'other';
/** the one short reason a screen words itself (the core's answers to a bad code, a bad invite and an unknown address are all the same on purpose) */
export function loginReason(e: CoreFail): LoginReason {
  if (e.status === 0 || e.code === 'UPSTREAM_UNAVAILABLE') return 'network';
  if (e.code === 'RATE_LIMITED') return 'wait';
  if (e.code === 'UNAUTHENTICATED') return 'code';
  if (e.field === 'email') return 'email';
  return 'other';
}

// ---- invite LINKS (/join/<code>): the app is invite-only, the invite is a link ---------------------------------------------------------------
/** what a pasted thing is: a whole link (https://…/join/XXXXX-XXXXX), a code with or without the hyphen, any case, with spaces. Returns the hyphenated code or null. */
export function inviteFromPaste(raw: string): string | null {
  const m = raw.match(/\/join\/([^/?#\s]+)/i);
  let src = m ? m[1] : raw;
  try { src = decodeURIComponent(src); } catch { /* keep as is */ }
  const c = src.normalize('NFKC').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return /^[0-9A-HJKMNP-TV-Z]{10}$/.test(c) ? formatInvite(c) : null;
}
export type InvitePreview = { valid: boolean; expired: boolean; used: boolean; inviterName: string | null; mana: number };
/** a read-only look at the link: it never uses it up. A network trouble is `null` (the screen says つながらないよ, it does not call the link bad). */
export async function previewInvite(code: string, net: Net = {}): Promise<InvitePreview | null> {
  const r = await coreRequest<InvitePreview>('GET', `/v1/auth/invite/preview?c=${encodeURIComponent(inviteChars(code))}`, undefined, { ...net, token: () => null });
  return r.ok ? r.value : null;
}
const PENDING_KEY = 'obolo.core.joinCode';
/** the invite of this tab (sessionStorage, never localStorage, never sent anywhere but the sign-up request); it survives a reload and the round trip to the mail app */
export const pendingInvite = {
  get(store: Pick<Storage, 'getItem'> | null = (() => { try { return sessionStorage; } catch { return null; } })()): string | null { try { return inviteFromPaste(store?.getItem(PENDING_KEY) ?? ''); } catch { return null; } },
  set(code: string, store: Pick<Storage, 'setItem'> | null = (() => { try { return sessionStorage; } catch { return null; } })()): void { try { store?.setItem(PENDING_KEY, formatInvite(code)); } catch { /* private mode */ } },
  clear(store: Pick<Storage, 'removeItem'> | null = (() => { try { return sessionStorage; } catch { return null; } })()): void { try { store?.removeItem(PENDING_KEY); } catch { /* private mode */ } },
};
