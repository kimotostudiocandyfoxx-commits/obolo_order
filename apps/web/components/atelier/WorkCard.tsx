'use client';

import { ReelPlayer } from './ReelPlayer';
import { useEffect, useRef, useState } from 'react';
import { StarButton } from '@/components/finds/MarkRing';
import { workMarkRef } from '@/lib/finds/works';
import { Glyph } from '@/components/bluena/glyphs';
import { PlanetMark } from '@/components/bluena/PlanetMark';
import { sendScopeLabels, WORK_SCOPES, type HomePlanet, type WorkScope } from '@obolo/shared';
import { LineIcon } from '@/components/LineIcon';
import { getApi } from '@/lib/api';
import { stopAudio, subscribeAudio, toggleAudio } from '@/lib/audio';
import { synth } from '@/lib/synth';
import { BoothMixer } from '@/lib/venus/booth';
import { MoonDjBooth } from '@/components/dj/MoonDjBooth';
import { firstRadioSteps, pcmToWav, type radioGuide } from '@/lib/dj/storyRadio';
import { MINI_RATE, miniVoiceOf } from '@/lib/voice/miniVoice';
import type { DjTrack } from '@/components/dj/DjController';

/** M-R497 (D07V-S003): which left disc the first show played (the script's f_d07v_voice) */
export type RadioVoice = 'colorin' | 'readname';
import { micFailText } from '@/lib/mic/env';
import type { AtelierKind } from '@/lib/atelier/unlock';
import { countdown, jobView, onJobs } from '@/lib/atelier/jobs';
import { lyricBlockLabels, lyricHintLabel, type RefineTarget, type SongLyrics, type WorkMaterial } from '@obolo/shared';
import { canFly, faceTo, FLIES, swipeTo, versionsOf, type Work } from './work';
import { GoodsMock } from '@/components/planetTemplate/five/GoodsMock';
import { BookById, BookFace } from './BookRead';
import { GameById, GameFace } from './GamePlay';

/** client 2026-11-25: a book / a game — one face (its chapters / versions live on the server), its own body on the card */
const isCraftWork = (w: Work) => w.kind === 'novel' || w.kind === 'game';
const loadGame = (id: string) => getApi().game(id);
const loadBook = (id: string) => getApi().book(id);

/** the folder mark for each kind (glyph only, M-R211) */
export function KindMark({ kind, className = 'h-5 w-5' }: { kind: AtelierKind; className?: string }) {
  if (kind === 'look')
    // a face (the profile look)
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M9 10.2h0M15 10.2h0M8.8 14.3a4 4 0 0 0 6.4 0" />
      </svg>
    );
  if (kind === 'bati') return <LineIcon id="moon" className={className} />;
  if (kind === 'lookup') return <LineIcon id="compass" className={className} />;
  if (kind === 'image') return <LineIcon id="camera" className={className} />;
  if (kind === 'novel') return <Glyph id="book" label={false} className={className} />;
  return <Glyph id={kind} label={false} className={className} />;
}

/** play / stop a work's sound (a song sketch plays on the synth; tts:/idb:/https: through lib/audio) */
export function usePlay(w: Work) {
  const [on, setOn] = useState(false);
  useEffect(() => subscribeAudio((st) => !st.playing && setOn(false)), []);
  useEffect(() => () => (w.ref?.demoSong ? synth.stop() : undefined), [w.ref?.demoSong]);
  const toggle = async () => {
    if (w.ref?.demoSong) {
      if (on) synth.stop();
      else {
        stopAudio();
        synth.play(w.ref.demoSong.preset);
      }
      return setOn(!on);
    }
    if (!w.audio) return;
    synth.stop();
    try {
      await toggleAudio(w.audio);
      setOn((x) => !x);
    } catch {
      setOn(false);
    }
  };
  return [on, toggle] as const;
}

const btn = 'flex items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[12px] disabled:opacity-40';

/** what pointing means for a kind (M-R253 §2): a spot, a stretch of the song, a scene, some words */
export function aimOf(w: Work): RefineTarget['kind'] | null {
  if (w.status !== 'ready' || isCraftWork(w)) return null;
  if (w.video) return 'frame';
  if (w.kind === 'song' || ((w.audio || w.ref?.demoSong) && !w.text)) return 'range';
  if (w.image) return 'point';
  if (w.text) return 'span';
  return null;
}

/**
 * A work in the talk (M-R210/M-R211): the result, then 〔再生〕〔やり直し〕〔星へ飛ばす〕. It is in Bluena already — the
 * card's edge flashes Bluena's light once when it was put away. The chat around it never changes while it is made.
 * M-R253: its tries are stacked inside it (swipe left / right, the dots under it; the one looked at last is the face);
 * 〔ここを直す〕 lets you point at the part to change, then ask in words; a slow one counts down (「あと3分」); the works
 * used as its material are small along its foot.
 */
