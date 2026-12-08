'use client';

import type { HomeWork } from '@obolo/shared';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MAGIC_ROUND, MAGIC_SERIF, NextIcon, tint } from './controls';
import { FitText } from './controls/FitText';
import { GlowPill, PillGlyph } from './controls/GlowPill';
import { GestureHint, useGestures } from './useGestures';
import { BlurFill, EndCard, FullscreenChrome, IdleScreen, Preload, useChrome, useFullscreen, usePlaceAmbience, useStageScale, RoomBackdrop, type BackdropArea, WhereChip } from './stage';
import { bookOf, PLACES } from '@/lib/player/places';
import { STAGE } from '@/lib/player/stage';
import { BOOK_TEXT_SIZES, bookTextStep } from '@/lib/player/gestures';
import { coverOfBook, libraryLayout, tapZoneOf, OPEN_FIRST_MS, pageBox, readingSize, spreadOfPage, spreadsOf, turn, type Side } from '@/lib/player/plutoLibrary';
import { PooledMedia } from './PooledMedia';

/** client 2026-12-07 (idea 2): dust in the lectern's lamp light (fixed, so every render draws the same) */
const DUST = Array.from({ length: 9 }, (_, i) => ({ x: 34 + ((i * 29) % 32), y: 18 + ((i * 41) % 64), s: 1.5 + (i % 3) * 0.7, d: 4 + (i % 4) * 1.3, delay: -((i * 0.9) % 5) }));

const LIBRARY_CSS = `
.lib-turn{display:none}
@media (hover:none),(pointer:coarse){
.lib-turn{display:grid;place-items:center;position:absolute;top:50%;z-index:6;width:48px;height:48px;margin-top:-24px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(10,14,40,.55);color:#fff;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);box-shadow:0 4px 14px rgba(0,0,0,.45);-webkit-tap-highlight-color:transparent}
.lib-turn:active{transform:scale(.92);background:rgba(10,14,40,.8)}
.lib-turn-l{left:calc(env(safe-area-inset-left,0px) + 4px)}
.lib-turn-r{right:calc(env(safe-area-inset-right,0px) + 4px)}}
@keyframes libLamp { 0%,100% { opacity: .85 } 50% { opacity: 1 } }
@keyframes libDust { 0% { transform: translate3d(0,0,0); opacity: 0 } 20% { opacity: .9 } 80% { opacity: .6 } 100% { transform: translate3d(10px,-26px,0); opacity: 0 } }
@keyframes libCorner { 0%,70%,100% { transform: scale(.35) rotate(0deg); opacity: 0 } 78% { transform: scale(1) rotate(-6deg); opacity: 1 } 88% { transform: scale(.7) rotate(-2deg); opacity: .8 } }
@keyframes libIn { from { opacity: 0; transform: scale(1.03) } to { opacity: 1; transform: none } }
@keyframes libRing { 0% { opacity: .9; transform: scale(1) } 100% { opacity: 0; transform: scale(1.08) } }
@keyframes libSnow { from { transform: translate3d(0,-10vh,0) } to { transform: translate3d(-24px,110vh,0) } }
@keyframes pageNext { 0% { opacity: 0; transform: perspective(1400px) translateX(18%) rotateY(-28deg); transform-origin: 0% 50% } 100% { opacity: 1; transform: none } }
@keyframes pagePrev { 0% { opacity: 0; transform: perspective(1400px) translateX(-18%) rotateY(28deg); transform-origin: 100% 50% } 100% { opacity: 1; transform: none } }
@keyframes pageShade { 0% { opacity: .55 } 100% { opacity: 0 } }
`;

/** a few fixed snowflakes (nothing jumps between renders) */
const FLAKES = Array.from({ length: 22 }, (_, i) => ({ x: (i * 37) % 100, s: 2 + (i % 4), d: 7 + (i % 5) * 1.6, delay: -((i * 1.7) % 9) }));

/** paper, ink and the book's gold */
const PAPER = 'linear-gradient(180deg,#fbf3df,#f1e3c2)';
const INK = '#3a2a14';
const GOLD = '#c9a75a';

/**
 * A page's words. Only when they are longer than the page (they scroll) do they keep a swipe for themselves, so a swipe
 * on them scrolls and never turns the page or closes the book; words that fit let the swipe turn the page.
 */
