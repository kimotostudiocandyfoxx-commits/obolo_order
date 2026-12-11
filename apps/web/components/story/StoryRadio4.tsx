'use client';

import { useEffect, useRef, useState } from 'react';
import { getApi } from '@/lib/api';
import { BoothMixer } from '@/lib/venus/booth';
import { MINI_RATE, miniVoiceOf } from '@/lib/voice/miniVoice';
import { RenseiCircle } from '@/components/spell/RenseiCircle';
import { SAMPLES, type SampleId } from '@/lib/dj/sampler';

/**
 * M-R497 (D07V-S003, client 2026-12-11): the first radio show in four buttons — 〔録音開始〕 → the left disc (the member's
 * first Saturn kororin, saying what they love about {food}) → the right disc (the Mercury song) → 〔録音停止〕. No mic for a
 * song intro. The pads light only while the song plays (pressing them is up to the member; their sound goes into the
 * show). On 〔録音停止〕 a small 錬成陣 draws itself (no finger), then the take goes to the card. No kororin: {bati} reads
 * 「次の曲は、〇〇です！」 as the left disc (its mini voice), and the show's voice is 'readname'.
 */
export type RadioVoice = 'colorin' | 'readname';
type Step = 0 | 1 | 2 | 3 | 4;
type Disc = { url: string; label: string } | null;

/** {bati}'s mini voice for the read title (the booth's co-host voice) */
const BATI_SPEC = { animal: 'risu', pitch: 'high', seed: 88 } as const;
/** the four pads (the booth's own synthesised ones) */
const PADS: SampleId[] = ['horn', 'clap', 'laser', 'scratch'];
/** the app's own song when nothing of the member's is there (the review page, no song yet) */
const FALLBACK_SONG = { url: '/onboarding/bgm-venus.m4a', title: '金星のテーマ' };

const GOLD = '#f2c66d';

/** pure: the four guide lines out of the step's lines (said in order), by what they say (tested) */
export function radioGuide(lines: readonly string[]): { intro?: string; start?: string; left?: string; right?: string; stop?: string } {
  return {
    intro: lines.find((l) => /ボタン4つ/.test(l)),
    start: lines.find((l) => /録音開始/.test(l)),
    left: lines.find((l) => /左のディスク/.test(l)),
    right: lines.find((l) => /右のディスク/.test(l)),
    stop: lines.find((l) => /録音停止/.test(l)),
  };
}

