'use client';

import { createPortal } from 'react-dom';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { RadioDeckSong } from '@obolo/shared';
import { getApi } from '@/lib/api';
import { BoothMixer } from '@/lib/venus/booth';
import { SAMPLES, type SampleId } from '@/lib/dj/sampler';
import { COHOST_LINES, cohostStart, cohostStep, deckOrder, onAirClock, pickLine, type CohostState } from '@/lib/dj/cohost';
import { MINI_RATE, miniVoiceOf } from '@/lib/voice/miniVoice';
import { micFailText } from '@/lib/mic/env';
import { activeQualities } from '@/lib/player/adaptiveQuality';
import { PadIcon } from './icons';

/**
 * The Moon DJ booth (client 2026-12-09): casting the radio magic turns the phone into a DJ booth that slides up from the
 * bottom — the old Venus DJ's sound (lib/venus/booth.ts: two easy decks, a crossfader, the mic, the show recorder) in the
 * Moon's navy and gold. Two decks with the member's own songs (Bluena; samples when there are none), sampler pads (their
 * kororin voices + the synthesised one-shots of lib/dj/sampler.ts), a big ON AIR button that records the mic and the mix
 * together, and {bati} as co-host in the corner (mini voice, lib/dj/cohost.ts). Easy first: taps only; the levels fold
 * away under 〔くわしく〕. A member whose voice may not be recorded (under 13 …, Me.mediaOk false) gets no mic: the show
 * is the music and the pads.
 *
 * The take goes out through `onRecorded` (the card keeps it as before: makers.ts keepShow); when the card turns ready the
 * booth shows 「放送できたよ」 and the three actions.
 */

const GOLD = '#f2d58a';
const NAVY = '#0a0f2e';
/** {bati}'s voice in the booth (fixed, bright) */
const BATI_SPEC = { animal: 'risu', pitch: 'high', seed: 88 } as const;
const PAD_SYNTH: SampleId[] = ['horn', 'laser', 'impact', 'clap', 'riser', 'scratch', 'siren', 'down'];
/** no songs of your own yet (or the list did not come): the booth still plays — the app's own tracks */
const BOOTH_SAMPLES: RadioDeckSong[] = [
  { id: 'booth-practice', title: '練習用のリズム', url: '/onboarding/bgm-dj-practice.m4a', bpm: null, seconds: 0, by: 'OBOLO', byId: null, from: 'sample' },
  { id: 'booth-venus', title: '金星のテーマ', url: '/onboarding/bgm-venus.m4a', bpm: null, seconds: 0, by: 'OBOLO', byId: null, from: 'sample' },
  { id: 'booth-kimorin', title: 'KIMORIN⭐︎の推しの歌', url: '/onboarding/kimorin-mercury-2.m4a', bpm: null, seconds: 0, by: 'KIMORIN⭐︎', byId: null, from: 'sample' },
];

type Pad = { id: string; label: string; kind: 'synth'; sample: SampleId } | { id: string; label: string; kind: 'voice'; url: string };
type Phase = 'cold' | 'ready' | 'onair' | 'saving' | 'done';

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
};

function liteDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (navigator.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory || 8) <= 3 || activeQualities().some((q) => q.fx < 1);
}

export function MoonDjBooth({ open, ...props }: MoonDjBoothProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !open) return null;
  return createPortal(<Booth {...props} />, document.body);
}