function PageText({ text, size }: { text: string; size: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const f = () => setScrolls(el.scrollHeight > el.clientHeight + 2);
    f();
    const ro = new ResizeObserver(f);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, size]);
  return (
    // audit 3: words that fit sit in the middle of the page (a cast book's one line no longer hangs at the top).
    // touch-action (client 2026-12-08, iPad 「次のページに行けなかった」): the text box can scroll, so it is a touch area of
    // its own — a sideways swipe on the words was taken as a pan and the pointer cancelled, so the page never turned
    <div ref={ref} className={`min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap px-[6%] py-[5%] leading-[1.9] ${scrolls ? '' : 'flex flex-col justify-center'}`} style={{ fontFamily: MAGIC_SERIF, fontWeight: 600, fontSize: size, color: INK, touchAction: scrolls ? 'pan-y' : 'none' }} data-testid="book-text" data-size={size} data-scrolls={scrolls ? '1' : '0'} {...(scrolls ? { 'data-gesture-skip': '' } : {})}>
      {text}
    </div>
  );
}

/**
 * Client 2026-12-06 (step 3: Pluto as good as Mars): the maker's library on the shared stage. A lectern with the book
 * glowing in its frame (its cover, snow drifting, NOW READING · まもなくひらく · its title — never black), the
 * library's air, the maker's other books on the shelf. 〔よむ〕 (or, the first time, a moment in front of the lectern)
 * opens the book over the whole screen (the real fullscreen where the browser has one): upright a page at a time, turned
 * a two-page spread with bigger letters. A swipe turns the page (a short curl), two fingers make the letters bigger or
 * smaller, one tap shows the thin controls (←, the page arrows, the page count, Aａ), ← or a swipe down goes back to
 * the lectern; a swipe on words that scroll stays with the words. Past the last page: the end card — THE END with
 * 〔次の本〕〔もう一度〕〔もどる〕; a book waits for its reader, so the next one never opens by itself.
 * `background`: the library's picture (the maker's own room art once it is painted; the place's picture until then).
 */
