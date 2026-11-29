'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ApiError, getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/**
 * /review — the payment providers' review login (PayPay via Stripe asks for a username and a password to reach the
 * payment screen). Signs in the one reviewer account (API POST /auth/review-login, auth/reviewer.ts) and goes to the
 * Eclipse (/eclipse), where the real Stripe Embedded Checkout for the 88 yen Order shows.
 */
export default function ReviewLoginPage() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await getApi().reviewLogin(username.trim(), password);
      signIn(r.token, r.user);
      router.replace('/eclipse');
    } catch (e) {
      const c = e instanceof ApiError ? e.code : '';
      setErr(
        c === 'REVIEW_LOGIN_INVALID'
          ? 'ユーザー名かパスワードが違います（Wrong username or password）'
          : c === 'RATE_LIMITED'
            ? 'しばらく待ってから、もう一度お試しください（Too many tries, please wait）'
            : c === 'NOT_FOUND'
              ? '審査用ログインは現在使えません（Review login is not available）'
              : 'エラーが起きました（Something went wrong）',
      );
      setBusy(false);
    }
  };

  const field = 'w-full rounded-lg border border-white/25 bg-black/60 px-4 py-3 text-white outline-none focus:border-white/60';
  return (
    <main className="pt-safe pb-safe flex min-h-svh flex-col items-center bg-black px-6 py-12 text-white">
      <h1 className="text-lg font-semibold">審査用ログイン（Review login）</h1>
      <p className="mt-3 max-w-xs text-center text-xs leading-relaxed text-white/60">
        このアカウントは決済審査のためのものです。
        <br />
        This account is for payment review only.
      </p>
      <form onSubmit={submit} className="mt-8 flex w-full max-w-xs flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          <span>
            ユーザー名 <span className="text-white/50">(Username)</span>
          </span>
          <input className={field} style={{ fontSize: 16 }} name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span>
            パスワード <span className="text-white/50">(Password)</span>
          </span>
          <input className={field} style={{ fontSize: 16 }} name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="mt-2 rounded-lg bg-white px-4 py-3 font-semibold text-black disabled:opacity-40" disabled={busy || !username || !password}>
          {busy ? '……' : 'ログイン（Log in）'}
        </button>
      </form>
      {err && <p className="mt-4 max-w-xs text-center text-sm text-red-300">{err}</p>}
    </main>
  );
}
