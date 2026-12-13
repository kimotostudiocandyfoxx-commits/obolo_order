'use client';

/**
 * client 2026-12-13 (ポーチ): the maker's PRIVATE 売上 page. Nobody else ever sees how many bought what (not on works,
 * shelves, trips or profiles): this page, the maker's own, is the only place the numbers live. Per work: picture, title,
 * sold, earned; the total; this month and all time.
 */
import { POUCH_WORDS, type PouchSalesView } from '@obolo/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getApi } from '@/lib/api';
import { MAGIC_SERIF } from '../player/controls';
import { POUCH_ART, POUCH_INK } from './Pouch';

const yen = (n: number) => n.toLocaleString('ja-JP');

export function PouchSales({ initial }: { initial?: PouchSalesView }) {
  const [view, setView] = useState<PouchSalesView | null>(initial ?? null);
  const [err, setErr] = useState<string | null>(null);
  const [span, setSpan] = useState<'month' | 'all'>('month');
  useEffect(() => {
    if (initial) return;
    void getApi()
      .pouchSales()
      .then(setView, (e: Error) => setErr(e.message || POUCH_WORDS.off));
  }, [initial]);
  const rows = (view?.works ?? []).filter((w) => (span === 'month' ? w.monthSold > 0 : w.sold > 0));
  return (
    <main className="relative min-h-[100dvh] overflow-hidden px-4 pb-16 pt-[calc(env(safe-area-inset-top)+18px)]" style={{ background: `radial-gradient(ellipse at 50% -10%, #2a3770 0%, ${POUCH_INK.night} 55%, #05060f 100%)`, color: POUCH_INK.cream }} data-testid="pouch-sales">
      <img src={POUCH_ART.sheet} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
      <div className="relative mx-auto max-w-[480px]">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-[13px] text-white/60">
            もどる
          </Link>
          <span className="text-[11px] text-white/45">ここはあなたにしか見えないよ</span>
        </div>
        <h1 className="mt-4 text-center text-[26px] tracking-[0.4em]" style={{ fontFamily: MAGIC_SERIF, color: POUCH_INK.gold, textShadow: `0 0 18px ${POUCH_INK.glow}66` }}>
          {POUCH_WORDS.earnings}
        </h1>
        {err && <div className="mt-6 text-center text-[13px] text-white/60">{err}</div>}
        {view && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {(['month', 'all'] as const).map((s) => {
                const on = span === s;
                const y = s === 'month' ? view.monthYen : view.totalYen;
                const n = s === 'month' ? view.monthSold : view.totalSold;
                return (
                  <button key={s} type="button" onClick={() => setSpan(s)} className="rounded-[14px] px-3 py-3 text-center transition-all" style={{ background: on ? `linear-gradient(175deg, ${POUCH_INK.navy}, ${POUCH_INK.night})` : 'rgba(255,240,210,.04)', boxShadow: on ? `0 0 0 1.5px ${POUCH_INK.gold}aa, 0 0 18px ${POUCH_INK.glow}22` : `0 0 0 1px ${POUCH_INK.gold}33` }} data-testid={`pouch-sales-${s}`}>
                    <div className="text-[11px] tracking-[0.3em]" style={{ fontFamily: MAGIC_SERIF, color: `${POUCH_INK.gold}cc` }}>
                      {s === 'month' ? POUCH_WORDS.thisMonth : POUCH_WORDS.allTime}
                    </div>
                    <div className="mt-1 text-[28px] font-bold leading-none" style={{ fontFamily: MAGIC_SERIF }}>
                      {yen(y)}
                      <span className="ml-0.5 text-[13px]">円</span>
                    </div>
                    <div className="mt-1 text-[11px] text-white/55">{POUCH_WORDS.sold(n)}</div>
                  </button>
                );
              })}
            </div>
            <ul className="mt-5 space-y-2" data-testid="pouch-sales-rows">
              {rows.map((w) => (
                <li key={`${w.kind}:${w.workId}`} className="flex items-center gap-3 rounded-[14px] p-2 pr-3" style={{ background: 'rgba(255,240,210,.05)', boxShadow: `0 0 0 1px ${POUCH_INK.gold}22` }}>
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[10px]" style={{ background: POUCH_INK.navy, boxShadow: `0 0 0 1px ${POUCH_INK.gold}55` }}>
                    {w.thumbUrl && <img src={w.thumbUrl} alt="" className="h-full w-full object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-bold" style={{ fontFamily: MAGIC_SERIF }}>
                      {w.title}
                    </div>
                    <div className="text-[11px] text-white/55">{POUCH_WORDS.sold(span === 'month' ? w.monthSold : w.sold)}</div>
                  </div>
                  <div className="text-right text-[17px] font-bold" style={{ fontFamily: MAGIC_SERIF, color: POUCH_INK.glow }}>
                    {yen(span === 'month' ? w.monthYen : w.yen)}
                    <span className="ml-0.5 text-[11px]">円</span>
                  </div>
                </li>
              ))}
              {!rows.length && <li className="py-8 text-center text-[13px] text-white/50">{span === 'month' ? '今月はまだ売れていないよ' : 'まだ売れていないよ。作品を「8円」にすると、ここに出てくるよ'}</li>}
            </ul>
            <div className="mt-6 rounded-[14px] px-4 py-3 text-[12px] leading-relaxed text-white/60" style={{ background: 'rgba(255,240,210,.04)' }}>
              売上は、ポーチとは別にとっておくよ。受け取り方（銀行への振込）は、準備ができたらお知らせするね。いまの売上：
              <span style={{ color: POUCH_INK.gold }}>{yen(view.earningsYen)}円</span>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
