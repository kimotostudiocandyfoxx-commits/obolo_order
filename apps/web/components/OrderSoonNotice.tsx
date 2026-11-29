'use client';

import { PAY_WORDS } from '@obolo/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

/**
 * Client 2026-11-29: an Order pass ends soon with nothing renewing it (Me.orderNotice: 3 days before, and on its last
 * day) — {bati} says 「そろそろ、オーダーの期限だよ」 once each, with 〔のばす〕 to the passes. The push of the same words
 * comes from the server (OrderPassService).
 */
export function OrderSoonNotice() {
  const { me, setMe } = useAuth();
  const path = usePathname();
  const [hidden, setHidden] = useState(false);
  const what = me?.orderNotice;
  if (!me || !what || hidden || path?.startsWith('/settings/order-pass') || path?.startsWith('/pay')) return null;
  const told = () => {
    setHidden(true);
    setMe({ ...me, orderNotice: null });
    void getApi()
      .orderNoticeTold(what)
      .catch(() => undefined);
  };
  return (
    <div className="pb-safe fixed inset-x-0 bottom-3 z-[350] flex justify-center px-4" role="status" data-testid="order-soon">
      <div className="w-full max-w-md rounded-3xl border border-amber-200/50 bg-[#1a1208]/95 px-4 py-3 text-amber-50 shadow-[0_0_30px_rgba(255,200,120,0.25)]">
        <p className="text-[11px] tracking-[0.3em] text-amber-200/70">{me.bati?.name ?? 'バティ'}</p>
        <p className="mt-0.5 text-[15px] leading-relaxed">{PAY_WORDS.soon}{what === 'today' ? '。今日で、おしまい' : ''}</p>
        <div className="mt-2 flex gap-2">
          <Link href="/settings/order-pass" onClick={told} className="flex-1 rounded-full bg-amber-200 py-2 text-center text-[13px] font-black text-[#2a1806]">
            のばす
          </Link>
          <button onClick={told} className="flex-1 rounded-full border border-amber-200/40 py-2 text-[13px]">
            あとで
          </button>
        </div>
      </div>
    </div>
  );
}
