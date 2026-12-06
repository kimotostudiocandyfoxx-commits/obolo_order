'use client';

import { useEffect, useState } from 'react';
import { goodsKindOfWork } from '@/lib/planetTemplate/five';
import { GOODS_SHOW_MS, goodsPriceText, type GoodsShowItem } from '@/lib/planetTemplate/goodsShow';
import { castOfWork, castPicture } from '@/lib/planetTemplate/castWorks';
import { tapVoice } from '@/lib/planetTemplate/castAudio';
import { GoodsMock } from './five/GoodsMock';
import { GestureHint, useGestures } from '@/components/player/useGestures';
import { marsColourHex } from '@obolo/shared';
import { memberColourOfWork } from '@/lib/player/marsRoom';

/**
 * Client 2026-12-04 (M-R412): Uranus's ▶ — a goods show. From the shop's shelf (the bottom of the screen) the goods come
 * forward one at a time, turning once, with their name and maker (the price when the item has one), GOODS_SHOW_MS each,
 * then the next; after the last, the show ends by itself. A tap stops it and opens that item (onPick). ■ stops it.
 * client 2026-12-06: the maker's icon and name open their profile (onProfile), as everywhere else.
 */
export function GoodsShow({ items, onPick, onEnd, onProfile }: { items: GoodsShowItem[]; onPick: (it: GoodsShowItem) => void; onEnd: (finished: boolean) => void; onProfile?: (it: GoodsShowItem) => void }) {
  const [n, setN] = useState(0);
  const it = items[n];
  // the shared gestures (client 2026-12-06): sideways steps through the goods, a swipe down stops the show, a double tap cheers
  const g = useGestures({
    onNext: () => (n + 1 < items.length ? setN(n + 1) : undefined),
    onPrev: () => (n > 0 ? setN(n - 1) : undefined),
    onClose: () => onEnd(false),
    onCheer: () => undefined,
  });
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
  const maker = memberColourOfWork(it.work);
  const icon = it.person.face ?? it.person.figure ?? null;
  // the item fits a landscape phone too (240 px upright; at most about half the screen's height)
  const mockW = typeof window === 'undefined' ? 240 : Math.round(Math.min(240, window.innerHeight * 0.54));
  return (
    // client 2026-12-05: the show sits on its own dimmed, softly blurred stage so the home's names behind never show through
    // the card; in landscape the item and its name stand side by side so nothing drops off the bottom
    <div className="absolute inset-0 z-[150] flex flex-col items-center justify-end bg-gradient-to-b from-black/50 via-black/60 to-black/85 pb-[calc(48px+env(safe-area-inset-bottom))] backdrop-blur-[3px] landscape:justify-center landscape:pb-[calc(20px+env(safe-area-inset-bottom))] touch-manipulation" {...g.bind} data-testid="goods-show" data-n={n}>
      <style>{`
@keyframes goodsIn{0%{transform:translateY(46%) scale(.35) rotateY(0deg);opacity:0}35%{opacity:1}70%{transform:translateY(0) scale(1.04) rotateY(360deg)}100%{transform:translateY(0) scale(1) rotateY(360deg);opacity:1}}
@keyframes goodsTag{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes goodsBar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
`}</style>
      <div
        role="button"
        tabIndex={0}
        key={it.work.id}
        className="flex cursor-pointer flex-col items-center [perspective:900px] landscape:flex-row landscape:gap-8"
        onClick={(e) => {
          e.stopPropagation();
          onPick(it);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPick(it);
          }
        }}
        data-testid="goods-show-item"
      >
        <div style={{ animation: 'goodsIn 1.1s cubic-bezier(.2,.9,.3,1.05) both', filter: 'drop-shadow(0 10px 24px rgba(0,0,0,.55))' }}>
          {cast ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={art ?? ''} alt="" draggable={false} className="h-[min(240px,54vh)] w-[min(240px,54vh)] object-contain" />
          ) : (
            <GoodsMock kind={goodsKindOfWork(it.work)} art={art} width={mockW} />
          )}
        </div>
        <div className="mt-4 max-w-[80vw] text-center landscape:mt-0 landscape:max-w-[38vw] landscape:text-left" style={{ animation: 'goodsTag .5s .5s ease-out both' }}>
          <div className="text-[22px] font-black text-white [text-shadow:0_2px_8px_#000]" data-testid="goods-show-name">
            {it.work.title || it.work.text}
          </div>
          {onProfile ? (
            // the maker: their icon and name, underlined in their colour — a tap opens their profile (not the item)
            <button
              type="button"
              className="mx-auto mt-1 inline-flex items-center gap-2 rounded-full py-1.5 pl-1 pr-3 text-sm font-bold text-white/90 underline decoration-2 underline-offset-4 landscape:mx-0"
              style={{ textDecorationColor: maker ? marsColourHex(maker) : 'rgba(255,255,255,.6)', minHeight: 44 }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onProfile(it);
              }}
              aria-label={`${it.person.name}のプロフィール`}
              data-testid="goods-show-maker"
            >
              {icon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={icon} alt="" draggable={false} className="h-8 w-8 rounded-full object-contain" style={{ boxShadow: maker ? `0 0 0 2px ${marsColourHex(maker)}` : undefined, background: 'rgba(0,0,0,.25)' }} />
              ) : null}
              <span className="whitespace-nowrap">{it.person.name}</span>
            </button>
          ) : (
            <div className="mt-1 text-sm font-bold text-white/80">{it.person.name}</div>
          )}
          {price && <div className="mt-1 text-base font-black text-amber-200">{price}</div>}
        </div>
      </div>
      <div className="mt-5 h-1 w-40 overflow-hidden rounded-full bg-white/20">
        <div key={n} className="h-full origin-left bg-white/80" style={{ animation: `goodsBar ${GOODS_SHOW_MS}ms linear both` }} />
      </div>
      <div className="mt-2 text-xs font-bold text-white/70">
        {n + 1} / {items.length}・タップすると、くわしく見られます
      </div>
      {g.hearts}
      <GestureHint id="goods-show" text="左右で次のグッズ・下にスワイプで止める" bottom="calc(12px + env(safe-area-inset-bottom))" />
    </div>
  );
}
