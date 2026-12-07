'use client';

import type { HomeWork } from '@obolo/shared';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { CONTROL_KEYFRAMES, MAGIC_ROUND, MAGIC_SERIF, SeekBar, TransportButtons, tint } from './controls';
import { FitText } from './controls/FitText';
import { GlowPill, PillGlyph } from './controls/GlowPill';
import { GestureHint, useGestures } from './useGestures';
import { BlurFill, EndCard, FullscreenChrome, IdleScreen, PooledMedia, Preload, useChrome, useFullscreen, usePlaceAmbience, useStageScale, RoomBackdrop, type BackdropArea, WhereChip } from './stage';
import { PLACES, radioOf } from '@/lib/player/places';
import { STAGE } from '@/lib/player/stage';
import { installMediaPrimer } from '@/lib/player/mediaPool';
import { ONAIR_LEAD_MS, onAirLayout, radioWords, WAVE_BARS, wordAt } from '@/lib/player/venusRadio';

installMediaPrimer();

/** a show with no sound behind it (a placeholder picture) plays for this long */
const SILENT_SHOW_S = 6;

const VENUS_CSS = `
@keyframes venusWave { from { transform: scaleY(.25) } to { transform: scaleY(1) } }
@keyframes venusOnAir { 0%,100% { opacity: 1; box-shadow: 0 0 10px #ff3b5c } 50% { opacity: .55; box-shadow: 0 0 2px #ff3b5c } }
@keyframes venusLine { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
@keyframes venusIn { from { opacity: 0; transform: scale(1.04) } to { opacity: 1; transform: none } }
@keyframes venusRing { 0% { transform: scale(1); opacity: .55 } 100% { transform: scale(1.12); opacity: 0 } }
`;

/** the red ON AIR light with its words */
function OnAirBadge({ maker, size = 12 }: { maker?: string; size?: number }) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1" style={{ background: 'rgba(20,6,16,.55)', border: '1px solid rgba(255,90,120,.55)', backdropFilter: 'blur(8px)' }} data-testid="radio-onair-badge">
      <i className="block h-2.5 w-2.5 shrink-0 rounded-full bg-[#ff3b5c]" style={{ animation: 'venusOnAir 1.4s ease-in-out infinite' }} />
      <b className="shrink-0 tracking-[0.3em] text-[#ffd7de]" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, fontSize: size }}>
        ON AIR
      </b>
      {maker ? (
        <span className="min-w-0 truncate text-white/80" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, fontSize: size * 0.95 }}>
          {maker}
        </span>
      ) : null}
    </span>
  );
}

/** the waveform in the member colour: alive while the show plays, resting when paused */
function Waveform({ color, playing, height }: { color: string; playing: boolean; height: number }) {
  return (
    <div className="flex w-full items-center justify-center gap-[3px]" style={{ height }} aria-hidden data-testid="radio-wave" data-playing={playing ? '1' : '0'}>
      {WAVE_BARS.map((b, i) => (
        <i
          key={i}
          className="block flex-1 rounded-full"
          style={{
            maxWidth: 6,
            height: `${b.base * 100}%`,
            background: `linear-gradient(${tint(color, 0.95)}, ${tint(color, 0.45)})`,
            boxShadow: `0 0 8px ${tint(color, 0.55)}`,
            transformOrigin: '50% 50%',
            animation: `venusWave ${b.ms}ms ease-in-out ${b.delay}ms infinite alternate`,
            animationPlayState: playing ? 'running' : 'paused',
          }}
        />
      ))}
    </div>
  );
}

