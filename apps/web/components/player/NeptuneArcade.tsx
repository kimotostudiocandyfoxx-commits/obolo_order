'use client';

import type { GameView, HomeWork } from '@obolo/shared';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GameFrame, type GameOver } from '@/components/atelier/GamePlay';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from './controls';
import { FitText } from './controls/FitText';
import { PillGlyph } from './controls/GlowPill';
import { BrushUi, InkButton } from '@/components/brushui';
import { GestureHint, useGestures } from './useGestures';
import { EndCard, IdleScreen, Preload, useChrome, useFullscreen, usePlaceAmbience, useStageScale, RoomBackdrop, type BackdropArea, WhereChip } from './stage';
import { PLACES } from '@/lib/player/places';
import { STAGE } from '@/lib/player/stage';
import { arcadeLayout, ATTRACT_EVERY_MS, ATTRACT_IDLE_MS, cardColours, coverOf, coverTemplate, OVER_CARD_MS, overWord } from '@/lib/player/neptuneArcade';

const ARCADE_CSS = `
@keyframes arcadeIn { from { opacity: 0; transform: scale(1.04) } to { opacity: 1; transform: none } }
@keyframes arcadeBlink { 0%,100% { opacity: 1 } 50% { opacity: .35 } }
@keyframes arcadeBreathe { 0%,100% { opacity: .95 } 50% { opacity: .6 } }
@keyframes arcadeMarquee { 0% { background-position: 0% 50% } 100% { background-position: 200% 50% } }
@keyframes arcadeBubble { 0% { transform: translate3d(0,0,0); opacity: 0 } 15% { opacity: .8 } 100% { transform: translate3d(6px,-120px,0); opacity: 0 } }
@keyframes arcadeBar { from { opacity: 1 } to { opacity: .28 } }
`;

/** a game with no painted cover yet: a card drawn in code — the title big on the sea's colours, the maker's figure if any */
export function CoverCard({ id, title, figure, size, glow, template }: { id: string; title: string; figure: string | null; size: number; glow: string; /** client 2026-12-08: the genre's painted cover template (coverTemplate) under the title */ template?: string | null }) {
  const c = cardColours(id);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: template ? `linear-gradient(180deg, rgba(4,10,40,.55), rgba(4,10,40,0) 46%), url(${template}) center / cover, radial-gradient(circle at 30% 20%, ${c.a}, ${c.b} 72%)` : `radial-gradient(circle at 30% 20%, ${c.a}, ${c.b} 72%)` }} data-testid="arcade-cover-card" data-template={template ? '1' : undefined}>
      {!template && Array.from({ length: 9 }, (_, i) => (
        <i key={i} aria-hidden className="absolute block rounded-full border border-white/60 bg-white/15" style={{ left: `${(i * 37) % 92}%`, bottom: `${(i * 23) % 40}%`, width: 6 + (i % 4) * 4, height: 6 + (i % 4) * 4, animation: `arcadeBubble ${3 + (i % 3)}s ${i * 0.4}s ease-in infinite` }} />
      ))}
      {figure && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={figure} alt="" draggable={false} className="absolute bottom-[6%] left-1/2 h-[52%] -translate-x-1/2 object-contain" style={{ filter: 'none' }} />
      )}
      <div className="absolute inset-x-[8%] top-[10%] flex flex-col items-center gap-1 text-center">
        <span className="tracking-[0.35em] text-white/80" style={{ fontSize: Math.max(9, size * 0.045), fontFamily: MAGIC_ROUND, fontWeight: 800 }}>
          GAME
        </span>
        <span className="leading-tight text-white" style={{ fontSize: Math.max(14, size * 0.1), fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: '0 2px 5px rgba(0,0,0,.7)', ...(template ? { WebkitTextStroke: `${Math.max(1, size * 0.008)}px rgba(6,12,48,.85)`, paintOrder: 'stroke fill' } : {}), display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {title || 'ゲーム'}
        </span>
      </div>
    </div>
  );
}

