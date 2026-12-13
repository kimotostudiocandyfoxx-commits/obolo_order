'use client';

/**
 * client 2026-12-13 — the ポーチ and the 8-yen market, clickable without signing in (this browser's demo pouch: nothing real
 * is bought). On the Mars trip's own painted canyon, so the pouch is judged next to the world it lives in:
 *  - the glowing bag (top left) → the open pouch: what is in it, 〔チャージ〕 (88 / 888 / 8,888), 〔売上〕, the last moves;
 *  - a ムーフォー for sale flies in with the gold 8, opens with its 予告 and 〔8円で観る〕 (the first time: one yes);
 *  - the maker's private 売上 page; a quiet private notice of a sale.
 * /lab/pouch
 */
import type { PouchSalesView, PouchView } from '@obolo/shared';
import { useEffect, useState } from 'react';
import { MAGIC_SERIF } from '@/components/player/controls';
import { BuyButton, Mark8, POUCH_EVENT, POUCH_INK, PouchButton, PouchSheet } from '@/components/pouch/Pouch';
import { PouchSales } from '@/components/pouch/PouchSales';
import { getApi } from '@/lib/api';

const WORK = { id: 'lab-pouch-1', title: '夜の峡谷をぬけて', maker: 'ゆずは', clip: '/planets/mars-film/loop-low.mp4', poster: '/planets/mars-film/loop-low.webp', rider: '/planets/mars-rider/cast-mikie.webp' };

