'use client';

import type { HomeWork } from '@obolo/shared';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { MAGIC_ROUND, MAGIC_SERIF, NextIcon, tint } from './controls';
import { FitText } from './controls/FitText';
import { GlowPill, PillGlyph } from './controls/GlowPill';
import { GestureHint, useGestures } from './useGestures';
import { BlurFill, EndCard, FullscreenChrome, IdleScreen, Preload, useChrome, useFullscreen, usePlaceAmbience, useStageScale, WhereChip } from './stage';
import { PLACES } from '@/lib/player/places';
import { STAGE } from '@/lib/player/stage';
import { galleryLayout, galleryPic, isCastGoods, showBox, step, type GalleryPlanet } from '@/lib/player/galleryPlace';
import type { RoomArea } from '@/lib/player/planetRooms';
import { goodsKindOfWork } from '@/lib/planetTemplate/five';
import { goodsPriceText } from '@/lib/planetTemplate/goodsShow';
import { artTitleOf } from '@/lib/planetTemplate/jupiter';
import { tapVoice } from '@/lib/planetTemplate/castAudio';
import { GoodsMock } from '@/components/planetTemplate/five/GoodsMock';
import { JupiterShow } from './JupiterShow';
import { makerFace, makerFigure, makerWings } from '@/lib/player/jupiter/showArts';

/** client 2026-12-08: the shop's gacha corner (天王星のショー's gacha, moved out of the show's picker into the shops) */
const UranusShow = dynamic(() => import('./UranusShow').then((m) => m.UranusShow), { ssr: false });

const GAL_TURN_CSS = '@keyframes galTurn { 0%,100% { transform: rotateY(-14deg) translateY(0) } 50% { transform: rotateY(14deg) translateY(-4px) } }';

const GALLERY_CSS = `
@keyframes galIn { from { opacity: 0; transform: scale(1.03) } to { opacity: 1; transform: none } }
@keyframes galBeam { 0%,100% { opacity: .55 } 50% { opacity: .85 } }
@keyframes galPetal { from { transform: translate3d(0,-8vh,0) rotate(0deg) } to { transform: translate3d(-40px,108vh,0) rotate(320deg) } }
@keyframes galTwinkle { 0%,100% { opacity: .15; transform: scale(.6) } 50% { opacity: 1; transform: scale(1) } }
${GAL_TURN_CSS}
@keyframes galShow { 0% { opacity: 0; transform: translateY(24px) scale(.92) } 100% { opacity: 1; transform: none } }
@keyframes galSwing { 0%,100% { transform: translateX(-50%) rotate(-5deg) } 50% { transform: translateX(-50%) rotate(5deg) } }
@keyframes galShine { 0% { transform: translateX(-120%) skewX(-18deg) } 60%,100% { transform: translateX(220%) skewX(-18deg) } }
`;

/** a few fixed motes (nothing jumps between renders): Jupiter's falling petals, Uranus's twinkling stars */
const MOTES = Array.from({ length: 20 }, (_, i) => ({ x: (i * 41) % 100, y: (i * 29) % 100, s: 5 + (i % 4) * 2, d: 8 + (i % 5) * 1.7, delay: -((i * 1.9) % 10) }));
const PETAL = ['#ffd1e8', '#fff2b8', '#d8ffcf', '#ffe0c2'];
const GOLD = '#d9b45a';

function Motes({ planet }: { planet: GalleryPlanet }) {
  return (
    <>
      {MOTES.map((m, i) =>
        planet === 'jupiter' ? (
          <i
            key={i}
            aria-hidden
            className="pointer-events-none absolute top-0 block"
            style={{ left: `${m.x}%`, width: m.s, height: m.s * 0.7, borderRadius: '60% 0 60% 0', background: PETAL[i % PETAL.length], opacity: 0.85, animation: `galPetal ${m.d}s ${m.delay}s linear infinite` }}
          />
        ) : (
          <i
            key={i}
            aria-hidden
            className="pointer-events-none absolute block"
            style={{ left: `${m.x}%`, top: `${m.y}%`, width: m.s, height: m.s, background: 'radial-gradient(circle, #fff 0 30%, rgba(255,255,255,0) 70%)', animation: `galTwinkle ${2 + (i % 4) * 0.7}s ${m.delay * 0.3}s ease-in-out infinite` }}
          />
        ),
      )}
    </>
  );
}

