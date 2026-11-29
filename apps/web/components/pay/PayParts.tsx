'use client';

import { PAY_WORDS, type PayProvider } from '@obolo/shared';
import { useState } from 'react';
import { ApiError, getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/**
 * Client 2026-11-29 (more ways to pay): the small parts every pay screen shares — the under-18 guardian check, the
 * choice between Stripe and KOMOJU, and the plain words for a refused payment.
 */

/** the words for a payment the server refused (its own plain message for the cap, the ceiling, the guardian check) */
export function payErrorWords(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'MINOR_MONTHLY_CAP') return PAY_WORDS.minorCap;
    if (e.code === 'MANA_CEILING') return PAY_WORDS.ceiling;
    if (e.code === 'GUARDIAN_CONSENT_REQUIRED') return PAY_WORDS.guardianNeeded;
    if (e.code === 'PAYMENT_PENDING') return PAY_WORDS.pending;
    if (e.code === 'KOMOJU_OFF') return 'この支払い方法は、今は使えません';
    return e.message;
  }
  return e instanceof Error ? e.message : String(e);
}

/** under 18, before the first payment: 「保護者の人の同意を得ています」 (kept once on the server) */
export function GuardianPayCheck({ tone = 'sky' }: { tone?: 'sky' | 'amber' }) {
  const { setMe } = useAuth();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ring = tone === 'amber' ? 'border-amber-200/50 text-amber-50' : 'border-sky-200/40 text-sky-50';
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      setMe(await getApi().payGuardian());
    } catch (e) {
      setErr(payErrorWords(e));
      setBusy(false);
    }
  };
  return (
    <div className={`rounded-2xl border ${ring} bg-white/[0.04] px-4 py-4 text-[13px] leading-relaxed`} data-testid="pay-guardian">
      <p>18さい未満の人は、支払う前に、保護者の人に聞いてね。1か月に支払えるのは、8,888円までです。</p>
      <label className="mt-3 flex items-center gap-2.5">
        <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} className="h-5 w-5 accent-amber-300" />
        <span className="font-bold">{PAY_WORDS.guardian}</span>
      </label>
      <button disabled={!on || busy} onClick={() => void save()} className="mt-3 w-full rounded-full border border-white/40 py-2.5 tracking-[0.2em] disabled:opacity-40">
        つぎへ
      </button>
      {err && <p className="mt-2 text-xs text-rose-200/80">{err}</p>}
    </div>
  );
}

/** 〔カード・PayPay・コンビニ・振込〕 (Stripe) and 〔キャリア決済・電子マネーなど〕 (KOMOJU, only when it is on) */
export function ProviderButtons({ komoju, disabled, onPick, tone = 'sky' }: { komoju: boolean; disabled?: boolean; onPick: (p: PayProvider) => void; tone?: 'sky' | 'amber' }) {
  const main = tone === 'amber' ? 'border-amber-100/90 bg-gradient-to-b from-[#f6dc9a] via-[#d9a94e] to-[#9c6a1f] text-[#2a1806]' : 'border-sky-100 bg-sky-100 text-[#0b1020]';
  const sub = tone === 'amber' ? 'border-amber-200/60 text-amber-100' : 'border-sky-200/50 text-sky-100';
  return (
    <div className="flex flex-col gap-2">
      <button disabled={disabled} onClick={() => onPick('stripe')} className={`w-full rounded-full border py-3 text-[14px] font-black tracking-[0.08em] disabled:opacity-40 ${main}`}>
        {PAY_WORDS.stripe}
      </button>
      {komoju && (
        <button disabled={disabled} onClick={() => onPick('komoju')} className={`w-full rounded-full border py-3 text-[14px] font-bold tracking-[0.08em] disabled:opacity-40 ${sub}`}>
          {PAY_WORDS.komoju}
        </button>
      )}
    </div>
  );
}