function Booth({ title, song: given, ready, onRecorded, onClose, onFly, onAgain, start }: Omit<MoonDjBoothProps, 'open'>) {
  const mixer = useRef<BoothMixer | null>(null);
  const [phase, setPhase] = useState<Phase>(start ?? 'cold');
  const [shown, setShown] = useState(false);
  const [songs, setSongs] = useState<RadioDeckSong[]>([]);
  const [deckSong, setDeckSong] = useState<[number, number]>([0, 1]);
  const [playing, setPlaying] = useState<[boolean, boolean]>([false, false]);
  const [loading, setLoading] = useState<[boolean, boolean]>([false, false]);
  const [fader, setFaderState] = useState(0);
  const [pads, setPads] = useState<Pad[]>([]);
  const [hit, setHit] = useState<string | null>(null);
  const [sec, setSec] = useState(0);
  const [taken, setTaken] = useState(0);
  const [level, setLevel] = useState(0);
  const [bubble, setBubble] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [music, setMusic] = useState(0.9);
  const [voice, setVoice] = useState(1);
  const [duck, setDuck] = useState(true);
  const [mediaOk, setMediaOk] = useState(true);
  const [batiPic, setBatiPic] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const lite = useRef(liteDevice());
  const host = useRef<CohostState>(cohostStart());
  const fading = useRef(0);

  // slide up
  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(r);
  }, []);
  useEffect(() => () => mixer.current?.close(), []);

  // the member, their songs and their kororin voices (before any sound: nothing plays until a tap)
  useEffect(() => {
    let alive = true;
    void (async () => {
      const api = getApi();
      const me = await api.me().catch(() => null);
      if (!alive) return;
      setMediaOk(me?.mediaOk !== false);
      setBatiPic(me?.bati?.imageUrl ?? null);
      const listed = deckOrder(await api.radioDeck().catch(() => [] as RadioDeckSong[]));
      const deck = listed.length ? listed : BOOTH_SAMPLES;
      const list = given ? [{ id: 'given', title: given.title, url: given.url, bpm: null, seconds: 0, by: me?.displayName ?? '', byId: me?.id ?? null, from: 'mine' as const }, ...deck] : deck;
      if (!alive) return;
      setSongs(list);
      setDeckSong([0, Math.min(1, Math.max(0, list.length - 1))]);
      const voices = me?.id ? await api.saturnUserPosts(me.id).then((p) => p.items.filter((x) => x.voiceUrl).slice(0, 3)).catch(() => []) : [];
      if (!alive) return;
      const vp: Pad[] = voices.map((v, i) => ({ id: `v${i}`, label: (v.text || 'コロリン').slice(0, 8), kind: 'voice', url: v.voiceUrl }));
      const sp: Pad[] = PAD_SYNTH.slice(0, 8 - vp.length).map((s) => ({ id: s, label: SAMPLES.find((x) => x.id === s)?.short ?? s, kind: 'synth', sample: s }));
      setPads([...vp, ...sp]);
    })();
    return () => void (alive = false);
  }, [given]);

  // the card kept the take → 「放送できたよ」
  useEffect(() => {
    if (ready && phase === 'saving') {
      setPhase('done');
      say(COHOST_LINES.end[0], false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, phase]);

  /** iOS: the sound starts inside a tap — the first tap anywhere makes the mixer */
  const wake = useCallback((): BoothMixer => {
    if (!mixer.current) {
      const mx = new BoothMixer();
      mx.sampler.warm();
      mixer.current = mx;
      setPhase((p) => (p === 'cold' ? 'ready' : p));
    }
    void mixer.current.ctx.resume();
    return mixer.current;
  }, []);

  const say = (line: string, record = true) => {
    setBubble(line);
    window.setTimeout(() => setBubble((b) => (b === line ? null : b)), 2600);
    const mx = mixer.current;
    if (!mx) return;
    const { samples } = miniVoiceOf(line, BATI_SPEC);
    // into the show while ON AIR (the co-host is part of the programme); after it, only heard
    void mx.playPcm(samples, MINI_RATE, record ? 0.85 : 0.75);
  };

  const loadDeck = async (i: 0 | 1, idx: number) => {
    const mx = wake();
    const s = songs[idx];
    if (!s) return false;
    setLoading((l) => (i === 0 ? [true, l[1]] : [l[0], true]));
    await mx.decks[i].load(s.url, s.bpm).catch(() => undefined);
    setLoading((l) => (i === 0 ? [false, l[1]] : [l[0], false]));
    return !!mx.decks[i].buffer;
  };

  const togglePlay = async (i: 0 | 1) => {
    const mx = wake();
    const d = mx.decks[i];
    if (d.playing) d.stop();
    else {
      if (!d.buffer && !(await loadDeck(i, deckSong[i]))) return setErr('この曲は、いま流せないみたい');
      d.play();
      // easy: the deck you start is the one you hear
      if (!mx.decks[1 - i].playing) slideTo(i);
    }
    setPlaying([mx.decks[0].playing, mx.decks[1].playing]);
  };

  const nextSong = async (i: 0 | 1) => {
    if (songs.length < 2) return;
    const idx = (deckSong[i] + 1) % songs.length;
    setDeckSong((d) => (i === 0 ? [idx, d[1]] : [d[0], idx]));
    const mx = wake();
    const was = mx.decks[i].playing;
    if (await loadDeck(i, idx)) if (was) mx.decks[i].play();
    setPlaying([mx.decks[0].playing, mx.decks[1].playing]);
  };

  const setFader = (x: number) => {
    cancelAnimationFrame(fading.current);
    wake().setFader(x);
    setFaderState(x);
  };
  /** easy mode: the crossfader glides to the other deck in 3 seconds */
  const slideTo = (side: 0 | 1) => {
    const mx = wake();
    cancelAnimationFrame(fading.current);
    const from = mx.fader;
    const to = side;
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 3000);
      const x = from + (to - from) * (0.5 - Math.cos(k * Math.PI) / 2);
      mx.setFader(x);
      setFaderState(x);
      if (k < 1) fading.current = requestAnimationFrame(step);
    };
    step();
  };
  const sync = () => {
    const mx = wake();
    const follower: 0 | 1 = mx.fader < 0.5 ? 1 : 0;
    if (!mx.sync(follower)) setErr('テンポがわかる曲どうしで、そろえられるよ');
  };

  const firePad = async (p: Pad) => {
    const mx = wake();
    setHit(p.id);
    window.setTimeout(() => setHit((h) => (h === p.id ? null : h)), 180);
    if (p.kind === 'synth') return void mx.sampler.play(p.sample, mx.decks[0].bpm ? 60 / mx.decks[0].bpm : 0.5);
    const buf = await mx.decode(p.url);
    if (buf) void mx.playBuffer(buf, 1);
  };

  const onAir = async () => {
    setErr('');
    const mx = wake();
    if (phase === 'onair') {
      setPhase('saving');
      const { blob, seconds } = await mx.stopRecording();
      setTaken(seconds);
      mx.decks.forEach((d) => d.stop());
      setPlaying([false, false]);
      mx.closeMic();
      if (seconds < 1) {
        setPhase('ready');
        return setErr('短すぎたみたい。もう一回');
      }
      onRecorded(blob, seconds);
      return;
    }
    if (mediaOk) {
      try {
        await mx.openMic();
      } catch (e) {
        return setErr(micFailText(e));
      }
    }
    // nothing playing yet: deck A goes on (the easy start)
    if (!mx.decks[0].playing && !mx.decks[1].playing) await togglePlay(0);
    mx.startRecording();
    host.current = cohostStart();
    setSec(0);
    setPhase('onair');
    void mx.sampler.play('impact');
    window.setTimeout(() => say(pickLine(COHOST_LINES.start, Date.now() / 1000).line), 420);
  };

  // ON AIR: the clock, the voice meter, the co-host
  useEffect(() => {
    if (phase !== 'onair') return;
    const t = window.setInterval(() => {
      const mx = mixer.current;
      if (!mx) return;
      setSec(mx.elapsed());
      setLevel(mx.micLevel);
      const r = cohostStep(host.current, 0.25, mx.speaking, mx.fader, Math.floor(Math.random() * 997));
      host.current = r.state;
      if (r.say) say(r.say);
    }, 250);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const close = () => {
    if (phase === 'onair' || phase === 'saving') return;
    setShown(false);
    window.setTimeout(onClose, 320);
  };
  const again = () => {
    setPhase(mixer.current ? 'ready' : 'cold');
    setSec(0);
    onAgain?.();
  };

  const onAirNow = phase === 'onair';
  const spin = !lite.current;
  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col"
      role="dialog"
      aria-label="DJブース"
      data-testid="moon-dj-booth"
      onPointerDownCapture={() => phase === 'cold' && wake()}
      style={{
        background: `radial-gradient(120% 70% at 50% 0%, #1b2565 0%, ${NAVY} 58%, #05071a 100%)`,
        transform: shown ? 'translateY(0)' : 'translateY(100%)',
        transition: 'transform 320ms cubic-bezier(.2,.8,.2,1)',
        fontFamily: "'Shippori Mincho', 'Noto Serif JP', serif",
        color: '#f4ecd6',
      }}
    >
      <Stars />
      {/* top: the show's name, the ON AIR lamp, the clock, ✕ */}
      <header className="pt-safe relative z-[1] flex items-center gap-3 px-4 pb-2 pt-3">
        <OnAirLamp on={onAirNow} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold tracking-[.08em]" style={{ color: GOLD }}>
            {title || '月の放送局'}
          </p>
          <p className="text-[11px] tracking-[.2em] text-[#c9c3ff]/80" style={{ fontFamily: "'Orbitron', system-ui" }}>
            {onAirNow ? `ON AIR  ${onAirClock(sec)}` : phase === 'saving' ? 'SAVING…' : phase === 'done' ? 'ON AIR  END' : 'STAND BY'}
          </p>
        </div>
        <button type="button" onClick={close} disabled={onAirNow || phase === 'saving'} aria-label="ブースをとじる" className="grid h-10 w-10 place-items-center rounded-full border text-[18px] disabled:opacity-30" style={{ borderColor: 'rgba(242,213,138,.5)', color: GOLD }}>
          ×
        </button>
      </header>

      {phase === 'done' ? (
        <Done title={title} seconds={taken} onFly={onFly} onKeep={close} onAgain={again} />
      ) : (
        <main className="booth-grid relative z-[1] mx-auto grid w-full max-w-[980px] flex-1 content-center gap-4 overflow-y-auto px-4 pb-4">
          <VuStrip mixer={mixer} live={playing[0] || playing[1] || onAirNow} lite={lite.current} onAir={onAirNow} />
          <div className="booth-decks grid grid-cols-2 gap-3">
            {([0, 1] as const).map((i) => (
              <Deck
                key={i}
                side={i}
                title={songs[deckSong[i]]?.title ?? (songs.length ? '' : '曲をさがしています…')}
                by={songs[deckSong[i]]?.by}
                playing={playing[i]}
                loading={loading[i]}
                audible={i === 0 ? fader < 0.5 : fader >= 0.5}
                spin={spin}
                onPlay={() => void togglePlay(i)}
                onNext={() => void nextSong(i)}
                onHear={() => slideTo(i)}
              />
            ))}
          </div>

          {/* the crossfader (a glide on tap, a drag for the hand) */}
          <div className="flex items-center gap-3 px-1">
            <span className="text-[13px] font-bold" style={{ color: fader < 0.5 ? GOLD : 'rgba(244,236,214,.4)' }}>A</span>
            <input type="range" min={0} max={1} step={0.01} value={fader} onChange={(e) => setFader(Number(e.target.value))} aria-label="クロスフェーダー" className="moon-xfader h-9 flex-1" />
            <span className="text-[13px] font-bold" style={{ color: fader >= 0.5 ? GOLD : 'rgba(244,236,214,.4)' }}>B</span>
            <button type="button" onClick={sync} className="rounded-full border px-3 py-1.5 text-[11px] font-bold tracking-[.14em]" style={{ borderColor: 'rgba(242,213,138,.45)', color: GOLD, fontFamily: "'Orbitron', system-ui" }}>
              SYNC
            </button>
          </div>

          {/* the pads */}
          <div className="grid grid-cols-4 gap-2" role="group" aria-label="サンプラー">
            {pads.map((p) => (
              <button
                key={p.id}
                type="button"
                onPointerDown={() => void firePad(p)}
                className="relative aspect-[1.25] overflow-hidden rounded-xl text-[11.5px] font-bold transition-transform active:scale-95"
                style={padStyle(p.kind === 'voice', hit === p.id)}
              >
                <span className="relative z-[1] flex flex-col items-center gap-1 px-1 leading-tight">
                  {p.kind === 'synth' ? <PadIcon id={p.sample} size={20} /> : <span className="text-[16px]">♪</span>}
                  <span className="text-[10.5px] tracking-[.08em]">{p.label}</span>
                </span>
              </button>
            ))}
          </div>

          {/* folded away: the levels */}
          <div>
            <button type="button" onClick={() => setMore((m) => !m)} className="mx-auto block text-[11.5px] tracking-[.16em] text-[#c9c3ff]/80">
              {more ? '▲ とじる' : '▼ くわしく'}
            </button>
            {more && (
              <div className="mt-2 grid grid-cols-1 gap-2 rounded-2xl border p-3 text-[12px]" style={{ borderColor: 'rgba(242,213,138,.25)', background: 'rgba(10,14,48,.6)' }}>
                <Level label="曲の大きさ" value={music} onChange={(v) => (setMusic(v), wake().setMusicLevel(v))} />
                {mediaOk && <Level label="声の大きさ" value={voice} onChange={(v) => (setVoice(v), wake().setVoiceLevel(v), void 0)} max={1.6} />}
                {mediaOk && (
                  <label className="flex items-center justify-between">
                    <span>話すと曲を小さく</span>
                    <input type="checkbox" checked={duck} onChange={(e) => (setDuck(e.target.checked), (wake().autoDuck = e.target.checked))} />
                  </label>
                )}
              </div>
            )}
          </div>

          {err && <p className="text-center text-[12px] text-rose-300">{err}</p>}
          {!mediaOk && <p className="text-center text-[11.5px] text-[#c9c3ff]/80">声は録らないよ。曲とパッドで番組を作ろう</p>}
        </main>
      )}

      {/* {bati}, the co-host: the bottom-left corner, beside the ON AIR button */}
      <CoHost pic={batiPic} line={bubble} />
      {phase !== 'done' && (
        <footer className="booth-foot pb-safe relative z-[1] flex flex-col items-center gap-1.5 pb-4 pt-1">
          <OnAirButton phase={phase} level={level} onTap={() => void onAir()} />
          <p className="text-[11.5px] tracking-[.12em] text-[#e8e2ff]/80">{phase === 'cold' ? 'タップして、ブースを起動' : onAirNow ? 'もう一度押すと、放送おわり' : phase === 'saving' ? 'しまっています…' : '押すと、オンエア'}</p>
        </footer>
      )}
      <style>{BOOTH_CSS}</style>
    </div>
  );
}

