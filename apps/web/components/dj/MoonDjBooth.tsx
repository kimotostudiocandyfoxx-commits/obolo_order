'use client';

import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { RadioDeckSong } from '@obolo/shared';
import { getApi } from '@/lib/api';
import { DjEngine } from '@/lib/dj/engine';
import { EngineShow } from '@/lib/dj/show';
import { COHOST_LINES, cohostStart, cohostStep, deckOrder, onAirClock, pickLine, type CohostState } from '@/lib/dj/cohost';
import { MINI_RATE, miniVoiceOf } from '@/lib/voice/miniVoice';
import { micFailText } from '@/lib/mic/env';
import { songCover } from '@/lib/songCover';
import { DjConsole } from './DjConsole';
import type { DjTrack } from './DjController';
import './fonts';
import { ART, FONT_NUM, FONT_UI, NEON, neon } from './skin';

/**
 * The Moon radio magic's DJ booth. Client 2026-12-09: 「金星のDJブースのボタン配置と雰囲気が好き — そのまま持ってきて」 — so
 * this IS the old Venus DJ (DjController's start screen, then DjConsole on a DjEngine: the three circles, both decks, the
 * mixer, its pads, the VJ screen) as it was, with only what the Moon flow needs laid over its free corners:
 *   - the member's songs on the decks (Bluena via radioDeck; the app's tracks when there are none) — jackets on the platters
 *   - up to 3 of their kororin voices as extra pads (top-left, under {bati})
 *   - ON AIR (top-right): records the mix + the mic into the radio work (lib/dj/show.ts; no mic when Me.mediaOk is false)
 *   - {bati} as co-host (top-left, his own figure, mini voice lines: lib/dj/cohost.ts)
 *   - 「放送できたよ」 and 飛ばす / しまう / もう一回 at the end.
 * Not restyled on purpose (the client will look first, improvements after). Like the Venus DJ it plays in landscape; a
 * phone held upright gets the console's own 「横にすると…」.
 */

/** {bati}'s voice in the booth (fixed, bright) */
const BATI_SPEC = { animal: 'risu', pitch: 'high', seed: 88 } as const;
/** no songs of your own yet (or the list did not come): the booth still plays — the app's own tracks */
const BOOTH_SAMPLES: RadioDeckSong[] = [
  { id: 'booth-practice', title: '練習用のリズム', url: '/onboarding/bgm-dj-practice.m4a', bpm: null, seconds: 0, by: 'OBOLO', byId: null, from: 'sample' },
  { id: 'booth-venus', title: '金星のテーマ', url: '/onboarding/bgm-venus.m4a', bpm: null, seconds: 0, by: 'OBOLO', byId: null, from: 'sample' },
  { id: 'booth-kimorin', title: 'KIMORIN⭐︎の推しの歌', url: '/onboarding/kimorin-mercury-2.m4a', bpm: null, seconds: 0, by: 'KIMORIN⭐︎', byId: null, from: 'sample' },
];

type Phase = 'cold' | 'ready' | 'onair' | 'saving' | 'done';
type VoicePad = { id: string; label: string; url: string };

export type MoonDjBoothProps = {
  open: boolean;
  title: string;
  /** the song brought in as material (goes on deck A first) */
  song?: { url: string; title: string };
  /** the card's state: 'ready' once the take is kept */
  ready: boolean;
  onRecorded: (blob: Blob, seconds: number) => void;
  onClose: () => void;
  /** 〔飛ばす〕 */
  onFly?: () => void;
  /** 〔もう一回〕 (the card goes back to recording) */
  onAgain?: () => void;
  /** the lab page only: the screen to show first */
  start?: 'done';
  /** the lab page only: the tracks to use instead of asking the server */
  tracks?: DjTrack[];
};

export function MoonDjBooth({ open, ...props }: MoonDjBoothProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !open) return null;
  return createPortal(<Booth {...props} />, document.body);
}

/** a deck song as the Venus console's track (the jacket for the platter when the song has no MV) */
export function deckTrack(s: RadioDeckSong): DjTrack {
  return { title: s.title, url: s.url, bpm: s.bpm, coverUrl: s.from === 'sample' ? null : songCover(s.id) };
}