/** the attract screen in the cabinet: the cover (never black), bubbles, PRESS START blinking */
function Attract({ w, size, glow }: { w: HomeWork; size: number; glow: string }) {
  const cover = coverOf(w);
  return (
    <div className="pointer-events-none absolute inset-0" data-testid="arcade-attract" data-cover={cover.kind}>
      {cover.kind === 'art' ? <IdleScreen size={size} jacket={cover.src} title={w.title ?? ''} glow={glow} planet="neptune" beam={false} testId="arcade" /> : <CoverCard id={w.id} title={w.title ?? ''} figure={cover.figure} size={size} glow={glow} template={coverTemplate(w)} />}
      {cover.kind === 'card' && (
        <span className="absolute inset-x-0 bottom-[7%] text-center tracking-[0.2em] text-white" style={{ fontSize: Math.max(10, size * 0.055), fontFamily: MAGIC_ROUND, fontWeight: 800, textShadow: '0 1px 4px rgba(0,0,0,.85)', animation: 'arcadeBreathe 2.4s ease-in-out infinite' }} data-testid="arcade-tap">
          タップであそぶ
        </span>
      )}
    </div>
  );
}

/**
 * Client 2026-12-06 (step 3: Neptune as good as Mars): the maker's game center on the shared stage. A big cabinet with
 * the game's cover as its attract screen (never black), its name on a marquee that never cuts it, the arcade's air; the
 * maker's other games to pick. 〔あそぶ〕 (or a tap on the screen) opens the game over the whole screen (the real
 * fullscreen where the browser has one). The game itself takes every touch, so its thin bar sits above it: ← and the
 * title, faint after 3 s; a tap on it brings it back, a swipe down on it goes back to the arcade. A run that ends (the
 * game's G.over / G.win) brings the end card — GAME OVER / CLEAR! with 〔次のゲーム〕〔もう一度〕〔もどる〕; a game waits for
 * the player, so the next one never starts by itself. Sideways the cabinet stands on the left and its panel beside it.
 */