function Deck({ side, title, by, playing, loading, audible, spin, onPlay, onNext, onHear }: { side: 0 | 1; title: string; by?: string; playing: boolean; loading: boolean; audible: boolean; spin: boolean; onPlay: () => void; onNext: () => void; onHear: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-3xl border p-3" style={{ borderColor: audible ? 'rgba(242,213,138,.55)' : 'rgba(242,213,138,.18)', background: 'linear-gradient(180deg, rgba(30,38,100,.55), rgba(8,10,36,.7))', boxShadow: audible ? '0 0 26px rgba(242,213,138,.18)' : 'none' }}>
      <button type="button" onClick={onHear} aria-label={`デッキ${side === 0 ? 'A' : 'B'}を流す`} className="booth-disc relative aspect-square w-full max-w-[150px] rounded-full" style={{ background: 'radial-gradient(circle at 38% 32%, #f7f3ff 0%, #c8c4f2 18%, #5b5fae 46%, #1a1d52 72%, #0b0d2c 100%)', boxShadow: `0 0 0 3px ${audible ? GOLD : 'rgba(242,213,138,.35)'}, 0 10px 26px rgba(0,0,0,.55)` }}>
        <span className={`absolute inset-[9%] rounded-full ${playing && spin ? 'moon-spin' : ''}`} style={{ background: 'repeating-radial-gradient(circle, rgba(255,255,255,.06) 0 2px, rgba(0,0,0,0) 2px 5px)', boxShadow: 'inset 0 0 0 1px rgba(242,213,138,.25)' }}>
          <span className="absolute left-1/2 top-[6%] h-[14%] w-[3px] -translate-x-1/2 rounded-full" style={{ background: GOLD }} />
        </span>
        <span className="absolute inset-0 grid place-items-center text-[22px] font-black" style={{ color: GOLD, fontFamily: "'Orbitron', system-ui", textShadow: '0 0 12px rgba(242,213,138,.6)' }}>
          {side === 0 ? 'A' : 'B'}
        </span>
      </button>
      <div className="w-full min-w-0 text-center">
        <p className="truncate text-[12.5px] font-bold">{loading ? '読みこみ中…' : title || '—'}</p>
        {by && <p className="truncate text-[10.5px] text-[#c9c3ff]/70">{by}</p>}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onPlay} aria-label={playing ? '止める' : '流す'} className="grid h-10 w-10 place-items-center rounded-full text-[15px]" style={{ background: playing ? GOLD : 'rgba(242,213,138,.14)', color: playing ? NAVY : GOLD, boxShadow: 'inset 0 0 0 1px rgba(242,213,138,.55)' }}>
          {playing ? '❚❚' : '▶'}
        </button>
        <button type="button" onClick={onNext} aria-label="つぎの曲" className="h-9 rounded-full px-3 text-[11.5px]" style={{ color: GOLD, boxShadow: 'inset 0 0 0 1px rgba(242,213,138,.35)' }}>
          つぎの曲
        </button>
      </div>
    </div>
  );
}