/**
 * Client 2026-12-06 (step 3: Venus as good as Mars): the maker's radio station on the shared stage. The station: a
 * glowing monitor with the show in front (the shared idle screen — its picture blurred and breathing, ON AIR · まもなく
 * 放送, never plain), the station's air under it, their shows to pick. The first show goes ON AIR by itself; ON AIR is
 * the whole screen (the real fullscreen where the browser has one): the show's picture big, its words as subtitles, a
 * waveform in the member colour; a tap shows thin controls (←, ⏮ ⏯ ⏭, the bar) for 3 s; ← or a swipe down back to the
 * station, a swipe left / right the next / previous show, a double tap cheers. A show that ends brings the shared end
 * card (〔次の番組〕 by itself after 5 s). Sideways the picture is on the left and its panel beside it (audit M5). The
 * sound plays through the page's kept <audio> (iPhone: unlocked by the first tap).
 */
export function VenusRadio({
  list,
  maker,
  name,
  glow,
  figure,
  onBack,
  autoStart = true,
  bg = PLACES.venus.bg,
  area = null,
  onAirNow = false,
  onShow,
}: {
  list: HomeWork[];
  maker: string;
  name: string;
  glow: string;
  figure: string | null;
  onBack: () => void;
  /** the first show goes ON AIR by itself after a moment in the station */
  autoStart?: boolean;
  /** client 2026-12-06: the maker's own room (a Venus room type in their member colour); none: the shared station */
  bg?: string;
  /** where the room picture's own display is (planetRoomsRig.json): it shows the show now on, never blank */
  area?: BackdropArea | null;
  /** client 2026-12-07 (金星のショー): opened from a digest — the show goes ON AIR at once (no wait in the station) */
  onAirNow?: boolean;
  /** client 2026-12-07: マイラジオ局's 〔ショー〕 (金星のショー) by ← もどる; none: no pill */
  onShow?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const air = useRef<HTMLDivElement>(null);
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
  const [take, setTake] = useState(0);
  const [mode, setMode] = useState<'station' | 'onair'>(onAirNow ? 'onair' : 'station');
  const [ended, setEnded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [sec, setSec] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);
  const [auto, setAuto] = useState(autoStart && !onAirNow);
  const resume = useRef(0);
  const media = useRef<HTMLMediaElement | null>(null);
  const now = list[Math.min(at, list.length - 1)];
  const src = radioOf(now);
  const words = radioWords(now.text, src.title);
  const line = words[wordAt(words, sec, duration ?? (src.audio ? null : SILENT_SHOW_S))] ?? '';
  const up = at + 1 < list.length ? radioOf(list[at + 1]) : null;

  const go = useCallback((i: number) => {
    resume.current = 0;
    setAt(i);
    setEnded(false);
    setSec(0);
    setDuration(null);
    setBlocked(false);
    setTake((t) => t + 1);
  }, []);
  const next = at + 1 < list.length ? () => go(at + 1) : null;
  const prev = at > 0 ? () => go(at - 1) : null;
  const onAir = (i?: number) => {
    setAuto(false);
    if (i !== undefined && i !== at) go(i);
    else if (ended) go(at);
    setMode('onair');
  };
  const toStation = useCallback(() => {
    resume.current = media.current?.currentTime ?? 0;
    media.current?.pause();
    setPlaying(false);
    setEnded(false);
    setMode('station');
  }, []);

  // the first show goes ON AIR by itself after a moment in front of the station's monitor
  useEffect(() => {
    if (!auto || mode !== 'station') return;
    const t = setTimeout(() => {
      setAuto(false);
      setMode('onair');
    }, ONAIR_LEAD_MS);
    return () => clearTimeout(t);
  }, [auto, mode]);

  // ON AIR: the show plays (from where it was left); a show with no sound plays for its seconds
  useEffect(() => {
    if (mode !== 'onair' || ended) return;
    if (!src.audio) {
      setPlaying(true);
      setDuration(SILENT_SHOW_S);
      const t0 = performance.now();
      const id = setInterval(() => {
        const s = (performance.now() - t0) / 1000;
        setSec(s);
        if (s >= SILENT_SHOW_S) {
          clearInterval(id);
          setPlaying(false);
          setEnded(true);
        }
      }, 200);
      return () => clearInterval(id);
    }
    let live = true;
    const raf = requestAnimationFrame(() => {
      const m = media.current;
      if (!m || !live) return;
      if (resume.current > 0) {
        try {
          m.currentTime = resume.current;
        } catch {
          // not seekable yet: from the start
        }
      }
      m.play().then(
        () => live && setBlocked(false),
        () => live && setBlocked(true),
      );
    });
    return () => {
      live = false;
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, take, src.audio]);

  useFullscreen(air, mode === 'onair', toStation);
  const chrome = useChrome();
  const toggle = () => {
    const m = media.current;
    if (!m) return;
    if (m.paused) void m.play().then(() => setBlocked(false), () => setBlocked(true));
    else m.pause();
  };
  const seek = (s: number) => {
    const m = media.current;
    if (m) m.currentTime = s;
  };
  const airG = useGestures({ onTap: chrome.show, onClose: toStation, onNext: next ?? undefined, onPrev: prev ?? undefined, onCheer: () => undefined, onToggle: toggle }, { off: mode !== 'onair' || ended });
  const stationG = useGestures({ onClose: onBack, onCheer: () => undefined }, { off: mode === 'onair' });
  usePlaceAmbience(STAGE.venus.ambience, mode === 'station' || ended, null);

  const L = onAirLayout(size.w, size.h, 64, 30);
  const portrait = size.w <= size.h * 1.1;
  // the station's monitor and its column
  const mon = portrait ? Math.max(160, Math.min(size.w - 48, size.h * 0.44, 560)) : Math.max(150, Math.min(size.h - 120, size.w * 0.44, 560));
  const barTop = 'calc(env(safe-area-inset-top, 0px) + 10px)';
  const stationCol: CSSProperties = portrait
    ? { left: '50%', transform: 'translateX(-50%)', top: `calc(env(safe-area-inset-top, 0px) + ${Math.max(70, size.h * 0.1)}px)`, width: Math.min(size.w - 32, 620) }
    : { left: 'max(20px, env(safe-area-inset-left, 0px))', top: `calc(env(safe-area-inset-top, 0px) + ${Math.max(56, (size.h - mon) / 2)}px)`, right: 'max(20px, env(safe-area-inset-right, 0px))' };

  return (
    <div ref={root} className="absolute inset-0 overflow-hidden text-white" data-testid="radio-station" data-mode={mode} data-orient={portrait ? 'portrait' : 'landscape'}>
      <style>{VENUS_CSS + CONTROL_KEYFRAMES}</style>
      {/* ---- the station ---- */}
      <div className="absolute inset-0 touch-manipulation" {...stationG.bind}>
        <RoomBackdrop src={bg} area={area} w={size.w} h={size.h} fill={src.pic} glow={glow} base="#2a1020" testId="radio-room" />
        <div aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 38%, ${tint(glow, 0.22)}, transparent 60%), linear-gradient(rgba(10,4,16,.55), rgba(10,4,16,.15) 35%, rgba(10,4,16,.7))` }} />
        <div className="absolute inset-x-0 z-[10] flex items-center gap-2 px-3" style={{ top: barTop }}>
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
          {onShow && <GlowPill label="ショー" color={glow} compact icon={<PillGlyph kind="record" size={18} />} onPress={onShow} testId="radio-show" />}
          <div className="min-w-0 flex-1 pr-14 text-center">
            <WhereChip planet="venus" label={name} glow={glow} />
          </div>
        </div>
        <div className={`absolute flex ${portrait ? 'flex-col items-center' : 'flex-row items-center'} gap-5`} style={stationCol}>
          {/* the monitor: the show in front, never plain */}
          <div className="relative shrink-0 overflow-hidden" style={{ width: mon, height: mon, borderRadius: mon * 0.06, border: `2px solid ${tint(glow, 0.75)}`, boxShadow: `0 0 ${mon * 0.12}px ${tint(glow, 0.45)}, inset 0 0 20px rgba(0,0,0,.6)`, animation: 'venusIn .5s both' }} data-testid="radio-monitor">
            <IdleScreen size={mon} jacket={src.pic} title={src.title} glow={glow} planet="venus" beam={false} lamp testId="radio" />
            {auto && <i className="pointer-events-none absolute inset-0 block rounded-[inherit]" style={{ border: `3px solid ${glow}`, animation: 'venusRing 1.1s ease-out infinite' }} />}
          </div>
          <div className={`flex min-w-0 flex-col items-center gap-3 ${portrait ? 'w-full' : 'flex-1'}`}>
            <FitText text={src.title} max={portrait ? 18 : 20} min={12} className="block w-full text-center" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: '0.04em', textShadow: `0 0 12px ${tint(glow, 0.7)}, 0 1px 4px #000` }} testId="radio-station-title" />
            <GlowPill label={auto ? 'まもなく放送' : ended ? 'もう一度聴く' : resume.current > 0 ? '続きを聴く' : '放送を聴く'} color={glow} icon={<PillGlyph kind="radio" />} onPress={() => onAir()} testId="radio-listen" />
            {list.length > 1 && (
              <div className="flex max-w-full gap-3 overflow-x-auto px-1 pb-1" style={{ maskImage: 'linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent)' }} data-testid="radio-shows">
                {list.map((w, i) => {
                  const s = radioOf(w);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAir(i);
                      }}
                      className="stage-thumb flex w-[76px] shrink-0 flex-col items-center gap-1"
                      aria-label={s.title || '番組'}
                      data-preview={s.title || undefined}
                      data-testid="radio-show"
                    >
                      <span className="block h-[64px] w-[64px] overflow-hidden rounded-xl bg-[#3a1830] bg-cover bg-center" style={{ backgroundImage: s.pic ? `url(${s.pic})` : undefined, border: `2px solid ${i === at ? glow : 'rgba(255,255,255,.25)'}`, boxShadow: i === at ? `0 0 12px ${tint(glow, 0.6)}` : undefined }} />
                      <FitText text={s.title || '番組'} max={12} min={10} className="block w-full text-center text-white/85" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800 }} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ---- ON AIR: the whole screen ---- */}
      {mode === 'onair' && (
        <div ref={air} className="absolute inset-0 z-[40] touch-manipulation overflow-hidden bg-[#140818]" style={{ animation: 'venusIn .35s both' }} {...airG.bind} data-testid="radio-onair" data-orient={L.orient}>
          <BlurFill src={src.pic} />
          <i aria-hidden className="absolute inset-0 block" style={{ background: `radial-gradient(circle at ${L.orient === 'portrait' ? '50% 38%' : '28% 50%'}, ${tint(glow, 0.3)}, transparent 55%), linear-gradient(rgba(12,4,18,.55), rgba(12,4,18,.25) 40%, rgba(12,4,18,.8))` }} />
          {/* audit 3: hidden while the controls' title bar is up (they overlapped at the top) */}
          {L.orient === 'portrait' && !((chrome.shown || blocked) && !ended) && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-4" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 18px)' }}>
              <OnAirBadge maker={maker} size={12 * k} />
            </div>
          )}
          {/* the show's picture, big */}
          <div className="absolute" style={{ left: L.art.x, top: L.art.y, width: L.art.w, height: L.art.h }}>
            <i aria-hidden className="absolute inset-0 block rounded-[6%]" style={{ border: `2px solid ${glow}`, animation: playing ? 'venusRing 2.4s ease-out infinite' : undefined }} />
            {src.pic ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src.pic} alt="" draggable={false} className="absolute inset-0 h-full w-full rounded-[6%] object-cover" style={{ boxShadow: `0 0 ${L.art.w * 0.12}px ${tint(glow, 0.5)}, 0 12px 40px rgba(0,0,0,.6)` }} data-testid="radio-art" />
            ) : (
              <IdleScreen size={L.art.w} jacket={null} title={src.title} glow={glow} planet="venus" beam={false} testId="radio-art" />
            )}
          </div>
          {/* the panel: ON AIR / the title / the maker (sideways), the waveform, the words */}
          <div className={`pointer-events-none absolute flex flex-col ${L.orient === 'portrait' ? 'items-center justify-start gap-3' : 'items-start justify-center gap-4'}`} style={{ left: L.panel.x, top: L.panel.y, width: L.panel.w, height: L.panel.h }} data-testid="radio-panel">
            {L.orient === 'landscape' && (
              <>
                <OnAirBadge maker={maker} size={12 * k} />
                <FitText text={src.title} max={28 * k} min={14} className="block w-full" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: '0.04em', textShadow: `0 0 14px ${tint(glow, 0.7)}, 0 1px 4px #000` }} testId="radio-onair-title" />
              </>
            )}
            <div className="w-full" style={{ maxWidth: L.orient === 'portrait' ? Math.min(L.art.w, 520) : 520 }}>
              <Waveform color={glow} playing={playing && !ended} height={Math.max(34, Math.min(64, L.panel.h * 0.28)) * (k > 1 ? 1.2 : 1)} />
            </div>
            {(L.orient === 'portrait' || line !== src.title) && <p
              key={line}
              className={`w-full ${L.orient === 'portrait' ? 'text-center' : 'text-left'} leading-relaxed`}
              style={{ fontSize: Math.min(22, Math.max(15, Math.min(size.w, size.h) * 0.042)) * (k > 1 ? 1.15 : 1), fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 0 12px ${glow}, 0 1px 6px #000`, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', animation: 'venusLine .45s both' }}
              data-testid="radio-line"
            >
              {line}
            </p>}
            {L.orient === 'landscape' && line === src.title && (
              <span className="text-white/75" style={{ fontSize: 13 * k, fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: '0.12em' }}>
                {maker} の番組
              </span>
            )}
          </div>
          {src.audio && (
            <PooledMedia
              key={`${now.id}-${take}`}
              kind="audio"
              src={src.audio}
              mediaRef={media}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onTimeUpdate={(e) => setSec(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : null)}
              onEnded={() => {
                setPlaying(false);
                setEnded(true);
              }}
            />
          )}
          {(chrome.shown || blocked) && !ended && (
            <FullscreenChrome title={src.title} maker={maker} glow={glow} blocked={blocked} bigPlay={false} onBack={toStation} onPlay={toggle} playLabel="放送を聴く" testId="radio" upNext={list.map((w, i) => ({ key: w.id, pic: radioOf(w).pic, title: radioOf(w).title, current: i === at, onPick: () => go(i) }))}>
              <div className="flex w-[min(86vw,420px)] flex-col gap-2">
                <TransportButtons playing={playing} color={glow} onPrev={prev ?? undefined} onToggle={toggle} onNext={next ?? undefined} testIds={{ prev: 'radio-prev', toggle: 'radio-toggle', next: 'radio-next' }} />
                {duration ? <SeekBar sec={sec} duration={duration} color={glow} onSeek={src.audio ? seek : undefined} playing={playing} testId="radio-progress" /> : null}
              </div>
            </FullscreenChrome>
          )}
          {airG.hearts}
          {stationG.hearts}
          {/* the first-time hint under the ON AIR light (never over the end card: gone once the show ends) */}
          {!ended && <GestureHint id="venus-onair" text="タップで操作・左右で次の番組・下にスワイプでもどる" top="calc(env(safe-area-inset-top, 0px) + 74px)" compact />}
          {ended && (
            <EndCard
              planet="venus"
              testId="radio-end"
              icon={figure}
              maker={maker}
              title={src.title}
              jacket={src.pic}
              glow={glow}
              onAgain={() => go(at)}
              onNext={next}
              nextPic={at + 1 < list.length ? radioOf(list[at + 1]).pic : null}
              onVisit={null}
              onBack={toStation}
            />
          )}
        </div>
      )}
      <Preload src={up?.audio} kind="audio" testId="radio-preload" />
      <Preload src={up?.pic} kind="image" />
      <Preload src={src.pic} kind="image" />
    </div>
  );
}
