'use client';

import { useEffect, useState } from 'react';
import { goodsKindOfWork } from '@/lib/planetTemplate/five';
import { GOODS_SHOW_MS, goodsPriceText, type GoodsShowItem } from '@/lib/planetTemplate/goodsShow';
import { castOfWork, castPicture } from '@/lib/planetTemplate/castWorks';
import { tapVoice } from '@/lib/planetTemplate/castAudio';
import { GoodsMock } from './five/GoodsMock';

/**
 * Client 2026-12-04 (M-R412): Uranus's ▶ — a goods show. From the shop's shelf (the bottom of the screen) the goods come
 * forward one at a time, turning once, with their name and maker (the price when the item has one), GOODS_SHOW_MS each,
 * then the next; after the last, the show ends by itself. A tap stops it and opens that item (onPick). ■ stops it.
 */
export function GoodsShow({ items, onPick, onEnd }: { items: GoodsShowItem[]; onPick: (it: GoodsShowItem) => void; onEnd: (finished: boolean) => void }) {
  const [n, setN] = useState(0);
  const it = items[n];
  useEffect(() => {
    if (!items.length) {
      onEnd(true);
      return;
    }
    if (it) tapVoice('uranus', it.work, 1);
    const t = setTimeout(() => (n + 1 >= items.length ? onEnd(true) : setN(n + 1)), GOODS_SHOW_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, items.length]);
  if (!it) return null;
  const cast = castOfWork(it.work)?.cast;
  const art = cast ? castPicture(cast, 'uranus') : (it.work.thumbUrl ?? it.work.url ?? null);
  const price = goodsPriceText(it.work);
  return (
    <div className="absolute inset-0 z-[150] flex flex-col items-center justify-end bg-gradient-to-b from-black/10 via-black/45 to-black/80 pb-[calc(48px+env(safe-area-inset-bottom))]" data-testid="goods-show" data-n={n}>
      <style>{`
@keyframes goodsIn{0%{transform:translateY(46%) scale(.35) rotateY(0deg);opacity:0}35%{opacity:1}70%{transform:translateY(0) scale(1.04) rotateY(360deg)}100%{transform:translateY(0) scale(1) rotateY(360deg);opacity:1}}
@keyframes goodsTag{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes goodsBar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
`}</style>
      <button
        type="button"
        key={it.work.id}
        className="flex flex-col items-center [perspective:900px]"
        onClick={(e) => {
          e.stopPropagation();
          onPick(it);
        }}
        data-testid="goods-show-item"
      >
        <div style={{ animation: 'goodsIn 1.1s cubic-bezier(.2,.9,.3,1.05) both', filter: 'drop-shadow(0 10px 24px rgba(0,0,0,.55))' }}>
          {cast ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={art ?? ''} alt="" draggable={false} className="h-[240px] w-[240px] object-contain" />
          ) : (
            <GoodsMock kind={goodsKindOfWork(it.work)} art={art} width={240} />
          )}
        </div>
        <div className="mt-4 text-center" style={{ animation: 'goodsTag .5s .5s ease-out both' }}>
          <div className="text-[22px] font-black text-white [text-shadow:0_2px_8px_#000]" data-testid="goods-show-name">
            {it.work.title || it.work.text}
          </div>
          <div className="mt-1 text-sm font-bold text-white/80">{it.person.name}</div>
          {price && <div className="mt-1 text-base font-black text-amber-200">{price}</div>}
        </div>
      </button>
      <div className="mt-5 h-1 w-40 overflow-hidden rounded-full bg-white/20">
        <div key={n} className="h-full origin-left bg-white/80" style={{ animation: `goodsBar ${GOODS_SHOW_MS}ms linear both` }} />
      </div>
      <div className="mt-2 text-xs font-bold text-white/70">
        {n + 1} / {items.length}・タップすると、くわしく見られます
      </div>
    </div>
  );
}