function padStyle(voice: boolean, hit: boolean): CSSProperties {
  const tone = voice ? '186,150,255' : '242,213,138';
  return {
    color: voice ? '#efe6ff' : GOLD,
    background: hit ? `rgba(${tone},.5)` : `linear-gradient(160deg, rgba(${tone},.16), rgba(10,12,40,.85))`,
    boxShadow: `inset 0 0 0 1px rgba(${tone},${hit ? 0.9 : 0.45}), 0 0 ${hit ? 22 : 0}px rgba(${tone},.6)`,
    textShadow: hit ? `0 0 10px rgba(${tone},.9)` : 'none',
  };
}

function OnAirLamp({ on }: { on: boolean }) {
  return (
    <span className="rounded-md px-2 py-1 text-[11px] font-black tracking-[.18em]" style={{ fontFamily: "'Orbitron', system-ui", color: on ? '#fff' : 'rgba(255,170,170,.5)', background: on ? '#d9203a' : 'rgba(120,20,30,.35)', boxShadow: on ? '0 0 18px rgba(255,40,60,.8), inset 0 0 0 1px rgba(255,210,210,.6)' : 'inset 0 0 0 1px rgba(255,120,120,.3)' }} data-testid="onair-lamp" data-on={on ? '1' : '0'}>
      ON AIR
    </span>
  );
}