export default function Page() {
  const [view, setView] = useState<PouchView | null>(null);
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(false);
  const [owned, setOwned] = useState(false);
  const [tab, setTab] = useState<'trip' | 'sales'>('trip');
  const [sales, setSales] = useState<PouchSalesView | null>(null);
  const [notice, setNotice] = useState(false);
  const load = () => void getApi().pouch().then((v) => setView({ ...v, on: true }));
  useEffect(() => {
    load();
    void getApi().pouchSales().then(setSales);
    window.addEventListener(POUCH_EVENT, load);
    const t = setTimeout(() => setDetail(true), 2200);
    return () => {
      window.removeEventListener(POUCH_EVENT, load);
      clearTimeout(t);
    };
  }, []);

  if (tab === 'sales' && sales)
    return (
      <div>
        <PouchSales initial={sales} />
        <button type="button" onClick={() => setTab('trip')} className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-full px-4 py-2 text-[12px] text-white/70" style={{ background: 'rgba(0,0,0,.5)' }}>
          旅にもどる
        </button>
      </div>
    );

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-black" data-testid="lab-pouch">
      <video src={WORK.clip} poster={WORK.poster} autoPlay muted loop playsInline className="absolute inset-0 h-full w-full object-cover" />
      <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(20,6,2,.35), transparent 30%, transparent 60%, rgba(10,4,2,.55))' }} />

      {/* the lanes' words, as on the trip */}
      <div className="pointer-events-none absolute inset-x-0 flex justify-center gap-2" style={{ top: 'calc(env(safe-area-inset-top) + 22px)' }}>
        {['いま流行り', 'あなたにおすすめ', 'まだ知らない人'].map((l, i) => (
          <span key={l} className="rounded-full px-2.5 py-0.5 text-[11px] tracking-[0.14em]" style={{ fontFamily: MAGIC_SERIF, color: i === 1 ? '#fff7e8' : 'rgba(255,240,220,.5)', background: i === 1 ? 'linear-gradient(90deg, transparent, #4a160acc 18%, #4a160acc 82%, transparent)' : 'transparent' }}>
            {l}
          </span>
        ))}
      </div>

      {view && <PouchButton view={view} onOpen={() => setOpen(true)} className="absolute left-3" style={{ top: 'calc(env(safe-area-inset-top) + 64px)', zIndex: 10 }} />}

      {/* a ムーフォー for sale, flying in (the gold 8 from the start) */}
      {!detail && (
        <button type="button" onClick={() => setDetail(true)} className="absolute left-1/2 top-[44%] w-[34vw] max-w-[180px] -translate-x-1/2" style={{ animation: 'lab-fly 2.2s cubic-bezier(.2,.8,.3,1) both' }}>
          <img src={WORK.rider} alt="" className="w-full" style={{ filter: 'drop-shadow(0 0 12px #ffb46a)' }} />
          <Mark8 size={28} className="absolute right-[4%] top-[2%]" style={{ filter: `drop-shadow(0 0 6px ${POUCH_INK.glow})` }} />
        </button>
      )}

      {detail && (
        <div className="absolute inset-0 flex items-end justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+5vh)]" style={{ zIndex: 9, background: 'linear-gradient(180deg, transparent 0%, rgba(10,4,2,.55) 55%)' }}>
          <div className="w-full max-w-[420px] rounded-[14px] p-2.5" style={{ background: 'linear-gradient(170deg, #3a1408f2, #120604f2)', boxShadow: '0 0 0 1.5px #ffcf8a, 0 0 0 4px #4a160a' }} data-testid="lab-pouch-detail">
            <div className="relative aspect-video overflow-hidden rounded-[10px]">
              <video src={WORK.clip} poster={WORK.poster} autoPlay muted loop playsInline className="h-full w-full object-cover" />
              {!owned && (
                <span className="absolute left-2 top-2 rounded-full px-2.5 py-0.5 text-[11px] tracking-[0.3em]" style={{ fontFamily: MAGIC_SERIF, color: '#fff4dc', background: 'rgba(13,20,48,.82)', boxShadow: '0 0 0 1px #f2c66d99' }}>
                  予告
                </span>
              )}
            </div>
            <div className="mt-2.5 flex items-center gap-2.5 px-1">
              <img src={WORK.rider} alt="" className="h-11 w-11 object-contain" />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] tracking-[0.22em]" style={{ color: '#ffcf8a', fontFamily: MAGIC_SERIF }}>
                  あなたにおすすめ
                </div>
                <div className="truncate text-[17px] font-bold leading-tight text-[#fff6e6]" style={{ fontFamily: MAGIC_SERIF }}>
                  {WORK.title}
                </div>
                <div className="truncate text-[12px] text-white/70">{WORK.maker}</div>
              </div>
            </div>
            {owned ? (
              <div className="mt-3 rounded-full py-3 text-center text-[14px]" style={{ fontFamily: MAGIC_SERIF, color: POUCH_INK.glow, border: `1px solid ${POUCH_INK.gold}77` }}>
                観られるようになったよ
              </div>
            ) : (
              <div className="mt-3 px-1">
                <BuyButton kind="planet_post" workId={WORK.id} className="w-full" onOwned={() => setOwned(true)} onShort={() => setOpen(true)} />
              </div>
            )}
            <div className="mt-2 flex items-center gap-2 px-1 pb-1">
              <button type="button" className="min-h-[44px] flex-1 rounded-full text-[14px] text-white/80" style={{ border: '1px solid rgba(255,240,220,.28)' }}>
                いらない
              </button>
              <button type="button" className="min-h-[44px] flex-[1.4] rounded-full text-[15px] font-bold" style={{ background: 'linear-gradient(180deg, #ffcf8a, #e0703a)', color: '#4a160a' }}>
                あとで見る
              </button>
            </div>
          </div>
        </div>
      )}

      {/* lab only: the other screens */}
      <div className="absolute right-3 flex flex-col gap-1.5" style={{ top: 'calc(env(safe-area-inset-top) + 64px)', zIndex: 10 }}>
        <button type="button" onClick={() => setTab('sales')} className="rounded-full px-3 py-1.5 text-[11px] text-white/80" style={{ background: 'rgba(0,0,0,.45)' }} data-testid="lab-pouch-sales">
          売上ページ
        </button>
        <button
          type="button"
          onClick={() => {
            setNotice(true);
            setTimeout(() => setNotice(false), 3200);
          }}
          className="rounded-full px-3 py-1.5 text-[11px] text-white/80"
          style={{ background: 'rgba(0,0,0,.45)' }}
          data-testid="lab-pouch-notice"
        >
          売れたお知らせ
        </button>
      </div>
      {notice && (
        <div className="absolute inset-x-4 flex justify-center" style={{ top: 'calc(env(safe-area-inset-top) + 12px)', zIndex: 20, animation: 'lab-drop .4s ease-out' }}>
          <div className="max-w-[360px] rounded-[14px] px-4 py-2.5 text-[13px]" style={{ fontFamily: MAGIC_SERIF, color: POUCH_INK.cream, background: `${POUCH_INK.night}ee`, boxShadow: `0 0 0 1px ${POUCH_INK.gold}77` }}>
            <span style={{ color: POUCH_INK.gold }}>売上</span>　『雲の上のドライブ』が売れました
          </div>
        </div>
      )}

      {open && view && <PouchSheet view={view} onClose={() => setOpen(false)} onChange={(v) => setView({ ...v, on: true })} tester />}
      <style>{`@keyframes lab-fly{0%{transform:translate(-50%,-60%) scale(.15);opacity:0}100%{transform:translate(-50%,0) scale(1);opacity:1}}@keyframes lab-drop{0%{transform:translateY(-20px);opacity:0}100%{transform:none;opacity:1}}`}</style>
    </main>
  );
}
