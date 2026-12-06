'use client';

import { marsColourHex } from '@obolo/shared';
import { useEffect, useRef, useState } from 'react';
import { MAGIC_ROUND, MAGIC_SERIF, NextIcon, PlayPauseIcon, tint } from '@/components/player/controls';
import { FitText } from '@/components/player/controls/FitText';
import { FramedArt, GalleryItem } from '@/components/player/GalleryPlace';
import { Place } from '@/components/player/Place';
import { BlurFill, EndCard, FullscreenChrome, Preload, useChrome, useFullscreen } from '@/components/player/stage';
import { GestureHint, useGestures } from '@/components/player/useGestures';
import { galleryPic, showBox, SHOW_HOLD_MS, type GalleryPlanet } from '@/lib/player/galleryPlace';
import { memberColourOfWork } from '@/lib/player/marsRoom';
import { PLACES } from '@/lib/player/places';
import { tapVoice } from '@/lib/planetTemplate/castAudio';
import { goodsPriceText, type GoodsShowItem } from '@/lib/planetTemplate/goodsShow';
import { artTitleOf } from '@/lib/planetTemplate/jupiter';

const SHOW_CSS = `
@keyframes showIn { 0% { opacity: 0; transform: translateY(30px) scale(.9) } 100% { opacity: 1; transform: none } }
@keyframes showSpin { 0% { opacity: 0; transform: translateY(40%) scale(.4) rotateY(0deg) } 40% { opacity: 1 } 75% { transform: translateY(0) scale(1.04) rotateY(360deg) } 100% { opacity: 1; transform: none } }
@keyframes showBar { from { transform: scaleX(0) } to { transform: scaleX(1) } }
@keyframes showFade { from { opacity: 0 } to { opacity: 1 } }
`;

/**
 * Client 2026-12-06 (step 3: Jupiter and Uranus as good as Mars): ▶ on Jupiter and Uranus — the whole home's works one
 * after another over the whole screen (the real fullscreen where the browser has one), each a few seconds then the next
 * by itself: Jupiter's art in a gold frame with its blurred self behind (M3: the whole art, never cropped), Uranus's
 * goods big and turning in (M8: bigger, only softly blurred behind). Under it the title, the maker (a tap: their
 * profile) and the price. One tap shows the thin controls (← · ⏮ ⏯ ⏭ · the count; the shop's 〔くわしく見る〕),
 * sideways goes to the next / previous, a swipe down stops, a double tap cheers. After the last: the end card —
 * THE END · 〔もう一度〕 · 〔この人の〇〇へ〕 (that maker's atelier / shop) · 〔もどる〕.
 */