function OnAirButton({ phase, level, onTap }: { phase: Phase; level: number; onTap: () => void }) {
  const on = phase === 'onair';
  const glow = on ? 0.5 + level * 0.5 : 0;
  return (
    <button type="button" onClick={onTap} disabled={phase === 'saving'} aria-label={on ? '放送をおわる' : 'オンエア'} aria-pressed={on} data-testid="onair-button" className="booth-onair relative grid h-[104px] w-[104px] place-items-center rounded-full transition-transform active:scale-95 disabled:opacity-50" style={{ background: on ? 'radial-gradient(circle at 40% 32%, #ff8b9a, #d9203a 55%, #6d0a17)' : 'radial-gradient(circle at 40% 32%, #ffffff, #d9dcff 50%, #8e95e8)', boxShadow: `0 0 0 4px ${GOLD}, 0 0 0 9px rgba(242,213,138,.18), 0 0 ${24 + glow * 40}px rgba(${on ? '255,60,80' : '170,180,255'},${on ? 0.5 + glow * 0.4 : 0.45})` }}>
      {on ? <span className="h-7 w-7 rounded-[7px]" style={{ background: '#fff4f4', boxShadow: `0 0 0 2px ${GOLD}` }} /> : <span className="text-[13px] font-black tracking-[.12em]" style={{ color: '#2a1440', fontFamily: "'Orbitron', system-ui" }}>ON AIR</span>}
    </button>
  );
}

