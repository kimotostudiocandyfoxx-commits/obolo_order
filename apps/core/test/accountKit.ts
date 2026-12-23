import { createHmac } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { MemoryMailSender } from '../src/auth/mail';
import { mintInvites } from '../src/auth/invites';
import { loginCodes } from '../src/db/schema';
import { FakeMediaBackend } from '../src/media/backend';
import { makeWorld, testConfig } from './setup';

export const PEPPER = 'p'.repeat(40);
export const ADMIN_TOKEN = 'a'.repeat(48);
export const hm = (scope: string, v: string) => createHmac('sha256', PEPPER).update(`${scope}:${v}`).digest('hex');

/** a world with e-mail login (invite-only sign-up), dev login, memory mail, a fake bucket and an admin token */
export async function accountWorld(o: Record<string, string> = {}) {
  const mail = new MemoryMailSender();
  const backend = new FakeMediaBackend();
  const w = await makeWorld({
    cfg: testConfig({ AUTH_NATIVE_ENABLED: 'true', AUTH_SIGNUP_ENABLED: 'true', AUTH_PEPPER: PEPPER, PROFILE_WRITE_ENABLED: 'true', ADMIN_TOKEN, AUTH_RESEND_SECONDS: '10', ...o }),
    mail, backend, start: '2026-12-22T09:00:00Z',
  });
  const post = (url: string, payload: unknown, headers: Record<string, string> = {}) => w.app.inject({ method: 'POST', url, payload: payload as object, headers });
  const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
  const as = (token: string) => ({
    get: (url: string) => w.app.inject({ method: 'GET', url, headers: bearer(token) }),
    post: (url: string, payload: unknown = {}) => w.app.inject({ method: 'POST', url, payload: payload as object, headers: bearer(token) }),
    del: (url: string) => w.app.inject({ method: 'DELETE', url, headers: bearer(token) }),
  });
  const mint = async (count = 1) => mintInvites(w.db, { pepper: PEPPER, count, now: w.clock(), test: true });
  /** log in (creating the account the first time); returns the token and the user id */
  const login = async (email: string, ua?: string) => {
    const [inv] = await mint();
    await post('/v1/auth/code/request', { email, inviteCode: inv });
    const code = mail.lastCode(email)!;
    const r = await post('/v1/auth/code/verify', { email, code }, ua ? { 'user-agent': ua } : {});
    if (r.statusCode !== 200) throw new Error(`login failed ${r.statusCode} ${r.body}`);
    const b = r.json() as { token: string; userId: string };
    w.advance(11_000); // the resend window
    return { token: b.token, userId: b.userId };
  };
  /** asks for a fresh code for an address that already has an account */
  const loginAgain = async (email: string) => {
    await post('/v1/auth/code/request', { email });
    const r = await post('/v1/auth/code/verify', { email, code: mail.lastCode(email)! });
    w.advance(11_000);
    return r;
  };
  const admin = (method: 'GET' | 'POST', url: string, payload?: unknown, token = ADMIN_TOKEN) =>
    w.app.inject({ method, url, payload: payload === undefined && method === 'POST' ? {} : (payload as object | undefined), headers: { 'x-admin-token': token } });
  const forceCode = (email: string, code: string) => w.db.update(loginCodes).set({ codeHash: hm('code', `${hm('email', email)}:${code}`) }).where(eq(loginCodes.emailHash, hm('email', email)));
  return { w, mail, backend, post, bearer, as, mint, login, loginAgain, admin, forceCode };
}
