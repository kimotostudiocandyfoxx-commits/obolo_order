'use client';

import { PAY_WORDS, type PaymentView } from '@obolo/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { WALLET_CHANGED } from '@/components/ManaGemSheet';
import { payErrorWords } from '@/components/pay/PayParts';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const yen = (n: number) => n.toLocaleString('ja-JP');
const day = (iso: string) => new Date(iso).toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Tokyo' });

/**
 * Client 2026-11-29: back from KOMOJU's hosted page (?p=<payment id>). The payment's state is asked a few times (the
 * server also asks KOMOJU, in case its webhook is late): paid → what it added; awaiting → it comes once paid.
 */
export default function PayReturnPage() {
  return (
    <RequireAuth>
      <Suspense fallback={null}>
        <PayReturn />
      </Suspense>
    </RequireAuth>
  );
}

function PayReturn() {
  const id = useSearchParams().get('p') ?? '';
  const { setMe } = useAuth();
  const [view, setView] = useState<PaymentView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let stop = false;
    (async () => {
      for (let i = 0; i < 10 && !stop; i++) {
        try {
          const v = await getApi().payment(id);
          if (stop) return;
          setView(v);
          if (v.status === 'paid') {
            if (v.manaBalance != null) window.dispatchEvent(new CustomEvent(WALLET_CHANGED, { detail: { manaBalance: v.manaBalance } }));
            setMe(await getApi().me());
            return;
          }
          if (v.status !== 'open') return;
        } catch (e) {
          setErr(payErrorWords(e));
          return;
        }
        await sleep(2000);
      }
    })();
    return () => {
      stop = true;
    };
  }, [id, setMe]);

  const what = view ? (view.kind === 'pass' ? `オーダーパス（${yen(view.amountJpy)}円）` : `マナジェム（${yen(view.amountJpy)}円）`) : '';
  return (
    <main className="pt-safe pb-safe mx-auto flex min-h-svh max-w-md flex-col items-center justify-center px-6 text-center text-sky-50">
      {err ? (
        <p className="text-sm text-rose-200">{err}</p>
      ) : !view || view.status === 'open' ? (
        <p className="text-sm tracking-widest text-sky-100/70">支払いをたしかめています……</p>
      ) : view.status === 'paid' ? (
        <>
          <p className="text-lg font-black">{what}</p>
          {view.manaAdded > 0 && <p className="mt-2 text-2xl font-black text-[color:var(--color-mana)]">＋{yen(view.manaAdded)} マナ</p>}
          {view.orderUntil && <p className="mt-2 text-[13px]">{day(view.orderUntil)}まで、Obolo Orderです</p>}
        </>
      ) : view.status === 'awaiting' ? (
        <p className="text-[14px] leading-relaxed">{PAY_WORDS.pending}</p>
      ) : (
        <p className="text-sm text-rose-200">支払いは完了していません</p>
      )}
      <Link href="/" className="mt-8 rounded-full border border-sky-200/50 px-8 py-3 tracking-[0.2em]">
        もどる
      </Link>
    </main>
  );
}