function CoHost({ pic, line }: { pic: string | null; line: string | null }) {
  return (
    <div className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+30px)] left-3 z-[2] flex flex-col items-start gap-1.5" aria-live="polite">
      {line && (
        <p className="cohost-pop relative max-w-[128px] rounded-2xl px-3 py-1.5 text-[12.5px] font-bold leading-snug" style={{ background: 'rgba(250,244,222,.96)', color: '#2a1d08', boxShadow: '0 6px 18px rgba(0,0,0,.45)' }}>
          {line}
          <span className="absolute -bottom-1.5 left-6 h-3 w-3 rotate-45" style={{ background: 'rgba(250,244,222,.96)' }} />
        </p>
      )}
      <div className="relative h-[64px] w-[64px] overflow-hidden rounded-full" style={{ boxShadow: `0 0 0 2px ${GOLD}, 0 0 18px rgba(242,213,138,.45)`, background: 'radial-gradient(circle at 50% 35%, #36409a, #10143c)' }}>
        {pic ? <img src={pic} alt="バティ" className="h-full w-full object-contain" /> : <span className="grid h-full w-full place-items-center text-[11px]" style={{ color: GOLD }}>バティ</span>}
      </div>
      <span className="ml-1 text-[9.5px] tracking-[.22em]" style={{ color: 'rgba(242,213,138,.75)', fontFamily: "'Orbitron', system-ui" }}>
        CO-HOST
      </span>
    </div>
  );
}