export function WorkCard({
  w,
  busy,
  onAgain,
  onFly,
  onWear,
  onPick,
  onRecorded,
  onRing,
  onFace,
  onDropTry,
  onAsk,
  onMaterial,
  songUrl,
  onVoice,
  radio4,
}: {
  w: Work;
  busy: boolean;
  /** none: no 〔やり直し〕 (a work shown again, e.g. what {bati} found) */
  onAgain?: () => void;
  /** M-R236: a long press on the ★ opens the mark ring */
  onRing?: (at: { x: number; y: number }) => void;
  /**
   * none: no send buttons (a past day's talk is read only). M-R352: three of them — 〔〇〇に飛ばす〕 (everyone)
   * 〔ダチに飛ばす〕 〔マイ〇〇に飛ばす〕 (only me) — and the scope picked comes with the call
   */
  onFly?: (scope: WorkScope) => void;
  onWear: () => void;
  onPick: (id: string) => void;
  onRecorded: (blob: Blob, seconds: number, voice?: RadioVoice) => void;
  /** M-R497 (D07V-S003, the story): the radio card is recorded on the Moon DJ booth in the story's four steps (StoryRadioCard) */
  radio4?: { guide: ReturnType<typeof radioGuide>; kororinWords?: string; bati?: string | null };
  /** M-R253 §1: this try was looked at (it becomes the face) */
  onFace?: (i: number) => void;
  /** §1: throw this try away (inside the work) */
  onDropTry?: (i: number) => void;
  /** §2: the part pointed at, and the words */
  onAsk?: (text: string, target: RefineTarget) => void;
  /** §3: a material opened */
  onMaterial?: (m: WorkMaterial) => void;
  /** §3: the song a show is recorded over (a material) */
  songUrl?: { url: string; title: string };
  /** R18: the song's voice switched (the original / 君の声) — free */
  onVoice?: (use: 'original' | 'own') => void;
}) {
  const vs = isCraftWork(w) ? [] : versionsOf(w);
  const making = w.status === 'making';
  const pages = vs.length + (making ? 1 : 0);
  const [page, setPage] = useState(() => (making ? vs.length : (w.active ?? Math.max(0, vs.length - 1))));
  // a new try arrived (or a new one is being made): look at it
  useEffect(() => setPage(making ? vs.length : (w.active ?? Math.max(0, vs.length - 1))), [vs.length, making, w.active]);
  const shown = page < vs.length && vs.length > 1 ? faceTo(w, page) : making && page === vs.length ? { ...w, image: undefined, video: undefined, text: undefined, audio: undefined, candidates: undefined, title: w.title } : w;
  const turn = (dir: -1 | 1) => {
    const n = swipeTo(page, dir, pages);
    if (n === page) return;
    setPage(n);
    if (n < vs.length) onFace?.(n);
  };
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const [on, toggle] = usePlay(shown);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!w.saved) return;
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 1300);
    return () => clearTimeout(t);
  }, [w.saved, vs.length]);
  const planet = FLIES[w.kind];
  const sound = !!shown.audio || !!shown.ref?.demoSong;
  const showMaking = making && page === vs.length;

  // §2: pointing
  // story 2026-11-25: a goods item is not painted (nothing to point at and change: its kind and art are said in words)
  const aim = onAsk && w.kind !== 'goods' ? aimOf(shown) : null;
  const [aiming, setAiming] = useState(false);
  const [target, setTarget] = useState<RefineTarget | null>(null);
  const [words, setWords] = useState('');
  useEffect(() => {
    setAiming(false);
    setTarget(null);
  }, [page, w.status]);
  const ask = () => {
    if (!target || !words.trim()) return;
    onAsk?.(words.trim(), target);
    setWords('');
    setTarget(null);
    setAiming(false);
  };

  return (
    <div
      data-testid="work-card"
      className={`ml-11 max-w-[86%] rounded-[18px] border p-2.5 transition-shadow duration-700 ${flash ? 'border-sky-200/80 shadow-[0_0_22px_rgba(120,200,255,0.75)]' : 'border-amber-200/20 shadow-none'}`}
      style={{ background: 'linear-gradient(180deg, rgba(38,28,56,0.80), rgba(14,10,24,0.80))' }}
    >
      <div className="mb-1.5 flex items-center gap-1.5 text-amber-100/70">
        <KindMark kind={w.kind} className="h-4 w-4" />
        {(shown.title || (making && w.prompt)) && <p className="truncate text-[13px] font-bold text-amber-50">{shown.title || w.prompt}</p>}
        {/* M-R236: the small ★ at the card's top right */}
        {w.status === 'ready' && <StarButton {...workMarkRef(shown)} onRing={onRing} className="ml-auto shrink-0" />}
      </div>

      <div
        className="touch-pan-y"
        onPointerDown={(e) => {
          if (aiming) return;
          swipe.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          const s0 = swipe.current;
          swipe.current = null;
          if (!s0 || pages < 2) return;
          const dx = e.clientX - s0.x;
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s0.y)) turn(dx < 0 ? 1 : -1);
        }}
        onPointerCancel={() => (swipe.current = null)}
      >
        {showMaking && <Making w={w} />}
        {!showMaking && w.status === 'failed' && <Failed w={shown} />}

        {w.kind === 'radio' && radio4 && w.status === 'record' && <StoryRadioCard w={w} radio4={radio4} song={songUrl} onRecorded={onRecorded} />}
        {w.kind === 'radio' && !radio4 && (w.status === 'record' || w.status === 'ready') && <RadioBooth w={w} onRecorded={onRecorded} song={songUrl} onFly={onFly} onAgain={onAgain} />}
        {w.kind !== 'radio' && w.status === 'record' && <RadioRecorder onDone={onRecorded} song={songUrl} />}

        {!showMaking && w.kind === 'novel' && (w.book ? <BookFace book={w.book} /> : w.ref?.bookId ? <BookById id={w.ref.bookId} load={loadBook} /> : null)}
        {!showMaking && w.kind === 'game' && (w.game ? <GameFace game={w.game} /> : w.ref?.gameId ? <GameById id={w.ref.gameId} own load={loadGame} /> : null)}
        {/* story 2026-11-25: グッズ — the art composited onto its kind's mock-up (nothing painted) */}
        {!showMaking && w.kind === 'goods' && w.status === 'ready' && (
          <div className="rounded-xl bg-gradient-to-b from-sky-200/15 to-transparent py-3" data-testid="goods-card">
            <GoodsMock kind={w.goods?.kind ?? 'トート'} art={shown.image ?? w.goods?.artUrl} width={190} />
          </div>
        )}
        {!showMaking && shown.image && !isCraftWork(w) && w.kind !== 'goods' && (
          <div
            className="relative"
            onClick={(e) => {
              if (!aiming || aim !== 'point') return;
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
              setTarget({ kind: 'point', x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)), r: 0.09 });
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shown.image} alt={shown.title ?? ''} draggable={false} className={`max-h-64 w-full rounded-xl bg-black/30 ${w.kind === 'bati' ? 'object-contain' : 'object-cover'} ${aiming ? 'cursor-crosshair' : ''}`} />
            {aiming && !target && <span className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[11px] text-white/90 drop-shadow">直したい所を、指でさしてね</span>}
            {target?.kind === 'point' && (
              <span
                data-testid="aim-ring"
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-amber-300 shadow-[0_0_0_2px_rgba(40,20,0,0.45),0_0_20px_8px_rgba(255,200,90,0.8),inset_0_0_12px_rgba(255,220,140,0.9)]"
                style={{ left: `${target.x * 100}%`, top: `${target.y * 100}%`, width: 44, height: 44, animation: 'pulse 1.6s ease-in-out infinite' }}
              />
            )}
          </div>
        )}
        {!showMaking && shown.candidates && shown.candidates.length > 1 && (
          <div className="mt-1.5 flex gap-1.5">
            {shown.candidates.map((c) => (
              <button key={c.id} onClick={() => onPick(c.id)} aria-label="候補" className={`h-12 w-12 overflow-hidden rounded-lg border-2 ${shown.pick === c.id ? 'border-amber-200' : 'border-transparent'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.url} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        {!showMaking && shown.video && <video src={shown.video} poster={shown.poster ?? undefined} controls playsInline className="w-full rounded-xl bg-black" />}
        {!showMaking && !shown.video && shown.cuts && shown.reel && (
          // M-D001: the アート魔法's cuts, all shown as they are (the ムービー魔法 moves them next)
          <div className="grid grid-cols-3 gap-1.5" data-testid="mv-cuts">
            {shown.reel.order.map((k, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={shown.reel!.scenes[k]?.url} alt="" className="aspect-[9/16] w-full rounded-lg object-cover ring-1 ring-amber-200/25" />
            ))}
          </div>
        )}
        {!showMaking && !shown.video && !shown.cuts && shown.reel && <ReelPlayer reel={shown.reel} title={shown.title?.replace(/（MV）$/, '')} />}
        {!showMaking && aiming && aim === 'frame' && <Frames w={shown} target={target} onTarget={setTarget} />}
        {!showMaking && sound && w.kind === 'song' && <Wave w={shown} aiming={aiming && aim === 'range'} target={target} onTarget={setTarget} />}
        {!showMaking && w.kind === 'song' && w.voice && w.voice.versions.length > 1 && <VoiceToggle using={w.voice.using} busy={busy} onVoice={onVoice} />}
        {!showMaking && w.kind === 'song' && w.lyrics && <CardLyrics lyrics={w.lyrics} note={w.tweak?.what} />}
        {!showMaking && shown.text && (aiming && aim === 'span' ? <Phrases text={shown.text} target={target} onTarget={setTarget} /> : <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed text-white/90">{shown.text}</p>)}
        {!showMaking && shown.source && (
          <a href={shown.source.pageUrl} target="_blank" rel="noreferrer" className="mt-0.5 block text-[10px] text-amber-50/55 underline">
            出どころ：{shown.source.source}
          </a>
        )}
      </div>

      {/* §1: which try this is */}
      {pages > 1 && (
        <div className="mt-1.5 flex items-center justify-center gap-1.5" aria-label={`${page + 1}つ目（${pages}つのうち）`} data-testid="version-dots">
          <button onClick={() => turn(-1)} disabled={page === 0} aria-label="前の" className="px-1 text-amber-100/60 disabled:opacity-20">‹</button>
          {Array.from({ length: pages }, (_, i) => (
            <span key={i} className={`block h-1.5 rounded-full transition-all ${i === page ? 'w-4 bg-amber-200' : 'w-1.5 bg-white/30'} ${making && i === vs.length ? 'animate-pulse' : ''}`} />
          ))}
          <button onClick={() => turn(1)} disabled={page >= pages - 1} aria-label="次の" className="px-1 text-amber-100/60 disabled:opacity-20">›</button>
          <span className="ml-1 text-[10px] tabular-nums text-amber-100/55">{page + 1}/{pages}</span>
        </div>
      )}

      {!showMaking && w.status !== 'failed' && shown.note && <p className="mt-1 text-[12px] text-amber-100/70">{shown.note}</p>}

      {/* §3: the works it was made from */}
      {!!w.materials?.length && (
        <div className="mt-1.5 flex items-center gap-1" data-testid="materials">
          <span className="text-[10px] text-amber-100/55">材料</span>
          {w.materials.map((m) => (
            <button key={m.id} onClick={() => onMaterial?.(m)} aria-label={m.title || '材料'} className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-md border border-white/15 bg-white/5 text-amber-100/70">
              {m.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.image} alt="" className="h-full w-full object-cover" />
              ) : (
                <KindMark kind={m.kind} className="h-3.5 w-3.5" />
              )}
            </button>
          ))}
        </div>
      )}

      {/* §2: point, then ask in words (on the card itself) */}
      {aiming && target && (
        <form
          className="mt-2 flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            ask();
          }}
        >
          <input value={words} onChange={(e) => setWords(e.target.value)} autoFocus placeholder="ここを、どうする？" className="min-w-0 flex-1 rounded-full border border-amber-200/30 bg-black/30 px-3 py-1.5 text-[13px] text-amber-50 placeholder:text-amber-100/40" />
          <button type="submit" disabled={busy || !words.trim()} className={`${btn} bg-amber-200 font-bold text-slate-950`}>
            たのむ
          </button>
        </form>
      )}

      {(w.status === 'ready' || w.status === 'failed') && !showMaking && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {sound && (
            <button onClick={() => void toggle()} className={`${btn} bg-white/15`} aria-label={on ? '止める' : '再生'}>
              {on ? '❚❚ 止める' : '▶ 再生'}
            </button>
          )}
          {onAgain && w.kind !== 'novel' && w.kind !== 'game' && w.kind !== 'goods' && (
            <button onClick={onAgain} disabled={busy} className={`${btn} border border-white/20`}>
              やり直し
            </button>
          )}
          {aim && (
            <button onClick={() => (setAiming((x) => !x), setTarget(null))} disabled={busy} aria-pressed={aiming} className={`${btn} border ${aiming ? 'border-amber-200 bg-amber-200/20 text-amber-50' : 'border-white/20'}`}>
              {aiming ? 'やめる' : 'ここを直す'}
            </button>
          )}
          {(w.kind === 'look' || w.kind === 'bati') && w.status === 'ready' && (
            <button onClick={onWear} disabled={busy || w.worn} className={`${btn} bg-amber-200 font-bold text-slate-950`}>
              {w.worn ? 'これになった' : 'これにする'}
            </button>
          )}
          {planet && onFly && canFly(w) && w.saved && w.flown && (
            <span className={`${btn} bg-sky-300/40 font-bold text-slate-950`}>
              <PlanetMark id={planet} size={14} />
              飛んでいった
            </span>
          )}
          {planet && onFly && canFly(w) && w.saved && !w.flown &&
            WORK_SCOPES.map((s) => (
              <button key={s} onClick={() => onFly(s)} disabled={busy} className={`${btn} ${s === 'planet' ? 'bg-sky-300 font-bold text-slate-950' : 'border border-sky-200/60 text-sky-50'}`}>
                {s === 'planet' && <PlanetMark id={planet} size={14} />}
                {sendScopeLabels(planet as HomePlanet)[s]}
              </button>
            ))}
          {onDropTry && vs.length > 1 && page < vs.length && (
            <button onClick={() => confirm('この試しを消す？') && onDropTry(page)} disabled={busy} className="ml-auto px-1 text-[11px] text-white/45 underline">
              この試しを消す
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** M-R253 §4: the card while it is made — a slow one counts down and fills (「あと3分」); a quick one just turns */
export function Making({ w }: { w: Work }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    const off = onJobs(() => tick((n) => n + 1));
    return () => {
      clearInterval(t);
      off();
    };
  }, []);
  const job = jobView(w.job?.id);
  const c = countdown(job, Date.now(), !!w.job?.long);
  const deg = Math.round(c.progress * 360);
  return (
    <div className="flex h-28 flex-col items-center justify-center gap-1.5" aria-label="作っている">
      <span className="relative block h-14 w-14" aria-hidden>
        {w.job?.long ? (
          <span className="absolute inset-0 rounded-full transition-[background] duration-1000" style={{ background: `conic-gradient(rgba(255,226,160,0.9) ${deg}deg, rgba(255,255,255,0.1) ${deg}deg)` }} />
        ) : (
          <span className="absolute inset-0 animate-[spin_3s_linear_infinite] rounded-full border-2 border-dashed border-amber-200/70" />
        )}
        <span className="absolute inset-[6px] rounded-full bg-[rgba(20,14,34,0.95)]" />
        <span className="absolute inset-[18px] animate-pulse rounded-full bg-amber-100/80" />
      </span>
      {c.left && (
        <span data-testid="eta-left" className="text-[13px] font-bold tracking-[0.1em] text-amber-100">
          {c.left}
        </span>
      )}
    </div>
  );
}

/** §2: a song's waveform; drag along it to choose the stretch to change (it changes colour) */
function Wave({ w, aiming, target, onTarget }: { w: Work; aiming: boolean; target: RefineTarget | null; onTarget: (t: RefineTarget) => void }) {
  const [len, setLen] = useState(w.ref?.demoSong ? 32 : 60);
  useEffect(() => {
    if (!w.audio || !/^https?:|^blob:/.test(w.audio)) return;
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = () => Number.isFinite(a.duration) && a.duration > 0 && setLen(a.duration);
    a.src = w.audio;
  }, [w.audio]);
  const n = 48;
  const seed = [...(w.id + (w.title ?? ''))].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7);
  const bars = Array.from({ length: n }, (_, i) => 0.25 + 0.75 * Math.abs(Math.sin(i * 0.7 + (seed % 97)) * Math.cos(i * 0.23 + (seed % 13))));
  const from = useRef<number | null>(null);
  const at = (e: React.PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  };
  const sel = target?.kind === 'range' ? [target.from / len, target.to / len] : null;
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  return (
    <div className="mt-1.5">
      <div
        data-testid="wave"
        className={`flex h-12 items-center gap-[2px] rounded-lg bg-black/25 px-1.5 ${aiming ? 'cursor-ew-resize touch-none ring-1 ring-amber-200/40' : ''}`}
        onPointerDown={(e) => {
          if (!aiming) return;
          e.stopPropagation();
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          from.current = at(e);
          onTarget({ kind: 'range', from: from.current * len, to: Math.min(len, (from.current + 0.04) * len) });
        }}
        onPointerMove={(e) => {
          if (!aiming || from.current == null) return;
          const b = at(e);
          onTarget({ kind: 'range', from: Math.min(from.current, b) * len, to: Math.max(from.current, b) * len });
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          from.current = null;
        }}
      >
        {bars.map((h, i) => {
          const x = (i + 0.5) / n;
          const inSel = sel && x >= sel[0] && x <= sel[1];
          return <span key={i} className="block flex-1 rounded-full" style={{ height: `${h * 100}%`, background: inSel ? '#ffd27a' : 'rgba(255,255,255,0.35)', boxShadow: inSel ? '0 0 6px rgba(255,210,122,0.8)' : undefined }} />;
        })}
      </div>
      {aiming && <p className="mt-0.5 text-center text-[11px] text-amber-100/70">{target?.kind === 'range' ? `${clock(target.from)}〜${clock(target.to)}` : '直したい所を、なぞってね'}</p>}
    </div>
  );
}

/** §2: a film's scenes; tap the one to change */
function Frames({ w, target, onTarget }: { w: Work; target: RefineTarget | null; onTarget: (t: RefineTarget) => void }) {
  const of = 6;
  return (
    <div className="mt-1.5">
      <div className="grid grid-cols-6 gap-1">
        {Array.from({ length: of }, (_, i) => (
          <button key={i} onClick={() => onTarget({ kind: 'frame', index: i, of })} aria-label={`${i + 1}つ目の場面`} className={`relative aspect-square overflow-hidden rounded-md border-2 bg-black/40 ${target?.kind === 'frame' && target.index === i ? 'border-amber-200 shadow-[0_0_10px_rgba(255,220,150,0.7)]' : 'border-transparent'}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {w.poster && <img src={w.poster} alt="" className="h-full w-full object-cover opacity-70" style={{ objectPosition: `${(i / (of - 1)) * 100}% 50%` }} />}
            <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-white">{i + 1}</span>
          </button>
        ))}
      </div>
      <p className="mt-0.5 text-center text-[11px] text-amber-100/70">直したい場面を、えらんでね</p>
    </div>
  );
}

/** §2: words; tap the phrases to change (one, or a run of them) */
function Phrases({ text, target, onTarget }: { text: string; target: RefineTarget | null; onTarget: (t: RefineTarget) => void }) {
  const parts = text.split(/(?<=[、。！？!?\s])/).filter(Boolean);
  const starts = parts.reduce<number[]>((a, p, i) => [...a, i ? a[i - 1] + parts[i - 1].length : 0], []);
  const sel = target?.kind === 'span' ? target : null;
  return (
    <p className="mt-1 text-[14px] leading-relaxed text-white/90">
      {parts.map((p, i) => {
        const s0 = starts[i];
        const on = !!sel && s0 >= sel.start && s0 < sel.end;
        return (
          <button
            key={i}
            onClick={() => {
              const start = sel && s0 >= sel.end && sel.end === s0 ? sel.start : s0;
              const end = s0 + p.length;
              onTarget({ kind: 'span', start, end, text: text.slice(start, end) });
            }}
            className={`rounded px-0.5 ${on ? 'bg-amber-200/80 text-slate-950' : 'underline decoration-dotted decoration-white/30'}`}
          >
            {p}
          </button>
        );
      })}
    </p>
  );
}

/** {bati}'s mini voice for the read title (the booth's co-host voice) */
const STORY_BATI_SPEC = { animal: 'risu', pitch: 'high', seed: 88 } as const;
/** the app's own song when nothing of the member's is there (the review page, no song yet) */
const STORY_FALLBACK_SONG = { url: '/onboarding/bgm-venus.m4a', title: '金星のテーマ' };

/**
 * M-R497 (D07V-S003): the story's first show — on the Moon DJ booth itself (client 2026-12-11: 「最新のDJブースを使って」),
 * in the script's four steps (lib/dj/storyRadio.ts): 録音開始 (ON AIR) → the left deck (the member's first Saturn kororin,
 * found by its words; none: {bati} reading 「次の曲は、〇〇です！」 as a disc) → the right deck (the Mercury song) → 録音停止,
 * no mic, a small 錬成陣 drawing itself at the end. It opens by itself; 〔あとで〕 (✕) closes it and the card keeps
 * 〔ラジオブースをひらく〕 to come back (the script's 途中で閉じた時). No 〔もう一回〕 (M-R498: made once).
 */
export function StoryRadioCard({ w, radio4, song, onRecorded }: { w: Work; radio4: NonNullable<Parameters<typeof WorkCard>[0]['radio4']>; song?: { url: string; title: string }; onRecorded: (blob: Blob, seconds: number, voice?: RadioVoice) => void }) {
  const [open, setOpen] = useState(true);
  const [decks, setDecks] = useState<{ a: DjTrack; b: DjTrack; voice: RadioVoice } | null>(null);
  const test = !!w.ref?.test;
  // the discs: the first kororin of the member (by its words, else the oldest with a voice) and the song
  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    void (async () => {
      const api = getApi();
      let k: { url: string; title: string } | null = null;
      let b: { url: string; title: string } | null = song ?? null;
      if (!test) {
        const me = await api.me().catch(() => null);
        if (me?.id) {
          const posts = await api.saturnUserPosts(me.id).then((p) => p.items.filter((x) => x.voiceUrl)).catch(() => []);
          const byWords = radio4.kororinWords ? posts.find((p) => (p.text ?? '').trim() === radio4.kororinWords!.trim()) : undefined;
          const first = byWords ?? posts[posts.length - 1];
          if (first?.voiceUrl) k = { url: first.voiceUrl, title: (first.text || 'コロリン').slice(0, 14) };
        }
        if (!b) {
          const deck = await api.radioDeck().catch(() => []);
          const own = deck.find((x) => x.from === 'mine') ?? deck[0];
          if (own) b = { url: own.url, title: own.title };
        }
      }
      b ??= STORY_FALLBACK_SONG;
      if (!k) {
        // no kororin yet: {bati} reads the song's title as one (a disc like any other)
        const { samples } = miniVoiceOf(`次の曲は、${b.title || '……'}です！`, STORY_BATI_SPEC);
        made = URL.createObjectURL(new Blob([pcmToWav(samples, MINI_RATE)], { type: 'audio/wav' }));
      }
      if (!alive) return;
      setDecks({ a: k ? { title: k.title, url: k.url, bpm: null } : { title: 'バティが読むよ', url: made as string, bpm: null }, b: { title: b.title, url: b.url, bpm: null }, voice: k ? 'colorin' : 'readname' });
    })();
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [song, radio4.kororinWords, test]);
  return (
    <>
      {!open && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+132px)] z-[60] text-center">
          <button type="button" onClick={() => setOpen(true)} className="mx-auto rounded-2xl px-5 py-2.5 text-[15px] font-black" style={{ background: 'linear-gradient(135deg, #fbe9b7, #d79d45)', color: '#2b1b06' }} data-testid="open-radio4">
            ラジオブースをひらく
          </button>
        </div>
      )}
      {decks && (
        <MoonDjBooth
          open={open}
          title={w.title ?? ''}
          ready={w.status === 'ready'}
          story={{ steps: firstRadioSteps(radio4.guide), decks: [decks.a, decks.b], circle: true, guidePic: radio4.bati ?? null }}
          onRecorded={(blob, sec) => onRecorded(blob, sec, decks.voice)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/**
 * client 2026-12-09: the radio magic turns the phone into the Moon DJ booth (components/dj/MoonDjBooth.tsx). It opens by
 * itself once when the card first asks to be recorded (once per work on this device), and from 〔DJブースをひらく〕;
 * it stays open while the take is kept, to say 「放送できたよ」 and offer 飛ばす / しまう / もう一回.
 */
function RadioBooth({ w, onRecorded, song, onFly, onAgain }: { w: Work; onRecorded: (blob: Blob, seconds: number) => void; song?: { url: string; title: string }; onFly?: (scope: WorkScope) => void; onAgain?: () => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (w.status !== 'record') return;
    const key = `moon-dj-booth:${w.id}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch {
      /* private mode: just open */
    }
    setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w.id]);
  return (
    <>
      {/* client 2026-12-09: a clear way in — the booth by its name, what you do there, a turntable mark */}
      {w.status === 'record' && (
        <div className="py-1.5 text-center">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="mx-auto flex items-center gap-3 rounded-2xl px-5 py-2.5 text-left transition active:scale-[.97]"
            style={{ background: 'linear-gradient(135deg, #fbe9b7, #d79d45)', color: '#2b1b06', boxShadow: '0 0 0 1px rgba(255,236,190,.7), 0 0 22px rgba(242,198,109,.55)' }}
            data-testid="open-dj-booth"
          >
            <svg aria-hidden viewBox="0 0 32 32" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="14" cy="17" r="10" />
              <circle cx="14" cy="17" r="3.2" />
              <circle cx="14" cy="17" r="6.6" strokeOpacity=".45" />
              <path d="M26 4v12l-5 3" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="26" cy="4" r="1.6" fill="currentColor" />
            </svg>
            <span>
              <span className="block text-[15px] font-black leading-tight">ラジオブースをひらく</span>
              <span className="block text-[11px] font-bold leading-tight opacity-75">曲を紹介して、ながそう</span>
            </span>
          </button>
        </div>
      )}
      <MoonDjBooth
        open={open}
        title={w.title ?? ''}
        song={song}
        ready={w.status === 'ready'}
        onRecorded={onRecorded}
        onClose={() => setOpen(false)}
        onFly={onFly ? () => (onFly('planet'), setOpen(false)) : undefined}
        onAgain={onAgain}
      />
    </>
  );
}

/**
 * The recorded show (FM, M-R208): your songs from Bluena under your voice. 〔録る〕 starts the newest song and the mic;
 * 〔止める〕 keeps the take. Live streaming stays the members' booth on Venus.
 */
function RadioRecorder({ onDone, song: given }: { onDone: (blob: Blob, seconds: number) => void; song?: { url: string; title: string } }) {
  const mixer = useRef<BoothMixer | null>(null);
  const [state, setState] = useState<'idle' | 'on' | 'saving'>('idle');
  const [song, setSong] = useState<string | null>(null);
  const [sec, setSec] = useState(0);
  const [err, setErr] = useState('');
  useEffect(() => () => mixer.current?.close(), []);
  useEffect(() => {
    if (state !== 'on') return;
    const t = setInterval(() => setSec(Math.floor(mixer.current?.elapsed() ?? 0)), 500);
    return () => clearInterval(t);
  }, [state]);
  const start = async () => {
    setErr('');
    const mx = (mixer.current ??= new BoothMixer());
    try {
      await mx.openMic();
    } catch (e) {
      return setErr(micFailText(e));
    }
    // M-R253 §3: a song chosen as material goes on first
    const s = given ? { url: given.url, title: given.title, bpm: 0 } : (await getApi().radioDeck().catch(() => [])).find((x) => x.from !== 'mine' || x.allowRadio !== false);
    if (s) {
      await mx.decks[0].load(s.url, s.bpm).catch(() => undefined);
      mx.setFader(0);
      if (mx.decks[0].buffer) mx.decks[0].play();
      setSong(s.title);
    }
    mx.startRecording();
    setState('on');
  };
  const stop = async () => {
    const mx = mixer.current;
    if (!mx?.recording) return;
    setState('saving');
    const { blob, seconds } = await mx.stopRecording();
    mx.decks[0].stop();
    mx.closeMic();
    if (seconds < 1) {
      setState('idle');
      return setErr('短すぎたみたい。もう一回');
    }
    onDone(blob, seconds);
  };
  return (
    <div className="space-y-1.5 py-1 text-center">
      <p className="text-[12px] text-white/60">{state === 'on' ? (song ? `♪ ${song}` : '声だけで収録中') : 'ブルーナの曲を流しながら、話して録るよ'}</p>
      {state === 'on' ? (
        <button onClick={() => void stop()} className="mx-auto flex items-center gap-2 rounded-full bg-red-600 px-5 py-2 text-sm font-black">
          ■ 止める <span className="font-sans text-xs">{`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`}</span>
        </button>
      ) : (
        <button onClick={() => void start()} disabled={state === 'saving'} className="mx-auto flex items-center gap-2 rounded-full bg-white/90 px-5 py-2 text-sm font-black text-slate-950 disabled:opacity-50">
          <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
          {state === 'saving' ? 'しまっています…' : '録る'}
        </button>
      )}
      {err && <p className="text-[12px] text-rose-300">{err}</p>}
    </div>
  );
}

/**
 * R13: a song's lyrics on its card, each block under its metatag label (〔Aメロ〕〔サビ〕〔2番サビ〕 …, the performance tags
 * small after it) — after a free change the cut parts are gone and a repeated part is there again
 */
function CardLyrics({ lyrics, note }: { lyrics: SongLyrics; note?: string }) {
  const labels = lyricBlockLabels(lyrics);
  return (
    <div className="mt-1.5 max-h-[150px] overflow-y-auto rounded-lg bg-[rgba(70,150,230,.12)] px-2.5 py-1.5" style={{ boxShadow: 'inset 0 0 0 1px rgba(190,240,255,.22)', scrollbarWidth: 'thin' }} data-testid="card-lyrics">
      {note && <p className="mb-1 text-[10.5px] text-sky-100/70">♪ {note}</p>}
      {/* the song's shape at a glance (a cut part is gone from it, a repeated one is there again) */}
      <p className="mb-1.5 text-[10.5px] leading-snug tracking-[.03em] text-sky-100/80" data-testid="card-lyrics-shape">
        {labels.join(' → ')}
      </p>
      {lyrics.blocks.map((b, i) => (
        <div key={i} className="mb-1">
          <span className="mr-1 inline-block rounded-[3px] px-1.5 py-[1px] text-[10.5px] leading-tight text-sky-50" style={{ background: 'rgba(110,200,255,.24)', boxShadow: 'inset 0 0 0 1px rgba(210,248,255,.45)' }}>
            {labels[i]}
          </span>
          {b.hints.map((h) => (
            <span key={h} className="mr-1 inline-block rounded-[3px] px-1 py-[1px] text-[9.5px] leading-tight text-violet-50/90" style={{ background: 'rgba(170,140,255,.2)' }}>
              {lyricHintLabel(h)}
            </span>
          ))}
          {b.lines.map((l, j) => (
            <p key={j} className="m-0 pl-1 text-[12.5px] leading-snug text-white/85">
              {l}
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}

/** a work small in a bubble (M-R232 §2): its picture, or its mark and name, and how it is; a tap opens the whole card */
export function WorkThumb({ w }: { w: Work }) {
  const pic = w.image ?? w.poster ?? w.candidates?.[0]?.url;
  return (
    <span className="flex items-center gap-2 bg-[rgba(16,11,26,0.7)] p-1.5" data-testid="work-thumb">
      {w.kind === 'goods' && w.status === 'ready' && pic ? (
        // story 2026-11-25: a goods item small on its own kind
        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-visible">
          <GoodsMock kind={w.goods?.kind ?? 'トート'} art={pic} width={50} />
        </span>
      ) : pic && !pic.startsWith('idb:') ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={pic} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
      ) : (
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-white/5 text-amber-100/80">
          <KindMark kind={w.kind} className="h-6 w-6" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] text-amber-50">{w.title || w.text || w.prompt}</span>
        <span className="block text-[10.5px] text-amber-200/70">{w.status === 'making' ? <ThumbLeft w={w} /> : w.status === 'failed' ? 'うまくできなかった' : w.status === 'record' ? '押して、録る' : '押して、ひらく'}</span>
      </span>
    </span>
  );
}

/** M-R253 §4: a slow card's count in the bubble too (「作っているよ・あと3分」) */
function ThumbLeft({ w }: { w: Work }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    const off = onJobs(() => tick((n) => n + 1));
    return () => {
      clearInterval(t);
      off();
    };
  }, []);
  const c = countdown(jobView(w.job?.id), Date.now(), !!w.job?.long);
  return <>{c.left ? `作っているよ・${c.left}` : '作っているよ…'}</>;
}

/** R16: a card that could not be made — said plainly on the card (never a title row alone) */
function Failed({ w }: { w: Work }) {
  const [head, ...rest] = (w.note || 'うまく、できなかった……').split('。');
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 py-4 text-center" data-testid="work-failed">
      <span className="flex h-12 w-12 items-center justify-center rounded-full border border-rose-200/40 bg-rose-300/10 text-rose-100/80" aria-hidden>
        <KindMark kind={w.kind} className="h-5 w-5" />
      </span>
      <p className="text-[13px] font-bold tracking-[0.08em] text-amber-50">{head}</p>
      {!!rest.join('').trim() && <p className="text-[12px] text-amber-100/80">{rest.join('。')}</p>}
      <p className="text-[11px] text-amber-100/55">もう一回、頼んでみてね</p>
    </div>
  );
}

/**
 * R18 (君の声にする魔法): a song kept in two voices — a small switch between the original voice and the member's own
 * (a version switch, free; the free changes apply to both).
 */
export function VoiceToggle({ using, busy, onVoice }: { using: 'original' | 'own'; busy?: boolean; onVoice?: (use: 'original' | 'own') => void }) {
  const opt = (v: 'original' | 'own', label: string) => (
    <button
      type="button"
      onClick={() => v !== using && onVoice?.(v)}
      disabled={busy || !onVoice}
      aria-pressed={using === v}
      data-voice={v}
      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition-colors ${using === v ? 'bg-amber-200 text-slate-950' : 'text-amber-100/70'}`}
    >
      {label}
    </button>
  );
  return (
    <div className="mt-1.5 flex items-center gap-1.5" data-testid="voice-toggle">
      <span className="text-[10px] text-amber-100/55">歌声</span>
      <div role="group" aria-label="歌声" className="flex rounded-full border border-amber-200/30 bg-black/25 p-0.5">
        {opt('original', '元の声')}
        {opt('own', '君の声')}
      </div>
    </div>
  );
}
