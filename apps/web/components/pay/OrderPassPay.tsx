'use client';

import { KONBINI_MIN_JPY, MONTHLY_GRANT_MANA, ORDER_PASSES, PAY_WORDS, type OrderPass, type PaymentView, type PayOptions, type PayProvider } from '@obolo/shared';
import { useEffect, useRef, useState } from 'react';
import { ApiError, getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { WALLET_CHANGED } from '@/components/ManaGemSheet';
import { GuardianPayCheck, payErrorWords, ProviderButtons } from './PayParts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const yen = (n: number) => n.toLocaleString('ja-JP');
const day = (iso: string) => new Date(iso).toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Tokyo' });

type Phase = { k: 'pick' } | { k: 'loading' } | { k: 'stripe' } | { k: 'confirming' } | { k: 'pending' } | { k: 'done'; view: PaymentView } | { k: 'error'; msg: string };

/**
 * Client 2026-11-29: Order passes — 1 / 2 / 3 / 6 / 12 months paid once (no auto-renewal), ¥88 a month, 88 mana a
 * month (the first at once). Stripe opens its Embedded Checkout here (card, PayPay, konbini from ¥176, bank transfer);
 * KOMOJU goes to its own page and comes back to /pay/return. Konbini and bank transfer are paid later: the pass starts
 * when the payment is confirmed. Under 18: the guardian check first (GuardianPayCheck).
 */
export function OrderPassPay({ onPaid, tone = 'amber' }: { onPaid?: (v: PaymentView) => void; tone?: 'amber' | 'sky' }) {
  const { me, setMe } = useAuth();
  const [opts, setOpts] = useState<PayOptions | null>(null);
  const [pass, setPass] = useState<OrderPass>(ORDER_PASSES[2]);
  const [phase, setPhase] = useState<Phase>({ k: 'pick' });
  const box = useRef<HTMLDivElement>(null);
  const destroy = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => destroy.current?.(), []);
  useEffect(() => {
    getApi()
      .payOptions()
      .then(setOpts)
      .catch(() => setOpts(null));
  }, [me?.payGuardianNeeded]);

  const paid = async (view: PaymentView) => {
    destroy.current?.();
    destroy.current = undefined;
    if (view.manaBalance != null) window.dispatchEvent(new CustomEvent(WALLET_CHANGED, { detail: { manaBalance: view.manaBalance } }));
    try {
      setMe(await getApi().me());
    } catch {
      /* the next load shows it */
    }
    setPhase({ k: 'done', view });
    onPaid?.(view);
  };

  const confirm = async (sessionId: string) => {
    setPhase({ k: 'confirming' });
    for (let i = 0; i < 8; i++) {
      try {
        const v = await getApi().confirmPayment(sessionId);
        if (v.status === 'paid') return void paid(v);
        if (v.status === 'awaiting') return setPhase({ k: 'pending' });
        if (v.status === 'failed' || v.status === 'expired') return setPhase({ k: 'error', msg: '支払いは完了していません' });
      } catch (e) {
        if (!(e instanceof ApiError && e.code === 'NOT_PAID')) return setPhase({ k: 'error', msg: payErrorWords(e) });
      }
      await sleep(1500);
    }
    setPhase({ k: 'pending' });
  };

  const buy = async (provider: PayProvider) => {
    setPhase({ k: 'loading' });
    try {
      const c = provider === 'komoju' ? await getApi().komojuCheckout({ kind: 'pass', id: pass.id }) : await getApi().passCheckout(pass.id);
      if (c.mode === 'demo') return void paid(c.result);
      if (c.mode === 'komoju') {
        window.location.assign(c.url);
        return;
      }
      const { loadStripe } = await import('@stripe/stripe-js');
      const stripe = await loadStripe(c.publishableKey);
      if (!stripe) throw new Error('Stripe を読み込めませんでした');
      const ec = await stripe.createEmbeddedCheckoutPage({ fetchClientSecret: async () => c.clientSecret, onComplete: () => void confirm(c.sessionId) });
      destroy.current = () => ec.destroy();
      setPhase({ k: 'stripe' });
      if (box.current) ec.mount(box.current);
    } catch (e) {
      setPhase({ k: 'error', msg: payErrorWords(e) });
    }
  };

  const back = () => {
    destroy.current?.();
    destroy.current = undefined;
    setPhase({ k: 'pick' });
  };
  const text = tone === 'amber' ? 'text-amber-50' : 'text-sky-50';
  const ring = tone === 'amber' ? 'border-amber-200/45' : 'border-sky-200/30';
  const left = opts?.monthLeftJpy;
  const guardian = opts?.guardianNeeded ?? me?.payGuardianNeeded;

  return (
    <div className={text} data-testid="order-pass-pay">
      {phase.k === 'pick' && (
        <>
          <ul className="grid grid-cols-2 gap-2">
            {ORDER_PASSES.map((p) => {
              const over = left != null && p.priceJpy > left;
              return (
                <li key={p.id} className={p.months === 12 ? 'col-span-2' : ''}>
                  <button
                    disabled={over}
                    onClick={() => setPass(p)}
                    aria-pressed={pass.id === p.id}
                    className={`w-full rounded-2xl border px-3 py-3 text-left disabled:opacity-35 ${pass.id === p.id ? 'border-amber-200 bg-amber-200/15' : `${ring} bg-white/[0.03]`}`}
                  >
                    <span className="block text-[15px] font-black">{p.months}か月</span>
                    <span className="block text-[13px] tabular-nums">{yen(p.priceJpy)}円</span>
                    <span className="block text-[10px] opacity-60">毎月{MONTHLY_GRANT_MANA}マナ</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[11px] leading-relaxed opacity-70">
            先払いで、自動では続きません。残りの期間や、続いている月額の更新日のあとに足されます。{PAY_WORDS.konbini}。コンビニと振込は、支払いが確認できてから始まります。
          </p>
          {left != null && <p className="mt-1 text-[11px] opacity-70">今月あと {yen(left)}円 まで支払えます</p>}
          <div className="mt-4">
            {guardian ? (
              <GuardianPayCheck tone={tone} />
            ) : (
              <>
                <p className="mb-2 text-center text-[13px]">
                  {pass.months}か月 {yen(pass.priceJpy)}円{pass.priceJpy < KONBINI_MIN_JPY ? '（コンビニ払いは選べません）' : ''}
                </p>
                <ProviderButtons komoju={!!opts?.komoju} onPick={(p) => void buy(p)} tone={tone} />
              </>
            )}
          </div>
        </>
      )}
      {phase.k === 'loading' && <p className="py-8 text-center text-sm tracking-widest opacity-70">用意しています……</p>}
      {phase.k === 'confirming' && <p className="py-8 text-center text-sm tracking-widest opacity-70">たしかめています……</p>}
      {phase.k === 'pending' && (
        <div className="py-6 text-center text-[13px] leading-relaxed">
          <p className="font-bold">{PAY_WORDS.pending}</p>
          <p className="mt-1 text-[11px] opacity-60">コンビニの払込票・振込先は、Stripeからのメールにもあります</p>
        </div>
      )}
      {phase.k === 'done' && (
        <div className="py-6 text-center">
          <p className="text-lg font-black">オーダーパス {pass.months}か月</p>
          {phase.view.orderUntil && <p className="mt-1 text-[13px]">{day(phase.view.orderUntil)}まで、Obolo Orderです</p>}
          {phase.view.manaAdded > 0 && <p className="mt-1 text-[13px] text-[color:var(--color-mana)]">＋{phase.view.manaAdded} マナ</p>}
        </div>
      )}
      {phase.k === 'error' && (
        <div className="py-6 text-center">
          <p className="text-sm font-bold text-rose-300">まだ支払えていません</p>
          <p className="mt-1 text-xs text-rose-200/80">{phase.msg}</p>
        </div>
      )}
      <div ref={box} className={phase.k === 'stripe' ? 'mt-3 overflow-hidden rounded-2xl bg-white' : 'hidden'} />
      {(phase.k === 'stripe' || phase.k === 'error') && (
        <button onClick={back} className="mt-3 w-full py-2 text-sm opacity-60">
          ほかの期間を選ぶ
        </button>
      )}
    </div>
  );
}