function Done({ title, seconds, onFly, onKeep, onAgain }: { title: string; seconds: number; onFly?: () => void; onKeep: () => void; onAgain: () => void }) {
  const btn = (label: string, on: (() => void) | undefined, primary = false): ReactNode =>
    on && (
      <button type="button" onClick={on} className="h-12 min-w-[120px] rounded-full px-5 text-[14px] font-bold" style={primary ? { background: `linear-gradient(135deg, #fbe9b7, #d79d45)`, color: '#2b1b06' } : { color: GOLD, boxShadow: 'inset 0 0 0 1px rgba(242,213,138,.5)' }}>
        {label}
      </button>
    );
  return (
    <main className="relative z-[1] flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
      <p className="text-[26px] font-bold tracking-[.12em]" style={{ color: GOLD, textShadow: '0 0 18px rgba(242,213,138,.5)' }}>
        放送できたよ
      </p>
      <div className="rounded-2xl px-5 py-3" style={{ background: 'rgba(8,10,36,.55)', boxShadow: 'inset 0 0 0 1px rgba(242,213,138,.3)' }}>
        <p className="text-[15px] font-bold">{title || '月の放送局'}</p>
        <p className="mt-0.5 text-[12px] tracking-[.14em] text-[#c9c3ff]/80" style={{ fontFamily: "'Orbitron', system-ui" }}>
          {seconds > 0 ? `ON AIR ${onAirClock(seconds)}` : 'ON AIR'}
        </p>
      </div>
      <p className="text-[13px] text-[#e8e2ff]/80">ブルーナにしまってあるよ</p>
      <div className="flex flex-wrap justify-center gap-3">
        {btn('飛ばす', onFly, true)}
        {btn('しまう', onKeep)}
        {btn('もう一回', onAgain)}
      </div>
    </main>
  );
}

function Level({ label, value, onChange, max = 1 }: { label: string; value: number; onChange: (v: number) => void; max?: number }) {
  return (
    <label className="flex items-center gap-3">
      <span className="w-[84px] shrink-0">{label}</span>
      <input type="range" min={0} max={max} step={0.01} value={value} onChange={(e) => onChange(Number(e.target.value))} className="moon-xfader h-7 flex-1" />
    </label>
  );
}