/** the atelier's art in a thin gold frame that hugs the picture itself (the fullscreen view, the ▶ show): never bars inside the frame */
export function FramedArt({ work, w, h, glow }: { work: HomeWork; w: number; h: number; glow: string }) {
  const pic = galleryPic('jupiter', work);
  if (!pic) return <GalleryItem planet="jupiter" work={work} w={w} h={h} />;
  return (
    <span className="flex h-full w-full items-center justify-center" data-testid="gallery-art">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pic} alt="" draggable={false} className="block rounded-[3px] object-contain" style={{ maxWidth: w, maxHeight: h, boxShadow: `0 0 0 4px #3a260c, 0 0 0 6px ${GOLD}, 0 0 40px ${tint(glow, 0.45)}, 0 18px 40px rgba(0,0,0,.5)` }} />
    </span>
  );
}

/** the item itself: the atelier's art (contain, its blurred self behind) or the shop's goods (a resident's picture, a member's on its mock-up) */
export function GalleryItem({ planet, work, w, h, turning = false }: { planet: GalleryPlanet; work: HomeWork; w: number; h: number; turning?: boolean }) {
  const pic = galleryPic(planet, work);
  if (planet === 'jupiter') {
    return (
      <span className="relative block h-full w-full overflow-hidden" data-testid="gallery-art">
        <BlurFill src={pic} />
        {pic ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pic} alt="" draggable={false} className="absolute inset-0 h-full w-full object-contain" />
        ) : (
          <IdleScreen size={Math.min(w, h)} jacket={null} title={artTitleOf(work)} glow={PLACES.jupiter.glow} planet="jupiter" testId="gallery-idle" />
        )}
      </span>
    );
  }
  const size = Math.min(w, h);
  return (
    <span className="relative flex h-full w-full items-center justify-center [perspective:900px]" data-testid="gallery-goods">
      {/* a member's goods on its mock-up turn slowly; client 2026-12-07: a resident's goods, cut out of its photo, turn too */}
      {/* turning: the shadow is a soft ellipse on the floor that stays put (audit 2: a blurred drop-shadow re-drawn every
          frame of the turn was most of a slow phone's frame); standing still it hugs the goods' own outline */}
      {/* the turn's keyframes travel with the item (the show's big screen and gacha use it outside the place) */}
      {turning && (
        <style href="gallery-turn" precedence="default">
          {GAL_TURN_CSS}
        </style>
      )}
      {turning && <span aria-hidden className="pointer-events-none absolute left-1/2 block -translate-x-1/2 rounded-[50%]" style={{ bottom: '4%', width: size * 0.62, height: size * 0.1, background: 'radial-gradient(ellipse, rgba(0,0,0,.38), transparent 70%)' }} />}
      <span className="block" style={turning ? { animation: 'galTurn 5.5s ease-in-out infinite' } : { filter: 'drop-shadow(0 14px 22px rgba(0,0,0,.45))' }}>
        {isCastGoods(work) || !pic ? (
          // eslint-disable-next-line @next/next/no-img-element
          pic ? <img src={pic} alt="" draggable={false} className="block object-contain" style={{ width: size * 0.86, height: size * 0.86 }} /> : <span className="block" style={{ width: size * 0.6, height: size * 0.6 }} />
        ) : (
          <GoodsMock kind={goodsKindOfWork(work)} art={pic} width={Math.round(size * 0.66)} />
        )}
      </span>
    </span>
  );
}

/**
 * Client 2026-12-06 (step 3: Jupiter and Uranus as good as Mars): the maker's atelier (木星 マイアトリエ) or shop
 * (天王星 マイショップ) on the shared stage. Their room picture (one of the planet's room types in their member colour)
 * fills the screen; on it their work stands BIG where the room has its own empty frame or case — the atelier's in a
 * gold frame under a soft light, the shop's turning slowly on a glass pedestal — never black (an empty one shows the
 * planet's idle screen). Petals fall in the atelier, stars twinkle in the shop, the place's air plays. The panel: the
 * maker, the title (the price), 〔大きく見る〕, and the shelf of their other works. 〔大きく見る〕 or a tap on the work
 * opens it over the whole screen (the real fullscreen where the browser has one): its blurred self behind, sideways to
 * the next / previous, one tap the thin controls, ← or a swipe down back to the room; past the last the end card
 * (THE END · 〔もう一度〕 · 〔もどる〕 — browsing waits for you, so nothing comes by itself).
 */