function Booth({ title, song: given, ready, onRecorded, onClose, onFly, onAgain, start, tracks }: Omit<MoonDjBoothProps, 'open'>) {
  const [engine, setEngine] = useState<DjEngine | null>(null);
  const show = useRef<EngineShow | null>(null);
  const [starting, setStarting] = useState(false);
  const [phase, setPhase] = useState<Phase>(start ?? 'cold');
  const [songs, setSongs] = useState<DjTrack[]>(tracks ?? []);
  const [pads, setPads] = useState<VoicePad[]>([]);
  const [mediaOk, setMediaOk] = useState(true);
  const [batiPic, setBatiPic] = useState<string | null>(null);
  const [bubble, setBubble] = useState<string | null>(null);
  const [sec, setSec] = useState(0);
  const [taken, setTaken] = useState(0);
  const [level, setLevel] = useState(0);
  const [hit, setHit] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const host = useRef<CohostState>(cohostStart());

  useEffect(
    () => () => {
      show.current?.close();
    },
    [],
  );
  useEffect(() => () => engine?.close(), [engine]);

  // the member, their songs and their kororin voices
  useEffect(() => {
    let alive = true;
    void (async () => {
      const api = getApi();
      const me = await api.me().catch(() => null);
      if (!alive) return;
      setMediaOk(me?.mediaOk !== false);
      setBatiPic(me?.bati?.imageUrl ?? null);
      if (!tracks) {
        const listed = deckOrder(await api.radioDeck().catch(() => [] as RadioDeckSong[]));
        const deck = (listed.length ? listed : BOOTH_SAMPLES).map(deckTrack);
        if (!alive) return;
        setSongs(given ? [{ title: given.title, url: given.url, bpm: null }, ...deck] : deck);
      }
      const voices = me?.id ? await api.saturnUserPosts(me.id).then((p) => p.items.filter((x) => x.voiceUrl).slice(0, 3)).catch(() => []) : [];
      if (!alive) return;
      setPads(voices.map((v, i) => ({ id: `v${i}`, label: (v.text || 'コロリン').slice(0, 6), url: v.voiceUrl as string })));
    })();
    return () => void (alive = false);
  }, [given, tracks]);

  // the card kept the take → 「放送できたよ」
  useEffect(() => {
    if (ready && phase === 'saving') {
      setPhase('done');
      say(COHOST_LINES.end[0], false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, phase]);

  /** the Venus DJ's start: iOS needs a tap before any sound */
  const begin = async () => {
    setStarting(true);
    setErr('');
    try {
      const e = await DjEngine.create();
      show.current = new EngineShow(e);
      setEngine(e);
      setPhase((p) => (p === 'cold' ? 'ready' : p));
    } catch (e) {
      setErr(String(e));
    } finally {
      setStarting(false);
    }
  };

  const say = (line: string, record = true) => {
    setBubble(line);
    window.setTimeout(() => setBubble((b) => (b === line ? null : b)), 2600);
    const s = show.current;
    if (!s) return;
    const { samples } = miniVoiceOf(line, BATI_SPEC);
    void s.playPcm(samples, MINI_RATE, record ? 0.85 : 0.75);
  };

  const firePad = async (p: VoicePad) => {
    const s = show.current;
    if (!s) return;
    setHit(p.id);
    window.setTimeout(() => setHit((h) => (h === p.id ? null : h)), 180);
    const buf = await s.decode(p.url);
    if (buf) void s.playBuffer(buf, 1);
  };

  const onAir = async () => {
    const s = show.current;
    if (!s || !engine) return;
    setErr('');
    if (phase === 'onair') {
      setPhase('saving');
      const { blob, seconds } = await s.stopRecording();
      setTaken(seconds);
      engine.decks.forEach((d) => d.pause());
      s.closeMic();
      if (seconds < 1) {
        setPhase('ready');
        return setErr('短すぎたみたい。もう一回');
      }
      onRecorded(blob, seconds);
      return;
    }
    if (mediaOk) {
      try {
        await s.openMic();
      } catch (e) {
        return setErr(micFailText(e));
      }
    }
    s.startRecording();
    host.current = cohostStart();
    setSec(0);
    setPhase('onair');
    window.setTimeout(() => say(pickLine(COHOST_LINES.start, Date.now() / 1000).line), 420);
  };

  // ON AIR: the clock, the voice meter, the co-host
  useEffect(() => {
    if (phase !== 'onair') return;
    const t = window.setInterval(() => {
      const s = show.current;
      if (!s || !engine) return;
      setSec(s.elapsed());
      setLevel(s.micLevel);
      const r = cohostStep(host.current, 0.25, s.speaking, engine.crossfader, Math.floor(Math.random() * 997));
      host.current = r.state;
      if (r.say) say(r.say);
    }, 250);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, engine]);

  const close = () => {
    if (phase === 'onair' || phase === 'saving') return;
    onClose();
  };
  const again = () => {
    setPhase(engine ? 'ready' : 'cold');
    setSec(0);
    onAgain?.();
  };

  const onAirNow = phase === 'onair';
  return (
    <div className="fixed inset-0 z-[300]" role="dialog" aria-label="DJブース" data-testid="moon-dj-booth" data-phase={phase}>
      {engine ? (
        <DjConsole engine={engine} songs={songs} />
      ) : (
        // the Venus DJ's start screen, as it was (the work's name in place of VENUS DJ's subtitle)
        <div
          className="fixed inset-0 z-[300] flex flex-col items-center justify-center gap-5 bg-[#05060a] px-6 text-white"
          style={{ fontFamily: FONT_UI, backgroundImage: `radial-gradient(ellipse at center, rgba(5,6,10,0.25) 0%, rgba(5,6,10,0.8) 75%), url(${ART.stage})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
        >
          <p
            className="text-3xl font-extrabold tracking-[0.3em]"
            style={{ fontFamily: FONT_NUM, background: `linear-gradient(90deg, ${NEON.blue}, ${NEON.violet}, ${NEON.orange})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', filter: `drop-shadow(0 0 10px ${NEON.violet}aa)` }}
          >
            VENUS DJ
          </p>
          <p className="text-sm font-bold text-white/80">{title || '月の放送局'}</p>
          <button onClick={() => void begin()} disabled={starting} className="rounded-full px-10 py-3 text-lg disabled:opacity-50" style={{ ...neon(NEON.orange, true, 1.4), borderWidth: 2 }} data-testid="booth-start">
            {starting ? '準備中…' : 'はじめる'}
          </button>
          {err && <p className="max-w-sm text-center text-xs text-rose-300">{err}</p>}
          <p className="text-xs text-white/40">スマホは横向きにしてね</p>
        </div>
      )}

      {/* ✕ (top-left, where the Venus DJ had ← もどる) */}
      {phase !== 'done' && (
        <button type="button" onClick={close} disabled={onAirNow || phase === 'saving'} aria-label="ブースをとじる" className="fixed left-2 top-[calc(6px+env(safe-area-inset-top))] z-[320] rounded-full bg-black/50 px-2.5 py-1 text-[10px] text-white/70 disabled:opacity-30">
          × とじる
        </button>
      )}

      {/* the Moon's additions in the console's free corners (landscape only, like the console itself) */}
      {engine && phase !== 'done' && (
        <>
          {/* top-right: ON AIR — the lamp and clock, the button */}
          <div className="fixed right-[calc(8px+env(safe-area-inset-right))] top-[calc(6px+env(safe-area-inset-top))] z-[320] flex items-center gap-2 portrait:hidden">
            <div className="flex flex-col items-end">
              <span className="rounded px-1.5 py-[2px] text-[9px] font-black tracking-[.16em]" style={{ fontFamily: FONT_NUM, color: onAirNow ? '#fff' : 'rgba(255,170,170,.55)', background: onAirNow ? '#d9203a' : 'rgba(120,20,30,.45)', boxShadow: onAirNow ? '0 0 14px rgba(255,40,60,.8)' : undefined }} data-testid="onair-lamp" data-on={onAirNow ? '1' : '0'}>
                ON AIR
              </span>
              <span className="mt-0.5 text-[10px] tracking-[.14em] text-white/70" style={{ fontFamily: FONT_NUM }}>
                {onAirNow ? onAirClock(sec) : phase === 'saving' ? 'SAVING…' : 'STAND BY'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void onAir()}
              disabled={phase === 'saving'}
              aria-label={onAirNow ? '放送をおわる' : 'オンエア'}
              aria-pressed={onAirNow}
              data-testid="onair-button"
              className="grid h-[54px] w-[54px] place-items-center rounded-full transition-transform active:scale-95 disabled:opacity-50"
              style={{ ...neon(onAirNow ? '#ff3355' : NEON.orange, onAirNow, 1 + level * 0.6), borderWidth: 2, background: onAirNow ? 'radial-gradient(circle at 40% 32%, #ff8b9a, #d9203a 60%, #6d0a17)' : 'rgba(10,10,18,.75)' }}
            >
              {onAirNow ? <span className="h-4 w-4 rounded-[4px] bg-white" /> : <span className="text-[9px] font-black tracking-[.1em]" style={{ fontFamily: FONT_NUM }}>ON AIR</span>}
            </button>
          </div>

          {/* top-left (under ✕): {bati} the co-host, his line, and the kororin pads */}
          <div className="fixed left-[calc(8px+env(safe-area-inset-left))] top-[calc(34px+env(safe-area-inset-top))] z-[320] flex flex-col items-start gap-1.5 portrait:hidden">
            <div className="flex items-start gap-1.5">
              <span className="grid h-[46px] w-[46px] place-items-center overflow-hidden rounded-full" style={{ ...neon(NEON.violet, !!bubble, 0.8), borderWidth: 1.5, background: 'rgba(10,10,18,.75)', animation: bubble ? 'mdbTalk .32s ease-in-out infinite alternate' : undefined }} data-testid="cohost">
                {batiPic ? <img src={batiPic} alt="バティ" className="h-[42px] w-[42px] object-contain" /> : <span className="text-[10px] text-white/80">バティ</span>}
              </span>
              {bubble && (
                <span className="max-w-[150px] rounded-xl bg-white/90 px-2 py-1 text-[10.5px] font-bold leading-snug text-[#1a1030]" data-testid="cohost-line">
                  {bubble}
                </span>
              )}
            </div>
            {pads.length > 0 && (
              <div className="flex gap-1">
                {pads.map((p) => (
                  <button key={p.id} type="button" onPointerDown={() => void firePad(p)} className="h-[30px] max-w-[64px] truncate rounded-md px-1.5 text-[9.5px] font-bold" style={{ ...neon(NEON.blue, hit === p.id, 0.7), borderWidth: 1, background: 'rgba(10,10,18,.75)' }} data-testid="kororin-pad">
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {err && <p className="fixed bottom-[calc(6px+env(safe-area-inset-bottom))] left-1/2 z-[320] -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-[11px] text-rose-200">{err}</p>}
          <style>{'@keyframes mdbTalk{from{transform:translateY(0) scale(1)}to{transform:translateY(-2px) scale(1.05)}}'}</style>
        </>
      )}

      {phase === 'done' && <Done title={title} seconds={taken} onFly={onFly} onKeep={close} onAgain={again} />}
    </div>
  );
}

/** 「放送できたよ」 and the three actions, in the Venus DJ's neon over its club */
function Done({ title, seconds, onFly, onKeep, onAgain }: { title: string; seconds: number; onFly?: () => void; onKeep: () => void; onAgain: () => void }) {
  const btn = (label: string, on: (() => void) | undefined, color: string, lit = false): ReactNode =>
    on && (
      <button type="button" onClick={on} className="h-11 min-w-[112px] rounded-full px-5 text-[14px] font-bold" style={{ ...neon(color, lit, 1.1), borderWidth: 2 }}>
        {label}
      </button>
    );
  return (
    <div
      className="fixed inset-0 z-[330] flex flex-col items-center justify-center gap-4 bg-[#05060a] px-6 text-center text-white"
      style={{ fontFamily: FONT_UI, backgroundImage: `radial-gradient(ellipse at center, rgba(5,6,10,0.3) 0%, rgba(5,6,10,0.85) 75%), url(${ART.club})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
      data-testid="booth-done"
    >
      <p className="text-[24px] font-extrabold tracking-[.18em]" style={{ fontFamily: FONT_UI, color: '#fff', textShadow: `0 0 14px ${NEON.violet}` }}>
        放送できたよ
      </p>
      <p className="text-[14px] font-bold text-white/85">{title || '月の放送局'}</p>
      <p className="text-[11px] tracking-[.16em] text-white/60" style={{ fontFamily: FONT_NUM }}>
        {seconds > 0 ? `ON AIR ${onAirClock(seconds)}` : 'ON AIR'}
      </p>
      <p className="text-[12px] text-white/70">ブルーナにしまってあるよ</p>
      <div className="flex flex-wrap justify-center gap-3">
        {btn('飛ばす', onFly, NEON.orange, true)}
        {btn('しまう', onKeep, NEON.blue)}
        {btn('もう一回', onAgain, NEON.violet)}
      </div>
    </div>
  );
}