/** the broadcast's light: the mix as gold bars, a soft red edge while ON AIR (still when nothing plays / lite) */
function VuStrip({ mixer, live, lite, onAir }: { mixer: { current: BoothMixer | null }; live: boolean; lite: boolean; onAir: boolean }) {
  const N = lite ? 16 : 28;
  const [bars, setBars] = useState<number[]>(() => Array(N).fill(0));
  useEffect(() => {
    if (!live) return setBars(Array(N).fill(0));
    const t = window.setInterval(() => mixer.current && setBars(mixer.current.bands(N)), lite ? 160 : 70);
    return () => window.clearInterval(t);
  }, [live, lite, N, mixer]);
  return (
    <div className="booth-vu flex h-12 items-end justify-center gap-[3px] rounded-2xl px-3 py-2" aria-hidden style={{ background: 'rgba(8,10,36,.55)', boxShadow: `inset 0 0 0 1px ${onAir ? 'rgba(255,90,110,.45)' : 'rgba(242,213,138,.2)'}` }}>
      {bars.map((v, i) => (
        <span key={i} className="w-full max-w-[14px] rounded-full" style={{ height: `${8 + v * 92}%`, background: `linear-gradient(0deg, ${GOLD}, ${onAir ? '#ff7d92' : '#c9c3ff'})`, opacity: 0.35 + v * 0.65, transition: lite ? 'none' : 'height 70ms linear' }} />
      ))}
    </div>
  );
}

function Stars() {
  return <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60" style={{ backgroundImage: 'radial-gradient(1px 1px at 12% 18%, #fff, transparent), radial-gradient(1px 1px at 72% 12%, #fff, transparent), radial-gradient(1.5px 1.5px at 40% 40%, #f2d58a, transparent), radial-gradient(1px 1px at 86% 58%, #fff, transparent), radial-gradient(1px 1px at 22% 76%, #fff, transparent), radial-gradient(1.5px 1.5px at 60% 86%, #c9c3ff, transparent)' }} />;
}

const BOOTH_CSS = `
.moon-spin{animation:moonSpin 1.8s linear infinite}
@keyframes moonSpin{to{transform:rotate(360deg)}}
.cohost-pop{animation:cohostPop .28s cubic-bezier(.2,1.4,.4,1)}
@keyframes cohostPop{from{transform:scale(.6) translateY(6px);opacity:0}}
@media (prefers-reduced-motion: reduce){.moon-spin,.cohost-pop{animation:none}}
.moon-xfader{-webkit-appearance:none;appearance:none;background:transparent}
.moon-xfader::-webkit-slider-runnable-track{height:6px;border-radius:6px;background:linear-gradient(90deg,rgba(242,213,138,.6),rgba(201,195,255,.6))}
.moon-xfader::-webkit-slider-thumb{-webkit-appearance:none;height:26px;width:18px;margin-top:-10px;border-radius:6px;background:linear-gradient(180deg,#fff7dc,#d6a955);box-shadow:0 0 0 1px #6d4d14,0 2px 8px rgba(0,0,0,.5)}
.moon-xfader::-moz-range-track{height:6px;border-radius:6px;background:linear-gradient(90deg,rgba(242,213,138,.6),rgba(201,195,255,.6))}
.moon-xfader::-moz-range-thumb{height:26px;width:18px;border-radius:6px;background:linear-gradient(180deg,#fff7dc,#d6a955);border:1px solid #6d4d14}
@media (orientation: landscape) and (min-width: 700px){
  .booth-grid{grid-template-columns:1.25fr 1fr;align-items:center}
  .booth-grid > .booth-vu{grid-column:1 / -1}
  .booth-grid > .booth-decks{grid-row:span 3}
}
@media (max-height: 520px){
  .booth-vu{display:none}
  .booth-disc{max-width:88px}
  .booth-grid{gap:10px}
  .booth-foot{padding-bottom:8px}
  .booth-foot p{display:none}
  .booth-onair{width:78px;height:78px}
}
`;