export function PlutoLibrary({
  list,
  maker,
  name,
  glow,
  figure,
  background = null,
  area = null,
  autoOpen = true,
  readNow = false,
  onShow,
  onBack,
}: {
  list: HomeWork[];
  maker: string;
  name: string;
  glow: string;
  figure: string | null;
  /** the library's picture (a member's room art); none: the place's own */
  background?: string | null;
  /** where the room picture's own open book is (planetRoomsRig.json): the book now picked, printed on its pages */
  area?: BackdropArea | null;
  /** the first book opens by itself after a moment in front of the lectern */
  autoOpen?: boolean;
  /** client 2026-12-07 (冥王星のショー): opened from the show — the book opens at once, and closing it goes back to the show */
  readNow?: boolean;
  /** client 2026-12-07: マイ図書館's 〔ショー〕 (冥王星のショー); none: no pill */
  onShow?: () => void;
  onBack: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const reader = useRef<HTMLDivElement>(null);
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
  const [mode, setMode] = useState<'library' | 'read'>(readNow ? 'read' : 'library');
  const [auto, setAuto] = useState(autoOpen && !readNow);
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [end, setEnd] = useState(false);
  const [textAt, setTextAt] = useState(1);
  const now = list[Math.min(at, list.length - 1)];
  const book = useMemo(() => bookOf(now), [now]);
  const cover = coverOfBook(book.pages, now.thumbUrl);
  const title = book.title || now.title || '本';
  const L = libraryLayout(size.w, size.h, list.length > 1 ? 124 : 0, k);
  const portrait = L.orient === 'portrait';
  const spreads = useMemo(() => (portrait ? null : spreadsOf(book.pages)), [portrait, book.pages]);

  const open = (i?: number) => {
    setAuto(false);
    if (i !== undefined && i !== at) {
      setAt(i);
      setPage(0);
    }
    setEnd(false);
    setMode('read');
  };
  const toLibrary = useCallback(() => {
    setEnd(false);
    // from the show: closing the book is leaving the library (back to the show, where it was)
    if (readNow) return onBack();
    setMode('library');
  }, [readNow, onBack]);
  const next = at + 1 < list.length ? () => {
    setAt(at + 1);
    setPage(0);
    setDir(1);
    setEnd(false);
    setMode('read');
  } : null;

  // the first book opens by itself after a moment in front of the lectern
  useEffect(() => {
    if (!auto || mode !== 'library') return;
    const t = setTimeout(() => {
      setAuto(false);
      setMode('read');
    }, OPEN_FIRST_MS);
    return () => clearTimeout(t);
  }, [auto, mode]);

  const go = (d: 1 | -1) => {
    if (end) {
      if (d === -1) setEnd(false);
      return;
    }
    const n = turn(book.pages.length, spreads, page, d);
    if (n === null) {
      if (d === 1) setEnd(true);
      return;
    }
    setDir(d);
    setPage(n);
  };

  useFullscreen(reader, mode === 'read', toLibrary);
  const chrome = useChrome();
  // client 2026-12-08 (iPad: 「次のページに行けなかった」): a tap on the left / right third of the page turns it, the
  // middle shows the controls; the finger's x is kept from the pointer that just came up
  const tapX = useRef(0.5);
  const onReaderTap = () => {
    const z = tapZoneOf(tapX.current);
    if (z === 'next') go(1);
    else if (z === 'prev') go(-1);
    else chrome.show();
  };
  const readG = useGestures({ onTap: onReaderTap, onNext: () => go(1), onPrev: () => go(-1), onClose: toLibrary, onCheer: () => undefined, onZoom: (z) => setTextAt((i) => bookTextStep(i, z)) }, { off: mode !== 'read' || end });
  const libG = useGestures({ onClose: onBack, onNext: at + 1 < list.length ? () => setAt(at + 1) : undefined, onPrev: at > 0 ? () => setAt(at - 1) : undefined, onCheer: () => undefined }, { off: mode === 'read' });
  usePlaceAmbience(STAGE.pluto.ambience, mode === 'library' || end, null);

  const fs = readingSize(BOOK_TEXT_SIZES[textAt], !portrait, k, Math.min(size.w, size.h));
  const bar = 'calc(env(safe-area-inset-top, 0px) + 10px)';
  const bg = background || PLACES.pluto.bg;
  const d = L.stand.w;
  const p = book.pages[Math.min(page, book.pages.length - 1)];
  const spread = spreads ? spreads[spreadOfPage(spreads, page)] : null;
  const pageLabel = spreads && spread ? `${spread.pages.map((x) => x + 1).join('–')} / ${book.pages.length}` : `${page + 1} / ${book.pages.length}`;

  const shelf = list.length > 1 && (
    <div className="flex gap-3 overflow-x-auto px-1 pb-1" style={{ maskImage: 'linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent)' }} data-testid="library-shelf">
      {list.map((w, i) => {
        const b = bookOf(w);
        const c = coverOfBook(b.pages, w.thumbUrl);
        return (
          <button
            key={w.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setAt(i);
              setPage(0);
            }}
            className="stage-thumb flex w-[66px] shrink-0 flex-col items-center gap-1"
            aria-label={b.title || w.title || '本'}
            data-preview={b.title || w.title || undefined}
            data-testid="library-book"
          >
            <span className="relative block h-[84px] w-[60px] overflow-hidden rounded-[4px] bg-[#1e2a5a] bg-cover bg-center" style={{ backgroundImage: c ? `url(${c})` : undefined, border: `2px solid ${i === at ? glow : 'rgba(255,255,255,.25)'}`, boxShadow: i === at ? `0 0 12px ${tint(glow, 0.6)}` : '0 2px 6px rgba(0,0,0,.4)' }}>
              <i aria-hidden className="absolute inset-y-0 left-0 block w-[6px]" style={{ background: 'linear-gradient(90deg, rgba(0,0,0,.45), transparent)' }} />
              {!c && <span className="absolute inset-1 flex items-center justify-center text-center text-[10px] font-black text-amber-100">{b.title || w.title || '本'}</span>}
            </span>
            <FitText text={b.title || w.title || '本'} max={12} min={10} className="block w-full text-center text-white/85" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800 }} />
          </button>
        );
      })}
    </div>
  );

  /** one side of the open book */
  const side = (s: Side, key: string) => {
    if (s.kind === 'pic')
      return (
        <div key={key} className="relative min-h-0 flex-1 overflow-hidden" data-testid="book-side-pic">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.src} alt="" draggable={false} className="absolute inset-0 h-full w-full object-contain p-[4%]" />
        </div>
      );
    if (s.kind === 'blank') return <div key={key} className="min-h-0 flex-1" />;
    return <PageText key={key} text={book.pages[s.page]?.text ?? ''} size={fs} />;
  };

  return (
    <div ref={root} className="absolute inset-0 overflow-hidden text-white" data-testid="library" data-mode={mode} data-orient={L.orient}>
      <style>{LIBRARY_CSS}</style>
      {/* ---- the library: the lectern, the panel, the shelf ---- */}
      <div className="absolute inset-0 touch-manipulation" {...libG.bind}>
        <RoomBackdrop src={bg} area={background ? area : null} w={size.w} h={size.h} fill={cover} glow={glow} paper base="#0a1430" testId="library" />
        <div aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(circle at ${portrait ? '50% 36%' : '28% 52%'}, ${tint(glow, 0.2)}, transparent 60%), linear-gradient(rgba(6,10,32,.5), rgba(6,10,32,.1) 35%, rgba(6,10,32,.7))` }} />
        {FLAKES.map((f, i) => (
          <i key={i} aria-hidden className="pointer-events-none absolute top-0 block rounded-full bg-white/80" style={{ left: `${f.x}%`, width: f.s, height: f.s, boxShadow: '0 0 6px rgba(255,255,255,.8)', animation: `libSnow ${f.d}s ${f.delay}s linear infinite` }} />
        ))}
        <div className="absolute inset-x-0 z-[10] flex items-center gap-2 px-3" style={{ top: bar }}>
          <button
            type="button"
            className="shrink-0 rounded-full px-4 py-2 text-[13px] text-white"
            style={{ minHeight: 44, fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: '0.1em', background: 'rgba(255,255,255,.08)', border: `1px solid ${tint(glow, 0.55)}`, boxShadow: `0 0 12px ${tint(glow, 0.3)}`, backdropFilter: 'blur(8px)' }}
            onClick={(e) => {
              e.stopPropagation();
              onBack();
            }}
            data-testid="place-back"
          >
            ← もどる
          </button>
          {onShow && <GlowPill label="ショー" color={glow} compact icon={<PillGlyph kind="book" size={18} />} onPress={onShow} testId="library-show" />}
          <div className="min-w-0 flex-1 pr-14 text-center">
            <WhereChip planet="pluto"label={name} glow={glow} testId="library-name" />
          </div>
        </div>
        {/* the lectern: the book glowing in its gold frame (never black) */}
        <button
          type="button"
          className="absolute overflow-hidden rounded-[18px]"
          style={{ left: L.stand.x, top: L.stand.y, width: d, height: d, boxShadow: `0 0 0 5px #1e2a5a, 0 0 0 7px ${GOLD}, 0 0 ${d * 0.12}px ${tint(glow, 0.6)}, 0 18px 40px rgba(0,0,0,.6)`, animation: 'libIn .5s both' }}
          onClick={(e) => {
            e.stopPropagation();
            open();
          }}
          aria-label={`${title}をよむ`}
          data-testid="library-stand"
        >
          <IdleScreen size={d} jacket={cover} title={title} glow={glow} planet="pluto" beam={false} testId="library" />
          {/* client 2026-12-07 (idea 2): the lamp over the lectern — a cone of warm light with dust drifting in it, and the
              corner of the book's page lifting now and then, as if a draught turned it */}
          <i aria-hidden className="pointer-events-none absolute inset-0 block" style={{ background: 'linear-gradient(170deg, rgba(255,226,160,.28), rgba(255,226,160,.06) 55%, transparent 75%)', clipPath: 'polygon(38% 0, 62% 0, 96% 100%, 4% 100%)', mixBlendMode: 'screen', animation: 'libLamp 5.5s ease-in-out infinite' }} />
          {DUST.map((m, i) => (
            <i key={i} aria-hidden className="pointer-events-none absolute block rounded-full" style={{ left: `${m.x}%`, top: `${m.y}%`, width: m.s, height: m.s, background: 'rgba(255,236,190,.9)', boxShadow: '0 0 4px rgba(255,220,150,.9)', animation: `libDust ${m.d}s ${m.delay}s ease-in-out infinite` }} />
          ))}
          <i aria-hidden className="pointer-events-none absolute right-0 bottom-0 block" style={{ width: d * 0.16, height: d * 0.16, background: 'linear-gradient(225deg, rgba(10,16,40,.0) 48%, #f3e6c8 50%, #d9c79f 100%)', boxShadow: '-3px -3px 8px rgba(0,0,0,.35)', transformOrigin: '100% 100%', animation: 'libCorner 7s ease-in-out infinite' }} data-testid="library-corner" />
          {auto && <i className="pointer-events-none absolute inset-0 block rounded-[inherit]" style={{ border: `3px solid ${glow}`, animation: 'libRing 1.1s ease-out infinite' }} />}
        </button>
        {/* the panel: upright under the lectern; sideways beside it */}
        <div className={`absolute flex flex-col gap-2.5 ${portrait ? 'items-center' : 'items-start justify-center'}`} style={{ left: L.panel.x, top: L.panel.y, width: L.panel.w, height: portrait ? undefined : L.panel.h }} data-testid="library-panel">
          <span className="tracking-[0.3em] text-white/70" style={{ fontSize: 11 * k, fontFamily: MAGIC_ROUND, fontWeight: 800 }}>
            {maker} の本
          </span>
          <FitText text={title} max={(portrait ? 20 : 26) * k} min={13} className={`block w-full ${portrait ? 'text-center' : ''}`} style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: '0.04em', textShadow: `0 0 14px ${tint(glow, 0.7)}, 0 1px 4px #000` }} testId="library-title" />
          <GlowPill label={auto ? 'まもなくひらく' : 'よむ'} color={glow} icon={<PillGlyph kind="book" />} onPress={() => open()} testId="library-read" />
          {!portrait && shelf}
        </div>
        {libG.hearts}
        {portrait && shelf && (
          <div className="absolute inset-x-0 bottom-0 z-[5] px-4" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
            {shelf}
          </div>
        )}
      </div>

      {/* ---- the book over the whole screen ---- */}
      {mode === 'read' && (
        <div
          ref={reader}
          className="absolute inset-0 z-[40] overflow-hidden bg-[#0a1430]"
          // touch-action none: iPad Safari took a sideways swipe for its own pan and cancelled the pointer, so the page never turned
          style={{ animation: 'libIn .35s both', touchAction: 'none' }}
          onPointerUpCapture={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            tapX.current = r.width > 0 ? (e.clientX - r.left) / r.width : 0.5;
          }}
          {...readG.bind} data-testid="book-reader" data-page={page + 1} data-pages={book.pages.length} data-spread={spreads ? 'two' : 'one'}>
          <BlurFill src={cover || bg} />
          <i aria-hidden className="absolute inset-0 block" style={{ background: `radial-gradient(circle at 50% 50%, ${tint(glow, 0.18)}, rgba(6,10,32,.82) 75%)` }} />
          <div
            key={`${now.id}-${spread ? spreadOfPage(spreads!, page) : page}`}
            className={`absolute flex overflow-hidden rounded-[12px] ${spreads ? 'flex-row' : 'flex-col'}`}
            style={{
              top: 'calc(env(safe-area-inset-top, 0px) + 16px)',
              bottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)',
              left: 'calc(env(safe-area-inset-left, 0px) + 12px)',
              right: 'calc(env(safe-area-inset-right, 0px) + 12px)',
              margin: 'auto',
              maxWidth: spreads ? Math.min(size.w - 24, (size.h - 32) * 1.6) : pageBox(size.w, size.h).w,
              maxHeight: spreads ? undefined : pageBox(size.w, size.h).h,
              // client 2026-12-08 (クオリティの提案5): the painted paper (the plain cream under it until it loads)
              background: `url(/planets/pluto-book/paper.webp) center / cover, ${PAPER}`,
              boxShadow: `0 0 0 5px #1e2a5a, 0 0 0 7px ${GOLD}, 0 0 ${Math.min(size.w, size.h) * 0.08}px ${tint(glow, 0.5)}, 0 20px 50px rgba(0,0,0,.6)`,
              animation: `${dir === 1 ? 'pageNext' : 'pagePrev'} .42s cubic-bezier(.2,.7,.2,1) both`,
            }}
            data-testid="book-page"
          >
            {spreads && spread ? (
              <>
                {side(spread.left, 'l')}
                <i aria-hidden className="block w-[18px] shrink-0" style={{ background: 'linear-gradient(90deg, rgba(0,0,0,0), rgba(60,40,10,.28) 45%, rgba(60,40,10,.28) 55%, rgba(0,0,0,0))' }} />
                {side(spread.right, 'r')}
              </>
            ) : (
              <>
                <div className="shrink-0 truncate border-b px-4 py-2 text-center text-[15px]" style={{ borderColor: `${GOLD}99`, color: INK, fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: '0.06em', opacity: chrome.shown ? 0 : 1, transition: 'opacity .2s' }} data-testid="book-title">
                  {title}
                </div>
                {p.pic && (
                  <div className="relative shrink-0 overflow-hidden" style={{ height: p.text ? '46%' : '86%' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.pic} alt="" draggable={false} className="absolute inset-0 h-full w-full object-contain p-[3%]" />
                  </div>
                )}
                {p.text ? side({ kind: 'text', page }, 't') : <div className="flex-1" />}
              </>
            )}
            <i aria-hidden className="pointer-events-none absolute inset-0 block" style={{ background: `linear-gradient(${dir === 1 ? '90deg' : '270deg'}, rgba(0,0,0,.35), transparent 40%)`, animation: 'pageShade .42s ease-out both' }} />
            <span className="pointer-events-none absolute bottom-1.5 right-3 text-[11px] tabular-nums" style={{ color: `${INK}aa`, fontFamily: MAGIC_SERIF, fontWeight: 700 }} data-testid="book-count">
              {pageLabel}
            </span>
          </div>
          {/* ‹ › always there on a touch screen (a mouse has the shared edge arrows) */}
          {!end && (
            <>
              {/* turned on the finger’s lift (a click after a swipe can be swallowed by the browser) — the lift still reaches the gesture tracker, which keeps count of fingers down; the click is for a keyboard */}
              <button type="button" className="lib-turn lib-turn-l" style={{ visibility: page === 0 ? 'hidden' : 'visible' }} onPointerUp={() => go(-1)} onClick={(e) => (e.stopPropagation(), e.detail === 0 && go(-1))} aria-label="前のページ" data-testid="book-turn-prev">
                <span className="block rotate-180">
                  <NextIcon size={18} />
                </span>
              </button>
              <button type="button" className="lib-turn lib-turn-r" onPointerUp={() => go(1)} onClick={(e) => (e.stopPropagation(), e.detail === 0 && go(1))} aria-label="次のページ" data-testid="book-turn-next">
                <NextIcon size={18} />
              </button>
            </>
          )}
          {/* a cast member reads their own book aloud, page by page */}
          {p.voice && !end && <PooledMedia key={`voice-${now.id}-${page}`} kind="audio" src={p.voice} autoPlay />}
          {readG.hearts}
          {chrome.shown && !end && (
            <FullscreenChrome title={title} maker={maker} glow={glow} blocked={false} onBack={toLibrary} onPlay={() => undefined} testId="book">
              <div className="flex flex-col items-center gap-3">
              <div className="flex items-center gap-4" data-testid="book-controls">
                <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/10 text-[13px] font-black" onClick={() => setTextAt((i) => bookTextStep(i, 'in'))} aria-label="文字を小さく" data-testid="book-smaller">
                  Aa
                </button>
                <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/10 disabled:opacity-30" disabled={page === 0} onClick={() => go(-1)} aria-label="前のページ" data-testid="book-prev">
                  <span className="block rotate-180">
                    <NextIcon size={16} />
                  </span>
                </button>
                <span className="min-w-[64px] text-center text-[13px] tabular-nums" style={{ fontFamily: MAGIC_SERIF, fontWeight: 700 }}>
                  {pageLabel}
                </span>
                <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/10" onClick={() => go(1)} aria-label="次のページ" data-testid="book-next">
                  <NextIcon size={16} />
                </button>
                <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-white/10 text-[17px] font-black" onClick={() => setTextAt((i) => bookTextStep(i, 'out'))} aria-label="文字を大きく" data-testid="book-bigger">
                  Aa
                </button>
              </div>
              {/* audit 2: マイ図書館 opens its first book by itself, so the library's 〔ショー〕 was hidden behind it — it is here too */}
              {onShow && !readNow && (
                <div className="flex justify-center">
                  <GlowPill label="ショー" color={glow} compact icon={<PillGlyph kind="book" size={18} />} onPress={onShow} testId="book-show" />
                </div>
              )}
              </div>
            </FullscreenChrome>
          )}
          <GestureHint id="pluto-read" text="‹ › か左右のはしをタップでページをめくる・まん中をタップで操作" compact />
          {end && (
            <EndCard
              planet="pluto"
              testId="book-end"
              auto={false}
              icon={figure}
              maker={maker}
              title={title}
              jacket={cover}
              glow={glow}
              onAgain={() => {
                setPage(0);
                setDir(1);
                setEnd(false);
              }}
              onNext={next}
              nextPic={at + 1 < list.length ? coverOfBook(bookOf(list[at + 1]).pages, list[at + 1].thumbUrl) : null}
              onVisit={null}
              onBack={toLibrary}
            />
          )}
        </div>
      )}
      {(() => {
        const nx = list[at + 1];
        return <Preload src={nx ? coverOfBook(bookOf(nx).pages, nx.thumbUrl) : null} kind="image" testId="library-preload" />;
      })()}
    </div>
  );
}
