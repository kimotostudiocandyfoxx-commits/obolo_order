import { coreRequest, type CoreRes, type CoreFail } from './request';

type Net = { baseUrl?: string; fetchImpl?: typeof fetch };
import { coreSession, type CoreSession } from './session';

/** Core-native login (design/spec/moon-core/CORE-TEST-ENV.md section 5): e-mail one-time code, sign-up only with an invite code. Nothing here logs the address, the code or the token. */
export const CODE_LENGTH = 6;
export const cleanCode = (s: string): string => s.replace(/\D/g, '').slice(0, CODE_LENGTH);
export const isEmailLike = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
/** invite codes look like ABCDE-FGHJK: letters/digits and hyphens; the core does the real check, this only trims what was typed */
export const cleanInvite = (s: string): string => s.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);

export type VerifyOut = { session: CoreSession; isNewAccount: boolean };

export async function requestCode(email: string, inviteCode?: string, net: Net = {}): Promise<CoreRes<{ ok: true; resendAfterSeconds: number }>> {
  const invite = inviteCode ? cleanInvite(inviteCode) : '';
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