export function GalleryPlace({
  planet,
  list,
  maker,
  name,
  glow,
  figure,
  background = null,
  area = null,
  viewNow = false,
  onShow,
  onBack,
}: {
  planet: GalleryPlanet;
  list: HomeWork[];
  maker: string;
  name: string;
  glow: string;
  figure: string | null;
  /** the room picture (the maker's own room); none: the planet's sky one */
  background?: string | null;
  /** where that room picture has its own empty frame / case (planetRoomsRig.json) */
  area?: RoomArea | null;
  /** client 2026-12-07 (天王星のショー): opened from the show — the goods over the whole screen at once, and closing it goes back to the show */
  viewNow?: boolean;
  /** client 2026-12-07: マイショップ's 〔ショー〕 (天王星のショー); none: no pill */
  onShow?: () => void;
  onBack: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const viewer = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  const [gacha, setGacha] = useState(false);
  const [size, setSize] = useState({ w: 390, h: 844 });
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const fit = () => setSize({ w: el.clientWidth || 390, h: el.clientHeight || 844 });
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const k = useStageScale();
  const [at, setAt] = useState(0);
  const [mode, setMode] = useState<'room' | 'view'>(viewNow ? 'view' : 'room');
  const [end, setEnd] = useState(false);
  const now = list[Math.min(at, list.length - 1)];
  const title = (planet === 'jupiter' ? artTitleOf(now) : now.title || now.text) || (planet === 'jupiter' ? 'アート' : 'グッズ');
  const price = planet === 'uranus' ? goodsPriceText(now) : null;
  const L = galleryLayout(planet, size.w, size.h, list.length > 1 ? 112 : 0, k, area);
  const portrait = L.orient === 'portrait';
  const look = STAGE[planet];
  const bg = background || PLACES[planet].bg;
  const pic = galleryPic(planet, now);

  // a resident's own voice says a word as their work comes up (as on the home)
  useEffect(() => {
    tapVoice(planet, now, 1);
  }, [planet, now]);

  const open = (i?: number) => {
    if (i !== undefined) setAt(i);
    setEnd(false);
    setMode('view');
  };
  const toRoom = useCallback(() => {
    setEnd(false);
    // from the show: closing the goods is leaving the shop (back to the show, where it was)
    if (viewNow) return onBack();
    setMode('room');
  }, [viewNow, onBack]);
  const go = (d: 1 | -1) => {
    if (end) {
      if (d === -1) setEnd(false);
      return;
    }
    const n = step(at, list.length, d);
    if (n === null) {
      if (d === 1) setEnd(true);
      return;
    }
    setAt(n);
  };

  useFullscreen(viewer, mode === 'view', toRoom);
  const chrome = useChrome();
  const viewG = useGestures({ onTap: chrome.show, onNext: () => go(1), onPrev: () => go(-1), onClose: toRoom, onCheer: () => undefined }, { off: mode !== 'view' || end });
  const roomG = useGestures({ onClose: onBack, onNext: at + 1 < list.length ? () => setAt(at + 1) : undefined, onPrev: at > 0 ? () => setAt(at - 1) : undefined, onCheer: () => undefined }, { off: mode === 'view' });
  usePlaceAmbience(look.ambience, mode === 'room' || end, null);

  const bar = 'calc(env(safe-area-inset-top, 0px) + 10px)';
  const S = L.stand;
  const what = planet === 'jupiter' ? '作品' : 'グッズ';

  const shelf = list.length > 1 && (
    <div className="flex gap-3 overflow-x-auto px-1 pb-1" style={{ maskImage: 'linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent)' }} data-testid="gallery-shelf">
      {list.map((w, i) => {
        const p = galleryPic(planet, w);
        const t = (planet === 'jupiter' ? artTitleOf(w) : w.title || w.text) || what;
        return (
          <button
            key={w.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setAt(i);
            }}
            className="stage-thumb flex w-[70px] shrink-0 flex-col items-center gap-1"
            aria-label={t}
            data-preview={t || undefined}
            data-testid="gallery-thumb"
          >
            <span
              className="relative block h-[64px] w-[64px] overflow-hidden"
              style={{
                borderRadius: planet === 'jupiter' ? 4 : 14,
                background: planet === 'jupiter' ? '#2b1d0c' : 'linear-gradient(160deg, rgba(255,255,255,.55), rgba(255,255,255,.15))',
                border: `2px solid ${i === at ? glow : planet === 'jupiter' ? GOLD : 'rgba(255,255,255,.6)'}`,
                boxShadow: i === at ? `0 0 12px ${tint(glow, 0.7)}` : '0 2px 6px rgba(0,0,0,.35)',
              }}
            >
              {planet === 'uranus' && !isCastGoods(w) && p ? (
                <span className="absolute inset-0 flex items-center justify-center">
                  <GoodsMock kind={goodsKindOfWork(w)} art={p} width={46} />
                </span>
              ) : p ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p} alt="" draggable={false} className={`absolute inset-0 h-full w-full ${planet === 'jupiter' ? 'object-cover' : 'object-contain p-1'}`} />
              ) : null}
            </span>
            <FitText text={t} max={12} min={10} className="block w-full text-center text-white/90" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, textShadow: '0 1px 3px #000' }} />
          </button>
        );
      })}
    </div>
  );

  /** the display: the gold frame (atelier) or the glass case on its pedestal (shop) */
  let display: ReactNode;
  if (planet === 'jupiter')
    display = (
      <>
        {/* the soft light from above */}
        <i aria-hidden className="pointer-events-none absolute block" style={{ left: S.x - S.w * 0.25, top: S.y - S.h * 0.32, width: S.w * 1.5, height: S.h * 1.5, background: `radial-gradient(ellipse 50% 60% at 50% 30%, ${tint('#fff3c4', 0.45)}, transparent 70%)`, animation: 'galBeam 4s ease-in-out infinite' }} />
        <button
          type="button"
          className="absolute overflow-hidden rounded-[6px]"
          style={{ left: S.x, top: S.y, width: S.w, height: S.h, boxShadow: `0 0 0 ${Math.max(6, S.w * 0.035)}px #3a260c, 0 0 0 ${Math.max(9, S.w * 0.05)}px ${GOLD}, 0 0 ${S.w * 0.14}px ${tint(glow, 0.55)}, 0 22px 44px rgba(0,0,0,.55)`, animation: 'galIn .5s both', background: '#1b120a' }}
          onClick={(e) => {
            e.stopPropagation();
            open();
          }}
          aria-label={`${title}を大きく見る`}
          data-testid="gallery-stand"
        >
          <GalleryItem key={now.id} planet="jupiter" work={now} w={S.w} h={S.h} />
          <i aria-hidden className="pointer-events-none absolute inset-y-0 left-0 block w-1/3" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.18), transparent)', animation: 'galShine 5s 1s ease-in-out infinite' }} />
        </button>
      </>
    );
  else
    display = (
      <>
        <i aria-hidden className="pointer-events-none absolute block" style={{ left: S.x - S.w * 0.3, top: S.y - S.h * 0.25, width: S.w * 1.6, height: S.h * 1.4, background: `radial-gradient(ellipse 50% 55% at 50% 45%, ${tint(glow, 0.38)}, transparent 70%)`, animation: 'galBeam 3.2s ease-in-out infinite' }} />
        <button
          type="button"
          className="absolute"
          style={{ left: S.x, top: S.y, width: S.w, height: S.h, animation: 'galIn .5s both' }}
          onClick={(e) => {
            e.stopPropagation();
            open();
          }}
          aria-label={`${title}を大きく見る`}
          data-testid="gallery-stand"
        >
          {/* the glass case */}
          <span className="absolute inset-x-[6%] top-0 bottom-[13%] block overflow-hidden rounded-[22px]" style={{ background: 'linear-gradient(160deg, rgba(255,255,255,.34), rgba(255,255,255,.08) 45%, rgba(255,255,255,.2))', border: '1.5px solid rgba(255,255,255,.75)', boxShadow: `inset 0 0 24px rgba(255,255,255,.35), 0 0 22px ${tint(glow, 0.5)}`, backdropFilter: 'blur(2px)' }}>
            <span className="absolute inset-[6%] block">
              <GalleryItem key={now.id} planet="uranus" work={now} w={S.w * 0.88} h={S.h * 0.74} turning />
            </span>
            <i aria-hidden className="pointer-events-none absolute inset-y-0 left-0 block w-1/3" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent)', animation: 'galShine 4.2s .6s ease-in-out infinite' }} />
          </span>
          {/* the pedestal */}
          <span className="absolute inset-x-0 bottom-0 block h-[15%] rounded-[50%/40%]" style={{ background: `linear-gradient(180deg, #ffffff, ${tint(glow, 0.55)} 55%, rgba(40,20,80,.6))`, boxShadow: `0 10px 26px rgba(0,0,0,.4), 0 0 18px ${tint(glow, 0.6)}` }} />
        </button>
      </>
    );

  const box = showBox(size.w, size.h, planet === 'jupiter' ? 0.8 : 1, size.w > size.h ? 84 : 108);

  return (
    <div ref={root} className="absolute inset-0 overflow-hidden text-white" data-testid="gallery" data-planet={planet} data-mode={mode} data-orient={L.orient}>
      <style>{GALLERY_CSS}</style>
      {/* ---- the room: the picture, the display, the panel, the shelf ---- */}
      <div className="absolute inset-0 touch-manipulation" {...roomG.bind}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {/* audit H4: sideways the room's big painted frame (a dark block when blurred) is not shown as it is — the work's
            own picture, blurred and lit, fills the back, the room only a soft glaze over it */}
        {!portrait && galleryPic(planet, now) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={galleryPic(planet, now)!} alt="" draggable={false} aria-hidden className="absolute inset-0 h-full w-full max-w-none object-cover" style={{ filter: 'blur(28px) brightness(.62) saturate(1.15)', transform: 'scale(1.12)' }} data-testid="gallery-bg-work" />
        )}
        <img src={bg} alt="" draggable={false} className="absolute max-w-none object-cover" style={{ left: L.bg.left, top: L.bg.top, width: L.bg.width, height: L.bg.height, background: portrait ? '#120a24' : undefined, ...(portrait ? {} : { filter: 'blur(10px) brightness(.9)', transform: 'scale(1.04)', opacity: galleryPic(planet, now) ? 0.32 : 1, mixBlendMode: 'screen' }) }} data-testid="gallery-bg" data-bg={bg} />
        <div aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(circle at ${portrait ? '50% 38%' : '26% 52%'}, ${tint(glow, 0.16)}, transparent 60%), linear-gradient(rgba(10,6,24,.42), rgba(10,6,24,.05) 32%, rgba(10,6,24,.66))` }} />
        <Motes planet={planet} />
        <div className="absolute inset-x-0 z-[10] flex items-center gap-2 px-3" style={{ top: bar }}>
          <button
            type="button"
            className="shrink-0 rounded-full px-4 py-2 text-[13px] text-white"
            style={{ minHeight: 44, fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: '0.1em', background: 'rgba(255,255,255,.1)', border: `1px solid ${tint(glow, 0.6)}`, boxShadow: `0 0 12px ${tint(glow, 0.3)}`, backdropFilter: 'blur(8px)' }}
            onClick={(e) => {
              e.stopPropagation();
              onBack();
            }}
            data-testid="place-back"
          >
            ← もどる
          </button>
          {onShow && planet === 'uranus' && <GlowPill label="ショー" color={glow} compact icon={<PillGlyph kind="goods" size={18} />} onPress={onShow} testId="gallery-show" />}
          <div className={`min-w-0 flex-1 text-center ${planet === 'jupiter' ? '' : 'pr-14'}`}>
            <WhereChip planet={planet} label={name} glow={glow} testId="gallery-name" />
          </div>
          {/* client 2026-12-07: Jupiter's ショータイム with this maker's works */}
          {planet === 'jupiter' && list.length > 0 && (
            <button
              type="button"
              className="mr-12 flex shrink-0 items-center gap-1 rounded-full px-3 text-[12px] text-white"
              style={{ minHeight: 44, fontFamily: MAGIC_ROUND, fontWeight: 800, background: 'rgba(255,255,255,.1)', border: `1px solid ${tint(glow, 0.6)}`, boxShadow: `0 0 12px ${tint(glow, 0.3)}`, backdropFilter: 'blur(8px)' }}
              onClick={(e) => {
                e.stopPropagation();
                setShow(true);
              }}
              data-testid="gallery-showtime"
            >
              <PillGlyph kind="art" size={16} />
              ショータイム
            </button>
          )}
        </div>
        {gacha && (
          <UranusShow
            people={[{ id: list[0]?.author?.id ?? maker, name: maker, rel: 'stranger', figure, sprite: '', face: null, chibi: null, works: list }]}
            own={null}
            start="gacha"
            per={14}
            onClose={() => setGacha(false)}
          />
        )}
        {show && <JupiterShow arts={list.map((w) => ({ id: w.author?.id ?? maker, name: maker, face: makerFace(null, w), figure: makerFigure(null, w), wings: makerWings(null, w, makerFigure(null, w)), work: w }))} pilot={null} back={null} onClose={() => setShow(false)} />}
        {display}
        {/* the marquee on the display: ON VIEW / NEW ARRIVAL */}
        <span
          className="pointer-events-none absolute z-[6] rounded-full px-3 py-0.5 text-[10px] tracking-[0.32em] text-white"
          // client 2026-12-07 (idea 2): the shop's sign swings a little on its hook (the atelier's hangs still)
          style={{ left: S.x + S.w / 2, top: Math.max(58, S.y - 14), transform: 'translateX(-50%)', transformOrigin: '50% -10px', animation: planet === 'uranus' ? 'galSwing 3.8s ease-in-out infinite' : undefined, fontFamily: MAGIC_ROUND, fontWeight: 900, background: 'rgba(12,8,28,.6)', border: `1px solid ${tint(glow, 0.7)}`, boxShadow: `0 0 12px ${tint(glow, 0.45)}`, textShadow: `0 0 8px ${glow}` }}
          data-testid="gallery-kicker"
        >
          {look.kicker}
        </span>
        {/* the panel: upright under the display; sideways beside it */}
        <div className={`absolute flex flex-col gap-2 ${portrait ? 'items-center' : 'items-start justify-center'}`} style={{ left: L.panel.x, top: L.panel.y, width: L.panel.w, height: portrait ? undefined : L.panel.h }} data-testid="gallery-panel">
          <span className="tracking-[0.3em] text-white/80" style={{ fontSize: 11 * k, fontFamily: MAGIC_ROUND, fontWeight: 800, textShadow: '0 1px 3px #000' }}>
            {maker} の{what}
          </span>
          <FitText text={title} max={(portrait ? 21 : 26) * k} min={13} className={`block w-full ${portrait ? 'text-center' : ''}`} style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: '0.04em', textShadow: `0 0 14px ${tint(glow, 0.7)}, 0 1px 4px #000` }} testId="gallery-title" />
          {price && (
            <span className="text-amber-200" style={{ fontSize: 15 * k, fontFamily: MAGIC_ROUND, fontWeight: 900, textShadow: '0 1px 3px #000' }} data-testid="gallery-price">
              {price}
            </span>
          )}
          <GlowPill label="大きく見る" color={glow} icon={<PillGlyph kind={planet === 'jupiter' ? 'art' : 'goods'} />} onPress={() => open()} testId="gallery-open" />
          {/* client 2026-12-08: the shop's little gacha corner — turn the knob, a capsule with one of this shop's goods */}
          {planet === 'uranus' && list.length >= 2 && <GlowPill label="ガチャをまわす" color={glow} ghost onPress={() => setGacha(true)} testId="gallery-gacha" />}
          {!portrait && shelf}
        </div>
        {roomG.hearts}
        {portrait && shelf && (
          <div className="absolute inset-x-0 bottom-0 z-[5] px-4" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
            {shelf}
          </div>
        )}
        <GestureHint id={`${planet}-room`} text={`左右で次の${what}・下にスワイプでもどる`} compact delayMs={600} />
      </div>

      {/* ---- the work over the whole screen ---- */}
      {mode === 'view' && (
        <div ref={viewer} className="absolute inset-0 z-[40] touch-manipulation overflow-hidden bg-[#0c0820]" style={{ animation: 'galIn .35s both' }} {...viewG.bind} data-testid="gallery-viewer" data-n={at + 1}>
          {planet === 'uranus' ? (
            // the shop's item stands out: its picture only softly blurred behind (M8: less blur, less dark)
            // eslint-disable-next-line @next/next/no-img-element
            pic ? <img src={pic} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-md" draggable={false} /> : null
          ) : (
            <BlurFill src={pic} />
          )}
          <i aria-hidden className="absolute inset-0 block" style={{ background: `radial-gradient(circle at 50% 45%, ${tint(glow, 0.2)}, rgba(8,6,22,${planet === 'uranus' ? 0.55 : 0.78}) 78%)` }} />
          <div key={now.id} className="absolute inset-x-0 flex items-center justify-center" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 56px)', bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + ' + (size.w > size.h ? 84 : 108) + 'px)', animation: 'galShow .45s cubic-bezier(.2,.8,.2,1) both' }} data-testid="gallery-big">
            <span className="block" style={{ width: box.w, height: box.h }}>
            {planet === 'jupiter' ? (
              <FramedArt work={now} w={box.w} h={box.h} glow={glow} />
            ) : (
              <GalleryItem planet="uranus" work={now} w={box.w} h={box.h} turning />
            )}
            </span>
          </div>
          {!chrome.shown && !end && (
            <div className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-6 text-center" style={{ bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 18px)' }}>
              <FitText text={title} max={22} min={13} className="block max-w-full" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 0 12px ${glow}, 0 1px 6px #000` }} testId="gallery-big-title" />
              <span className="mt-0.5 text-[12px] text-white/80" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800 }}>
                {maker}
                {price ? `・${price}` : ''}
              </span>
            </div>
          )}
          {viewG.hearts}
          {chrome.shown && !end && (
            <FullscreenChrome title={title} maker={maker} glow={glow} blocked={false} onBack={toRoom} onPlay={() => undefined} testId="gallery" upNext={list.map((w, i) => ({ key: w.id, pic: galleryPic(planet, w), title: (planet === 'jupiter' ? artTitleOf(w) : w.title || w.text) || '', current: i === at, onPick: () => (setEnd(false), setAt(i)) }))}>
              <div className="flex items-center gap-5" data-testid="gallery-controls">
                <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/10 disabled:opacity-30" disabled={at === 0} onClick={() => go(-1)} aria-label={`前の${what}`} data-testid="gallery-prev">
                  <span className="block rotate-180">
                    <NextIcon size={16} />
                  </span>
                </button>
                <span className="min-w-[64px] text-center text-[13px] tabular-nums" style={{ fontFamily: MAGIC_SERIF, fontWeight: 700 }} data-testid="gallery-count">
                  {at + 1} / {list.length}
                </span>
                <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/10" onClick={() => go(1)} aria-label={`次の${what}`} data-testid="gallery-next">
                  <NextIcon size={16} />
                </button>
              </div>
            </FullscreenChrome>
          )}
          <GestureHint id={`${planet}-view`} text={`左右で次の${what}・タップで操作・下にスワイプでもどる`} compact />
          {end && (
            <EndCard
              planet={planet}
              testId="gallery-end"
              auto={false}
              icon={figure}
              maker={maker}
              title={title}
              jacket={pic}
              glow={glow}
              onAgain={() => {
                setAt(0);
                setEnd(false);
              }}
              onNext={null}
              onVisit={null}
              onBack={toRoom}
            />
          )}
        </div>
      )}
      {(() => {
        const nx = list[at + 1];
        return <Preload src={nx ? galleryPic(planet, nx) : null} kind="image" testId="gallery-preload" />;
      })()}
    </div>
  );
}
