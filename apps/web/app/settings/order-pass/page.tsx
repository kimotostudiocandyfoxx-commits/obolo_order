'use client';

import { passValid } from '@obolo/shared';
import Link from 'next/link';
import { RequireAuth } from '@/components/RequireAuth';
import { OrderPassPay } from '@/components/pay/OrderPassPay';
import { useAuth } from '@/lib/auth';

/**
 * Client 2026-11-29: 〔設定〕→〔オーダーパスで先払いする・のばす〕 — a member (or an ended member) buys Order passes. They
 * stack onto the remaining pass time and onto the paid month of a running subscription.
 */
export default function OrderPassPage() {
  return (
    <RequireAuth>
      <OrderPass />
    </RequireAuth>
  );
}

const day = (iso: string) => new Date(iso).toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Tokyo' });

function OrderPass() {
  const { me } = useAuth();
  if (!me) return null;
  return (
    <main className="pt-safe pb-safe mx-auto min-h-svh max-w-md px-4 py-4 text-amber-50">
      <header className="flex items-center gap-2">
        <Link href="/settings" className="btn btn-ghost h-9 w-9 !p-0 text-lg" aria-label="もどる">
          ←
        </Link>
        <h1 className="text-lg font-black">オーダーパス</h1>
      </header>
      <p className="mt-4 text-[13px] leading-relaxed text-white/75">
        先払いで、その月のあいだObolo Orderです（1か月88円・毎月88マナ）。自動では続きません。終わると住人にもどり、作ったものは消えません。
      </p>
      {passValid(me) && <p className="mt-2 text-[14px] font-bold">いま：{day(me.orderUntil!)}まで</p>}
      <div className="mt-5 rounded-3xl border border-amber-200/30 bg-white/5 p-4">
        <OrderPassPay />
      </div>
      <Link href="/tokushoho" className="mt-4 inline-block text-[11px] text-white/55 underline underline-offset-4">
        特定商取引法に基づく表記
      </Link>
    </main>
  );
}