export function StoryRadio4({
  guide,
  song: given,
  kororinWords,
  bati,
  test = false,
  onLater,
  onRecorded,
}: {
  guide: ReturnType<typeof radioGuide>;
  /** the song brought in as material (the Mercury song), else the member's first song, else the app's */
  song?: { url: string; title: string };
  /** the first kororin's words (the story's d3.kororinWords): its take is found by them */
  kororinWords?: string;
  bati?: string | null;
  /** the review page: no server — {bati} reads the title, the app's song plays */
  test?: boolean;
  onRecorded: (blob: Blob, seconds: number, voice: RadioVoice) => void;
  /** 〔あとで〕: close the sheet (the card can open it again) — only before 録音開始 */
  onLater?: () => void;
}) {
  const mixer = useRef<BoothMixer | null>(null);
  const [left, setLeft] = useState<Disc>(null);
  const [right, setRight] = useState<Disc>(given ? { url: given.url, label: given.title } : null);
  const [loaded, setLoaded] = useState(false);
  const [step, setStep] = useState<Step>(0);
  const [playing, setPlaying] = useState<'left' | 'right' | null>(null);
  const [songOver, setSongOver] = useState(false);
  const [circle, setCircle] = useState(false);
  const [err, setErr] = useState('');
  const take = useRef<{ blob: Blob; seconds: number } | null>(null);
  const voice: RadioVoice = left ? 'colorin' : 'readname';

  useEffect(() => () => mixer.current?.close(), []);
  // the discs: the first kororin of the member (by its words, else the oldest with a voice) and the song
  useEffect(() => {
    let alive = true;
    void (async () => {
      const api = getApi();
      let k: Disc = null;
      let s: Disc = given ? { url: given.url, label: given.title } : null;
      if (!test) {
        const me = await api.me().catch(() => null);
        if (me?.id) {
          const posts = await api.saturnUserPosts(me.id).then((p) => p.items.filter((x) => x.voiceUrl)).catch(() => []);
          const byWords = kororinWords ? posts.find((p) => (p.text ?? '').trim() === kororinWords.trim()) : undefined;
          const first = byWords ?? posts[posts.length - 1];
          if (first?.voiceUrl) k = { url: first.voiceUrl, label: (first.text || 'コロリン').slice(0, 14) };
        }
        if (!s) {
          const deck = await api.radioDeck().catch(() => []);
          const own = deck.find((x) => x.from === 'mine') ?? deck[0];
          if (own) s = { url: own.url, label: own.title };
        }
      }
      if (!alive) return;
      setLeft(k);
      setRight(s ?? { url: FALLBACK_SONG.url, label: FALLBACK_SONG.title });
      setLoaded(true);
    })();
    return () => void (alive = false);
  }, [given, kororinWords, test]);

  const mx = () => (mixer.current ??= new BoothMixer());

  const startRec = () => {
    if (step !== 0) return;
    setErr('');
    try {
      const m = mx();
      m.sampler.warm();
      m.startRecording();
      setStep(1);
    } catch {
      setErr('録音が、うまく始まらなかった……。もう一回押してみて');
    }
  };

  const playLeft = async () => {
    if (step !== 1) return;
    const m = mx();
    setPlaying('left');
    setStep(2);
    try {
      if (left) {
        const buf = await m.decode(left.url);
        if (buf) await m.playBuffer(buf, 1);
      } else {
        // no kororin yet: {bati} reads the song's title as one
        const { samples } = miniVoiceOf(`次の曲は、${right?.label ?? '……'}です！`, BATI_SPEC);
        await m.playPcm(samples, MINI_RATE, 0.9);
      }
    } catch {
      /* a voice that would not play: the show goes on */
    }
    setPlaying(null);
  };

  const playRight = async () => {
    if (step !== 2 || playing) return;
    const m = mx();
    setPlaying('right');
    setStep(3);
    try {
      const buf = right ? await m.decode(right.url) : null;
      if (buf) await m.playBuffer(buf, 0.9);
    } catch {
      /* the song would not play: 録音停止 still lights */
    }
    setPlaying(null);
    setSongOver(true);
  };

  const stopRec = async () => {
    if (step !== 3 || playing === 'right' && !songOver) return;
    const m = mixer.current;
    if (!m?.recording) return;
    setStep(4);
    const got = await m.stopRecording();
    if (got.seconds < 1) {
      setStep(0);
      return setErr('短すぎたみたい。もう一回');
    }
    take.current = got;
    // 小さな錬成陣が、ひとりでに描かれて、まわる（指で描かなくてよい）
    setCircle(true);
  };

  const pad = (id: SampleId) => {
    if (playing !== 'right') return;
    void mixer.current?.sampler.play(id, 0.45);
  };

  // 録音停止's line once the song is over (while it plays, the pads have the floor)
  const now = step === 0 ? guide.start : step === 1 ? guide.left : step === 2 ? guide.right : step === 3 && songOver ? guide.stop : null;
  const said = step === 0 && !err ? (guide.intro ? `${guide.intro}\n${guide.start ?? ''}` : guide.start) : now;
  const lit = (n: Step) => step === n && !playing && loaded;
  const padsOn = playing === 'right';
  const stopOn = step === 3 && (songOver || playing !== 'right');

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[radial-gradient(120%_70%_at_50%_0%,#1d2a52_0%,#0b1027_60%,#05060f_100%)] text-amber-50" data-testid="story-radio4" data-step={step}>
      <div className="pt-safe mx-auto flex w-full max-w-[520px] flex-1 flex-col px-4 pb-[calc(env(safe-area-inset-bottom)+18px)]">
        {/* room for the story's corner buttons (the day, ←) */}
        <div className="h-16 shrink-0" />
        {onLater && step === 0 && (
          <button type="button" onClick={onLater} className="self-end rounded-full border border-white/20 px-4 py-2 text-[13px] tracking-[.1em] text-white/75" data-testid="radio4-later">
            あとで
          </button>
        )}
        {/* the four steps, small, at the top */}
        <ol className="mt-4 grid grid-cols-4 gap-1.5 text-center text-[11px] tracking-[.06em]" aria-label="手順">
          {['録音開始', '左を再生', '右を再生', '録音停止'].map((t, n) => (
            <li
              key={t}
              className={`rounded-xl border px-1 py-1.5 transition ${step > n ? 'border-amber-200/30 bg-amber-200/10 text-amber-100/60' : step === n ? 'border-amber-200/80 bg-amber-200/20 text-amber-50' : 'border-white/10 text-white/45'}`}
            >
              <span className="block text-[13px] font-black">{'①②③④'[n]}</span>
              {t}
            </li>
          ))}
        </ol>

        {/* {bati}'s line for the step */}
        <div className="mt-4 flex min-h-[64px] items-start gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {bati && <img src={bati} alt="" className="h-12 w-12 shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,.6)]" />}
          {(said || err) && (
            <p className="whitespace-pre-line rounded-2xl rounded-tl-sm border border-amber-200/25 bg-[#101a40]/85 px-3.5 py-2.5 text-[14.5px] leading-relaxed" data-testid="radio4-line">
              {err || said}
            </p>
          )}
        </div>

        {/* the booth: ON AIR / 録音開始 at the top right, the two discs, the pads, 録音停止 */}
        <div className="relative mt-4 flex-1 rounded-[28px] border border-[rgba(240,215,150,.3)] bg-[linear-gradient(180deg,rgba(20,28,74,.85),rgba(8,12,40,.92))] p-4 shadow-[inset_0_1px_0_rgba(255,236,190,.15),0_10px_40px_rgba(0,0,0,.5)]">
          <div className="flex items-center justify-between">
            <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-black tracking-[.18em] ${step >= 1 && step < 4 ? 'bg-rose-500/90 text-white shadow-[0_0_14px_rgba(255,80,110,.8)]' : 'bg-white/10 text-white/50'}`} data-testid="radio4-onair">
              <span className={`h-2 w-2 rounded-full ${step >= 1 && step < 4 ? 'animate-pulse bg-white' : 'bg-white/40'}`} />
              ON AIR
            </span>
            <BoothButton label="録音開始" on={lit(0)} done={step > 0} onClick={startRec} testid="radio4-rec" red />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <DiscView side="左" title={left ? 'あなたのコロリン' : 'バティが読むよ'} sub={left?.label ?? `次の曲は、${right?.label ?? '……'}です！`} spinning={playing === 'left'} done={step > 1 && playing !== 'left'} />
            <DiscView side="右" title="水星の曲" sub={right?.label ?? '……'} spinning={playing === 'right'} done={songOver} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <BoothButton label="再生" on={lit(1)} done={step > 1} onClick={() => void playLeft()} testid="radio4-left" />
            <BoothButton label="再生" on={lit(2)} done={step > 2} onClick={() => void playRight()} testid="radio4-right" />
          </div>

          {/* the pads: they light only while the song plays (pressing them is up to the member) */}
          <div className="mt-5 grid grid-cols-4 gap-2" aria-label="パッド">
            {PADS.map((id) => (
              <button
                key={id}
                type="button"
                disabled={!padsOn}
                onClick={() => pad(id)}
                className={`h-14 rounded-2xl border text-[11px] font-bold tracking-[.06em] transition active:scale-95 ${padsOn ? 'border-amber-200/70 bg-[radial-gradient(circle_at_50%_35%,rgba(255,226,150,.55),rgba(140,90,30,.35))] text-amber-50 shadow-[0_0_16px_rgba(242,198,109,.55)]' : 'border-white/10 bg-white/[.04] text-white/30'}`}
                data-testid={`radio4-pad-${id}`}
              >
                {SAMPLES.find((x) => x.id === id)?.short ?? id}
              </button>
            ))}
          </div>

          <div className="mt-6 flex justify-center">
            <BoothButton label="録音停止" on={stopOn} done={step > 3} onClick={() => void stopRec()} testid="radio4-stop" wide />
          </div>
        </div>
      </div>

      {/* 録音停止: the small 錬成陣 draws itself, then the take goes to the card */}
      {circle && (
        <div className="absolute inset-0 z-[2]">
          <RenseiCircle
            auto
            onDone={() => {
              setCircle(false);
              const t = take.current;
              if (t) onRecorded(t.blob, t.seconds, voice);
            }}
          />
        </div>
      )}
    </div>
  );
}

function BoothButton({ label, on, done, onClick, testid, red, wide }: { label: string; on: boolean; done: boolean; onClick: () => void; testid: string; red?: boolean; wide?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!on}
      data-testid={testid}
      className={`relative min-h-[44px] rounded-full border px-5 py-2.5 text-[14px] font-black tracking-[.12em] transition active:scale-95 ${wide ? 'min-w-[200px]' : ''} ${
        on
          ? red
            ? 'border-rose-200/80 bg-rose-500/85 text-white shadow-[0_0_0_4px_rgba(255,120,140,.18),0_0_22px_rgba(255,90,120,.7)]'
            : 'border-amber-100/90 text-[#2b1b06] shadow-[0_0_0_4px_rgba(242,198,109,.18),0_0_22px_rgba(242,198,109,.7)]'
          : done
            ? 'border-white/10 bg-white/[.05] text-white/35'
            : 'border-white/10 bg-white/[.04] text-white/30'
      }`}
      style={on && !red ? { background: `linear-gradient(135deg,#fbe9b7,${GOLD} 55%,#c98d3a)` } : undefined}
    >
      {on && <span aria-hidden className="pointer-events-none absolute inset-0 animate-ping rounded-full border border-amber-100/40 [animation-duration:1.8s] motion-reduce:animate-none" />}
      {label}
    </button>
  );
}