export function PlayShow({
  planet,
  items,
  onPick,
  onEnd,
  onProfile,
}: {
  planet: GalleryPlanet;
  items: GoodsShowItem[];
  /** the shop: 〔くわしく見る〕 opens that item on the home */
  onPick?: (it: GoodsShowItem) => void;
  onEnd: (finished: boolean) => void;
  onProfile?: (it: GoodsShowItem) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(0);
  const [paused, setPaused] = useState(false);
  const [end, setEnd] = useState(false);
  const [visit, setVisit] = useState<GoodsShowItem | null>(null);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useEffect(() => {
    const f = () => setSize({ w: root.current?.clientWidth || window.innerWidth, h: root.current?.clientHeight || window.innerHeight });
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  const it = items[Math.min(n, items.length - 1)];
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  useFullscreen(root, !visit, () => endRef.current(false));
  const chrome = useChrome();
  const go = (d: 1 | -1) => {
    if (end) {
      if (d === -1) setEnd(false);
      return;
    }
    const m = n + d;
    if (m < 0) return;
    if (m >= items.length) setEnd(true);
    else setN(m);
  };
  const g = useGestures({ onTap: chrome.show, onNext: () => go(1), onPrev: () => go(-1), onClose: () => onEnd(false), onCheer: () => undefined, onToggle: () => setPaused((p) => !p) }, { off: end || !!visit });

  useEffect(() => {
    if (!items.length) onEnd(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length]);
  // a resident's own voice as their work comes up; the next one comes by itself
  useEffect(() => {
    if (!it || end || visit) return;
    tapVoice(planet, it.work, 1);
  }, [planet, it, end, visit]);
  useEffect(() => {
    if (!it || end || paused || visit) return;
    const t = setTimeout(() => (n + 1 >= items.length ? setEnd(true) : setN(n + 1)), SHOW_HOLD_MS[planet]);
    return () => clearTimeout(t);
  }, [n, end, paused, visit, it, items.length, planet]);

  if (!it) return null;
  const work = it.work;
  const pic = galleryPic(planet, work);
  const title = (planet === 'jupiter' ? artTitleOf(work) : work.title || work.text) || (planet === 'jupiter' ? 'アート' : 'グッズ');
  const price = planet === 'uranus' ? goodsPriceText(work) : null;
  const member = memberColourOfWork(work);
  const glow = member ? marsColourHex(member) : PLACES[planet].glow;
  const icon = it.person.face ?? it.person.figure ?? null;
  const box = showBox(size.w, size.h, planet === 'jupiter' ? 0.8 : 1, size.w > size.h ? 84 : 128);
  const what = planet === 'jupiter' ? '作品' : 'グッズ';
  const next = items[n + 1];

  return (
    <div ref={root} className="fixed inset-0 z-[150] touch-manipulation overflow-hidden bg-[#0c0820] text-white" {...g.bind} data-testid={planet === 'uranus' ? 'goods-show' : 'play-show'} data-planet={planet} data-n={n} data-end={end ? '1' : '0'}>
      <style>{SHOW_CSS}</style>
      {planet === 'uranus' ? (
        // eslint-disable-next-line @next/next/no-img-element
        pic ? <img key={`bg-${work.id}`} src={pic} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-md" draggable={false} style={{ animation: 'showFade .6s both' }} /> : null
      ) : (
        <BlurFill key={`bg-${work.id}`} src={pic} />
      )}
      <i aria-hidden className="absolute inset-0 block" style={{ background: `radial-gradient(circle at 50% 42%, ${tint(glow, 0.2)}, rgba(8,6,22,${planet === 'uranus' ? 0.55 : 0.8}) 78%)` }} />
      <div
        key={work.id}
        className="absolute inset-x-0 flex items-center justify-center [perspective:900px]"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 52px)', bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + ' + (size.w > size.h ? 84 : 128) + 'px)', animation: planet === 'uranus' ? 'showSpin 1.1s cubic-bezier(.2,.9,.3,1.05) both' : 'showIn .55s cubic-bezier(.2,.8,.2,1) both' }}
        data-testid={planet === 'uranus' ? 'goods-show-item' : 'play-show-item'}
      >
        <span className="block" style={{ width: box.w, height: box.h }}>
          {planet === 'jupiter' ? <FramedArt work={work} w={box.w} h={box.h} glow={glow} /> : <GalleryItem planet="uranus" work={work} w={box.w} h={box.h} />}
        </span>
      </div>
      {!end && (
        <div className="absolute inset-x-0 flex flex-col items-center px-6 text-center" style={{ bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 14px)', opacity: chrome.shown ? 0 : 1, transition: 'opacity .2s' }}>
          <FitText text={title} max={24} min={13} className="block max-w-full" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 0 12px ${glow}, 0 1px 6px #000` }} testId={planet === 'uranus' ? 'goods-show-name' : 'play-show-name'} />
          {onProfile ? (
            <button
              type="button"
              className="mt-1 inline-flex items-center gap-2 rounded-full py-1.5 pl-1 pr-3 text-sm text-white/90 underline decoration-2 underline-offset-4"
              style={{ textDecorationColor: glow, minHeight: 44, fontFamily: MAGIC_ROUND, fontWeight: 800 }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onProfile(it);
              }}
              aria-label={`${it.person.name}のプロフィール`}
              data-testid={planet === 'uranus' ? 'goods-show-maker' : 'play-show-maker'}
            >
              {icon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={icon} alt="" draggable={false} className="h-8 w-8 rounded-full object-contain" style={{ boxShadow: `0 0 0 2px ${glow}`, background: 'rgba(0,0,0,.25)' }} />
              ) : null}
              <span className="whitespace-nowrap">{it.person.name}</span>
            </button>
          ) : (
            <div className="mt-1 text-sm font-bold text-white/80">{it.person.name}</div>
          )}
          {price && <div className="text-base font-black text-amber-200">{price}</div>}
          <div className="mt-2 h-1 w-40 overflow-hidden rounded-full bg-white/20">
            <div key={`${n}-${paused ? 'p' : 'r'}`} className="h-full origin-left bg-white/80" style={{ animation: paused ? undefined : `showBar ${SHOW_HOLD_MS[planet]}ms linear both`, transform: paused ? 'scaleX(0)' : undefined }} />
          </div>
        </div>
      )}
      {g.hearts}
      {chrome.shown && !end && (
        <FullscreenChrome title={title} maker={it.person.name} glow={glow} blocked={false} onBack={() => onEnd(false)} onPlay={() => undefined} testId={planet === 'uranus' ? 'goods-show' : 'play-show'}>
          <div className="flex items-center gap-4" data-testid="show-controls">
            <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/10 disabled:opacity-30" disabled={n === 0} onClick={() => go(-1)} aria-label={`前の${what}`} data-testid="show-prev">
              <span className="block rotate-180">
                <NextIcon size={16} />
              </span>
            </button>
            <button type="button" className="flex h-12 w-12 items-center justify-center rounded-full" style={{ background: tint(glow, 0.35), border: `1.5px solid ${glow}`, boxShadow: `0 0 16px ${tint(glow, 0.6)}` }} onClick={() => setPaused((p) => !p)} aria-label={paused ? '再生する' : '止める'} data-testid="show-pause">
              <PlayPauseIcon playing={!paused} size={22} />
            </button>
            <span className="min-w-[52px] text-center text-[13px] tabular-nums" style={{ fontFamily: MAGIC_SERIF, fontWeight: 700 }} data-testid="show-count">
              {n + 1} / {items.length}
            </span>
            <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/10" onClick={() => go(1)} aria-label={`次の${what}`} data-testid="show-next">
              <NextIcon size={16} />
            </button>
            {onPick && (
              <button type="button" className="whitespace-nowrap rounded-full border border-white/30 bg-white/10 px-3 py-2 text-xs" style={{ minHeight: 44, fontFamily: MAGIC_ROUND, fontWeight: 800 }} onClick={() => onPick(it)} data-testid="show-pick">
                くわしく見る
              </button>
            )}
          </div>
        </FullscreenChrome>
      )}
      {!end && <GestureHint id={`${planet}-show`} text={`左右で次の${what}・タップで操作・下にスワイプで止める`} compact />}
      {end && (
        <EndCard
          planet={planet}
          testId="show-end"
          auto={false}
          icon={icon}
          maker={it.person.name}
          title={title}
          jacket={pic}
          glow={glow}
          onAgain={() => {
            setN(0);
            setEnd(false);
          }}
          onNext={null}
          onVisit={() => setVisit(it)}
          onBack={() => onEnd(true)}
        />
      )}
      {visit && (
        <Place
          planet={planet}
          work={visit.work}
          maker={visit.person.name}
          figure={visit.person.figure ?? null}
          more={visit.person.works}
          trip={false}
          accent={glow}
          onBack={() => setVisit(null)}
        />
      )}
      <Preload src={next ? galleryPic(planet, next.work) : null} kind="image" testId="show-preload" />
    </div>
  );
}