export function NeptuneArcade({
  list,
  maker,
  name,
  glow,
  figure,
  game,
  onBack,
  bg = PLACES.neptune.bg,
  area = null,
  playNow = false,
  onShow,
}: {
  list: HomeWork[];
  maker: string;
  name: string;
  glow: string;
  figure: string | null;
  game: (w: HomeWork) => Promise<GameView | null>;
  onBack: () => void;
  /** client 2026-12-06: the maker's own room (a Neptune room type in their member colour); none: the shared arcade */
  bg?: string;
  /** where the room picture's own display is (planetRoomsRig.json): it shows the game now picked, never blank */
  area?: BackdropArea | null;
  /** client 2026-12-07 (海王星のショー): opened from the show — the game starts at once, and leaving it goes back to the show */
  playNow?: boolean;
  /** client 2026-12-07: マイゲームセンター's 〔ショー〕 (海王星のショー); none: no pill */
  onShow?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const play = useRef<HTMLDivElement>(null);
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
  const [mode, setMode] = useState<'arcade' | 'play'>(playNow ? 'play' : 'arcade');
  const [run, setRun] = useState(0);
  const [over, setOver] = useState<GameOver | null>(null);
  const now = list[Math.min(at, list.length - 1)];
  // the games, loaded once each (the next one early)
  const cache = useRef(new Map<string, Promise<GameView | null>>());
  const load = useCallback(
    (w: HomeWork) => {
      let p = cache.current.get(w.id);
      if (!p) {
        p = game(w).catch(() => null);
        cache.current.set(w.id, p);
      }
      return p;
    },
    [game],
  );
  const [g, setG] = useState<GameView | null | 'none'>(null);
  useEffect(() => {
    let live = true;
    setG(null);
    void load(now).then((x) => live && setG(x ?? 'none'));
    const nx = list[at + 1];
    if (nx) void load(nx);
    return () => {
      live = false;
    };
  }, [now, at, list, load]);

  const toArcade = useCallback(() => {
    setOver(null);
    // from the show: leaving the game is leaving the game center (back to the show, where it was)
    if (playNow) return onBack();
    setMode('arcade');
  }, [playNow, onBack]);
  const start = (i?: number) => {
    if (i !== undefined) setAt(i);
    setOver(null);
    setRun((r) => r + 1);
    setMode('play');
  };
  const next = at + 1 < list.length ? () => start(at + 1) : null;
  // client 2026-12-07 (idea 2): attract mode — left alone in front of the cabinet for a while, it goes through the maker's
  // games by itself (cover after cover, like an arcade's demo); any touch stops it for a while
  const touched = useRef(0);
  useEffect(() => {
    if (mode !== 'arcade' || list.length < 2) return;
    touched.current = performance.now();
    const id = setInterval(() => {
      if (performance.now() - touched.current < ATTRACT_IDLE_MS) return;
      setAt((a) => (a + 1) % list.length);
    }, ATTRACT_EVERY_MS);
    return () => clearInterval(id);
  }, [mode, list.length]);
  // a run ended: the game's own result shows for a moment, then the end card
  const overTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (overTimer.current && clearTimeout(overTimer.current)), []);
  const onOver = useCallback((r: GameOver) => {
    if (overTimer.current) clearTimeout(overTimer.current);
    overTimer.current = setTimeout(() => setOver(r), OVER_CARD_MS);
  }, []);

  useFullscreen(play, mode === 'play', toArcade);
  const chrome = useChrome();
  const showChrome = chrome.show;
  useEffect(() => {
    if (mode === 'play') showChrome();
  }, [mode, run, showChrome]);
  const barG = useGestures({ onTap: chrome.show, onClose: toArcade }, { off: mode !== 'play' });
  const arcadeG = useGestures({ onClose: onBack, onNext: next ? () => setAt(at + 1) : undefined, onPrev: at > 0 ? () => setAt(at - 1) : undefined, onCheer: () => undefined }, { off: mode === 'play' });
  usePlaceAmbience(STAGE.neptune.ambience, mode === 'arcade' || !!over, null);

  const row = list.length > 1 ? 112 : 0;
  const L = arcadeLayout(size.w, size.h, row);
  const cw = L.cabinet.w;
  const screen = cw - 24;
  const portrait = L.orient === 'portrait';
  const bar = 'calc(env(safe-area-inset-top, 0px) + 10px)';
  const title = now.title || 'ゲーム';

  const games = list.length > 1 && (
    <div className={`flex gap-3 overflow-x-auto px-1 pb-1 ${portrait ? 'justify-start' : ''}`} style={{ maskImage: 'linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent)' }} data-testid="arcade-games">
      {list.map((w, i) => {
        const c = coverOf(w);
        const col = cardColours(w.id);
        return (
          <button
            key={w.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setAt(i);
            }}
            className="stage-thumb flex w-[72px] shrink-0 flex-col items-center gap-1"
            aria-label={w.title ?? 'ゲーム'}
            data-preview={w.title || undefined}
            data-testid="arcade-game"
          >
            <span className="relative block h-[84px] w-[64px] overflow-hidden rounded-lg bg-cover bg-center" style={{ backgroundImage: c.kind === 'art' ? `url(${c.src})` : `url(${coverTemplate(w)}), radial-gradient(circle at 30% 20%, ${col.a}, ${col.b} 72%)`, border: `2px solid ${i === at ? glow : 'rgba(255,255,255,.25)'}`, transform: i === at ? 'translateY(-3px)' : undefined, transition: 'transform .2s' }}>
              {/* audit L4: a game with no cover is the drawn card here too (its title, the maker's figure), never a plain tile */}
              {c.kind === 'card' && <CoverCard id={w.id} title={w.title ?? ''} figure={c.figure} size={64} glow={glow} template={coverTemplate(w)} />}
            </span>
            <FitText text={w.title || 'ゲーム'} max={12} min={10} className="block w-full text-center text-white/85" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800 }} />
          </button>
        );
      })}
    </div>
  );

  return (
    <div ref={root} className="absolute inset-0 overflow-hidden text-white" data-testid="game-center" data-mode={mode} data-orient={L.orient} onPointerDownCapture={() => (touched.current = performance.now())} onKeyDownCapture={() => (touched.current = performance.now())}>
      <BrushUi planet="neptune" className="contents">
      <style>{ARCADE_CSS}</style>
      {/* ---- the arcade ---- */}
      <div className="absolute inset-0 touch-manipulation" {...arcadeG.bind}>
        <RoomBackdrop src={bg} area={area} w={size.w} h={size.h} fill={portrait ? (() => { const c = coverOf(now); return c.kind === 'art' ? c.src : null; })() : null /* audit 3: sideways / a computer — the room's own screen is a soft glow, not a second big cover */} glow={glow} base="#141a52" testId="arcade-room" />
        <div aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(circle at ${portrait ? '50% 36%' : '28% 50%'}, ${tint(glow, 0.22)}, transparent 60%), linear-gradient(rgba(4,8,30,.55), rgba(4,8,30,.12) 35%, rgba(4,8,30,.72))` }} />
        <div className="absolute inset-x-0 z-[10] flex items-center gap-2 px-3" style={{ top: bar }}>
          <InkButton
            variant="secondary"
            size="sm"
            sound="cancel"
            className="shrink-0"
            onClick={(e) => {
              e.stopPropagation();
              onBack();
            }}
            data-testid="place-back"
          >
            もどる
          </InkButton>
          {onShow && (
            <InkButton variant="quiet" size="sm" className="shrink-0" icon={<PillGlyph kind="game" size={18} />} onClick={(e) => (e.stopPropagation(), onShow())} data-testid="arcade-show">
              ショー
            </InkButton>
          )}
          <div className="min-w-0 flex-1 pr-14 text-center">
            <WhereChip planet="neptune" label={name} glow={glow} />
          </div>
        </div>
        {/* the cabinet: the marquee (the name, never cut), the screen (the attract), a control deck */}
        <div className="absolute rounded-[22px] p-3 pb-4" style={{ left: L.cabinet.x, top: L.cabinet.y, width: cw, background: 'linear-gradient(180deg,#22336e,#0f1640)', boxShadow: `0 0 0 3px #060a24, 0 0 0 5px ${tint(glow, 0.5)}, 0 16px 30px rgba(0,0,0,.5), inset 0 0 18px rgba(0,0,0,.6)`, animation: 'arcadeIn .5s both' }} data-testid="arcade-cabinet">
          <div className="mb-2 rounded-lg px-3 py-1.5" style={{ background: `linear-gradient(90deg, ${tint(glow, 0.85)}, ${glow}, ${tint(glow, 0.85)})`, boxShadow: 'inset 0 -2px 0 rgba(0,0,0,.25)' }} data-testid="arcade-marquee">
            <FitText text={title} max={Math.max(14, cw * 0.06)} min={10} className="block w-full text-center text-white" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, textShadow: '0 1px 3px rgba(0,0,0,.8)' }} testId="arcade-title" />
          </div>
          <button
            type="button"
            className="relative block aspect-[3/4] w-full overflow-hidden rounded-xl bg-[#0a1030] ring-2 ring-black"
            onClick={(e) => {
              e.stopPropagation();
              if (g && g !== 'none') start();
            }}
            aria-label={`${title}であそぶ`}
            data-testid="arcade-screen"
          >
            <Attract w={now} size={screen} glow={glow} />
            {g === 'none' && <span className="absolute inset-x-0 bottom-3 text-center text-[12px] font-bold text-white/85">このゲームは、いまは遊べないみたい</span>}
          </button>
          {/* the control deck: a stick and two buttons, drawn */}
          <div aria-hidden className="mt-3 flex items-center justify-center gap-[12%]">
            <span className="relative block rounded-full bg-[#1b2148] shadow-[inset_0_-3px_0_#000]" style={{ width: cw * 0.11, height: cw * 0.11 }}>
              <i className="absolute left-1/2 top-1/2 block -translate-x-1/2 -translate-y-[70%] rounded-full bg-[#e9eefc] shadow-[0_2px_0_#7b84a8]" style={{ width: cw * 0.06, height: cw * 0.06 }} />
            </span>
            <span className="block rounded-full" style={{ width: cw * 0.075, height: cw * 0.075, background: '#ff5fd2', boxShadow: 'inset 0 -3px 0 rgba(0,0,0,.3)' }} />
            <span className="block rounded-full" style={{ width: cw * 0.075, height: cw * 0.075, background: '#5ff0ff', boxShadow: 'inset 0 -3px 0 rgba(0,0,0,.3)' }} />
          </div>
        </div>
        {/* the panel: upright under the cabinet; sideways beside it */}
        <div className={`absolute flex flex-col gap-3 ${portrait ? 'items-center' : 'items-start justify-center'}`} style={{ left: L.panel.x, top: L.panel.y, width: L.panel.w, height: portrait ? undefined : L.panel.h }} data-testid="arcade-panel">
          {!portrait && (
            <>
              <span className="tracking-[0.3em] text-white/70" style={{ fontSize: 11 * k, fontFamily: MAGIC_ROUND, fontWeight: 800 }}>
                {maker} のゲーム
              </span>
              <FitText text={title} max={26 * k} min={14} className="block w-full" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: '0.04em', textShadow: '0 1px 4px #000' }} testId="arcade-panel-title" />
              {g && g !== 'none' && g.howTo ? (
                <p className="max-w-[460px] text-white/85" style={{ fontSize: 13 * k, fontFamily: MAGIC_ROUND, fontWeight: 700, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }} data-testid="arcade-howto">
                  {g.howTo}
                </p>
              ) : null}
            </>
          )}
          <InkButton variant="primary" size="lg" breathe={!!g && g !== 'none'} disabled={g === null} icon={<PillGlyph kind="game" />} onClick={(e) => (e.stopPropagation(), g && g !== 'none' && start())} data-testid="arcade-play">
            {g === null ? 'じゅんびちゅう…' : 'あそぶ'}
          </InkButton>
          {!portrait && games}
        </div>
        {arcadeG.hearts}
        {portrait && games && (
          <div className="absolute inset-x-0 bottom-0 z-[5] px-4" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
            {games}
          </div>
        )}
      </div>

      {/* ---- the game over the whole screen ---- */}
      {mode === 'play' && g && g !== 'none' && (
        <div ref={play} className="absolute inset-0 z-[40] flex flex-col bg-black" style={{ animation: 'arcadeIn .3s both' }} data-testid="game-full">
          {/* the thin bar above the game (the game takes every touch inside it): ←, the title; faint after 3 s */}
          <div className="relative z-[2] flex shrink-0 touch-manipulation items-center gap-3 px-3 pb-2" style={{ paddingTop: 'max(8px, env(safe-area-inset-top))', background: 'linear-gradient(rgba(10,16,48,.95), rgba(10,16,48,.75))', borderBottom: `1px solid ${tint(glow, 0.45)}`, animation: chrome.shown ? undefined : 'arcadeBar .6s both' }} {...barG.bind} data-testid="game-bar">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toArcade();
              }}
              aria-label="もどる"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 text-base font-bold"
              data-testid="game-full-back"
            >
              ←
            </button>
            <FitText text={title} max={15} min={11} className="block min-w-0 flex-1" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 0 10px ${tint(glow, 0.6)}` }} />
            <span className="shrink-0 text-[11px] text-white/70" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800 }}>
              {maker}
            </span>
          </div>
          <GameFrame key={`${now.id}-${run}`} game={g} own={false} onOver={onOver} className="min-h-0 flex-1" />
          <i aria-hidden className="block shrink-0" style={{ height: 'env(safe-area-inset-bottom, 0px)' }} />
          <GestureHint id="neptune-play" text="上のバーを下にスワイプでもどる" top="calc(env(safe-area-inset-top, 0px) + 64px)" compact />
          {over && (
            <EndCard
              planet="neptune"
              testId="game-end"
              kicker={overWord(over.won)}
              auto={false}
              icon={figure}
              maker={maker}
              title={title}
              jacket={(() => {
                const c = coverOf(now);
                return c.kind === 'art' ? c.src : null;
              })()}
              glow={glow}
              onAgain={() => start()}
              onNext={next}
              nextPic={(() => {
                const n = at + 1 < list.length ? coverOf(list[at + 1]) : null;
                return n && n.kind === 'art' ? n.src : null;
              })()}
              onVisit={null}
              onBack={toArcade}
            />
          )}
        </div>
      )}
      {(() => {
        const nx = list[at + 1];
        const c = nx ? coverOf(nx) : null;
        return <Preload src={c && c.kind === 'art' ? c.src : null} kind="image" testId="arcade-preload" />;
      })()}
      </BrushUi>
    </div>
  );
}