function DiscView({ side, title, sub, spinning, done }: { side: string; title: string; sub: string; spinning: boolean; done: boolean }) {
  return (
    <div className="flex flex-col items-center text-center">
      <span className="mb-1 text-[10.5px] tracking-[.2em] text-amber-100/60">{side}のディスク</span>
      <div
        className={`relative grid h-[120px] w-[120px] place-items-center rounded-full border border-[rgba(240,215,150,.35)] bg-[repeating-radial-gradient(circle_at_50%_50%,#0b0f2a_0,#0b0f2a_3px,#161c44_4px,#0b0f2a_6px)] shadow-[0_6px_20px_rgba(0,0,0,.55)] ${spinning ? 'animate-[spin_2.2s_linear_infinite] motion-reduce:animate-none' : ''} ${done ? 'opacity-70' : ''}`}
      >
        <span className="grid h-11 w-11 place-items-center rounded-full border border-amber-100/60 text-[18px]" style={{ background: `radial-gradient(circle at 35% 30%,#fff3cf,${GOLD} 60%,#a8742a)` }} aria-hidden>
          <span className="h-2 w-2 rounded-full bg-[#2b1b06]" />
        </span>
      </div>
      <span className="mt-2 text-[13px] font-bold">{title}</span>
      <span className="mt-0.5 line-clamp-2 max-w-[150px] text-[11.5px] leading-snug text-white/65">{sub}</span>
    </div>
  );
}
