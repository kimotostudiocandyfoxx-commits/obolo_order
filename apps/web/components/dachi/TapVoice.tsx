'use client';

import { cleanTake } from '@/lib/dachi/cleanTake';
import { useLiveCaption } from '@/lib/mic/liveCaption';
import { currentEnv, recognizerClass } from '@/lib/mic/env';
import { liveWordsOff, liveWordsPlan, markLiveWordsOff, type LivePlan } from '@/lib/mic/liveWords';
import { pickCaption, useScribeLive } from '@/lib/mic/scribeLive';
import { CUTE_VOICE_RATE, DACHI_PAID_REVOICE, DACHI_TEXT_MAX, DACHI_VOICE_MAX_SECONDS, liveWordsOf, type DachiVoiceDraft } from '@obolo/shared';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { MicNotice } from '@/components/mic/MicCheck';
import { useVoiceEdit, VoiceText } from '@/components/mic/VoiceText';
import { ApiError, getApi } from '@/lib/api';
import { useRecorder } from '@/lib/useRecorder';
import { useDictation } from '@/lib/useDictation';
import { bargeIn } from '@/lib/voice/barge';
import { voiceToSend, type VoiceToSend } from '@/lib/dachi/voiceSend';
import { MicGlyph, SendGlyph } from './HoldMic';
import { MOON_MIC, MOON_SMALL, MoonMic, StopGlyph } from './MoonMic';
import { SpokenVoice } from './SpokenVoice';

/**
 * The ダチ talk's voice message — ONE big mic (client 2026-12-09: 「文字1個送るのにややこしすぎる」).
 *
 *  - tap the big mic (components/dachi/MoonMic.tsx, the Moon temple's moonstone in its engraved gold ring): it
 *    records; tap again: it stops. While it records the words appear, fast, in the glass panel above. Where they come
 *    from is lib/mic/liveWords.ts (client 2026-12-09: free wherever possible): the phone's own recogniser on Android /
 *    the desktop; ElevenLabs Scribe v2 Realtime (lib/mic/scribeLive.ts) only on iPhone / iPad, and it can be turned off
 *    on the server. The words go WITH the take, so the server does not hear it a second time.
 *  - stopped: the same panel keeps the words, ready to fix — the caret is already at the end and 〔けす〕 takes one
 *    character away (held: it keeps going); a tap on the words moves the caret (components/mic/VoiceText.tsx).
 *  - the big mic then says it again AT the caret (words only: the voice stays the take — 「言い直す」). One meaning per
 *    state, and the same place for the thumb: speak → speak again to fix. A whole new take is 〔✕〕 first.
 *  - 〔送る〕 sends the take, cleaned on the phone and on the server (your own voice; no added sound any more — the
 *    おと chips, 〔▶きいてみる〕 and the version button are gone with the 2026-12-09 direction).
 *
 * The take's own words (the server hears the whole cleaned take after the stop) only replace the live words when those
 * are empty or clearly cut short (scribeLive.ts pickCaption), and never once the member has touched the words.
 * A server that cannot make it ready (an older API, ffmpeg failing): the take is sent as it is. Past the day's cap the
 * server's calm line is shown. Not shown to a member whose voice may not be recorded (the talk gives them the
 * dictating mic instead).
 */

/** a press shorter than this is a slip of the finger */
const MIN_SECONDS = 0.6;

/** PROVISIONAL wording (the story chat confirms) */
export const TAP_VOICE_WORDS = {
  idle: 'タップして、話してね',
  recording: (sec: number, max: number) => `話しおわったら、もう一度タップ　${sec}秒${max - sec <= 10 ? `（あと${Math.max(0, max - sec)}秒）` : ''}`,
  listening: 'きいてるよ…',
  tooShort: 'もう少し長く、話してね',
  making: 'ことばにしているよ…',
  noWords: 'ことばは、聞きとれなかったよ。マイクで言い直せるよ',
  sayAgain: 'タップで、言い直す',
  saying: '言い直し中…（もう一度タップで、おわり）',
  retake: 'とりなおす',
  send: '送る',
  type: '文字で直す',
  typeDone: 'できた',
  failed: 'うまくいかなかったみたい。もう一度、ためしてね',
  flagged: 'そのことばは、送れないみたい',
} as const;

export type { VoiceToSend };
type Draft = DachiVoiceDraft & {
  /** made ready by the server (else the take as it is: no caption) */
  ready: boolean;
};
/** the card after the stop: which take, its words, and the server's answer once it is there */
type Card = { n: number; draft: Draft | null; making: boolean };

/** the glass of the Moon: deep navy, a gold hairline */
const GLASS = 'rounded-[28px] border border-[rgba(232,205,140,.28)] bg-[linear-gradient(180deg,rgba(18,24,70,.84),rgba(8,12,44,.9))] shadow-[0_18px_44px_rgba(0,0,0,.5),inset_0_1px_0_rgba(255,236,190,.12)] backdrop-blur-xl';
const MIC = MOON_MIC;

/** this composer sends the recording: the plan of the phone it runs on (the mini voice would pass false) */
function planHere(): LivePlan {
  if (typeof window === 'undefined') return { engine: 'none', record: true };
  const hasStreamTap = typeof WebSocket !== 'undefined' && !!(window.AudioContext ?? (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
  return liveWordsPlan({ env: currentEnv(), hasRecognizer: !!recognizerClass(), sendsRecording: true, hasStreamTap });
}

/** the token for the paid live words; LIVE_OFF (no key, turned off) is remembered for the visit */
async function liveToken() {
  if (liveWordsOff()) throw new Error('LIVE_OFF');
  try {
    return await getApi().dachiVoiceLive();
  } catch (e) {
    if (e instanceof ApiError && (e.code === 'LIVE_OFF' || e.code === 'VOICE_NOT_ALLOWED')) markLiveWordsOff();
    throw e;
  }
}

/**
 * client 2026-12-09: with `onSpoken` (the mini voice — shared DACHI_VOICE_SENDS_RECORDING false) nothing is recorded:
 * the words are heard by the phone's free recogniser and sent as words in your mini voice (./SpokenVoice.tsx)
 */
export function TapVoice(p: { onSend: (v: VoiceToSend) => Promise<void>; onSpoken?: (text: string) => Promise<void>; disabled?: boolean; left?: ReactNode; right?: ReactNode }) {
  return p.onSpoken ? <SpokenVoice onSpoken={p.onSpoken} disabled={p.disabled} left={p.left} right={p.right} /> : <RecordedVoice {...p} />;
}

function RecordedVoice({ onSend, disabled, left, right }: { onSend: (v: VoiceToSend) => Promise<void>; disabled?: boolean; left?: ReactNode; right?: ReactNode }) {
  const rec = useRecorder(DACHI_VOICE_MAX_SECONDS, 'dachi-voice');
  const [card, setCard] = useState<Card | null>(null);
  const [caption, setCaptionRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tooShort, setTooShort] = useState(false);
  const [typing, setTyping] = useState(false);
  const alive = useRef(true);
  // set again on (re)mount: React's dev double-mount would otherwise leave it false and drop every take
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  const takes = useRef(0);
  /** the member changed the words: nothing heard later replaces them */
  const touched = useRef(false);
  const captionNow = useRef('');
  const setCaption = useCallback((v: string) => {
    captionNow.current = v;
    setCaptionRaw(v);
  }, []);
  const setByMember = useCallback(
    (v: string) => {
      touched.current = true;
      setCaption(v);
    },
    [setCaption],
  );

  // the live words (lib/mic/liveWords.ts): the phone's free recogniser, or the paid one on iPhone / iPad only
  const [plan] = useState(planHere);
  const browser = useLiveCaption(rec.recording, plan.engine === 'browser');
  const scribe = useScribeLive(rec.stream, liveToken, plan.engine === 'scribe');
  const live = plan.engine === 'browser' ? browser.text : plan.engine === 'scribe' ? scribe.text : '';
  const liveNow = useRef('');
  useEffect(() => {
    if (live) liveNow.current = live;
  }, [live]);
  /** the last live words, asked for at the stop (Scribe sends its last committed words a moment later) */
  const finishing = useRef<Promise<string> | null>(null);

  // the take, once the recorder hands it over → the card opens with the live words → cleaned → made ready
  useEffect(() => {
    const raw = rec.blob;
    if (!raw) return;
    const rawSeconds = Math.min(rec.duration, DACHI_VOICE_MAX_SECONDS);
    rec.reset();
    const fin = finishing.current ?? Promise.resolve(liveNow.current);
    finishing.current = null;
    const first = liveNow.current.trim();
    liveNow.current = '';
    if (rawSeconds < MIN_SECONDS) return setTooShort(true);
    const n = ++takes.current;
    const mine = () => alive.current && takes.current === n;
    touched.current = false;
    setTyping(false);
    setErr(null);
    setCaption(first);
    setCard({ n, draft: null, making: true });
    // the last words of the live session (if they come in time) — while the member has not touched the words
    void fin.then((t) => mine() && !touched.current && t.trim() && setCaption(t.trim()));
    void (async () => {
      const api = getApi();
      // your own voice, cleaned here (free): ends trimmed, long pauses shortened, level evened
      const c = await cleanTake(raw, rawSeconds);
      if (!mine()) return;
      if (c.silent) return setCard(null), setTooShort(true);
      const blob = c.blob;
      const seconds = Math.max(MIN_SECONDS, Math.min(c.seconds, DACHI_VOICE_MAX_SECONDS));
      // the live session's last words first (at most a moment): they go with the take, so it is not heard again
      const said = await fin.catch(() => '');
      if (!mine()) return;
      const words = liveWordsOf(touched.current ? captionNow.current : said.trim() || captionNow.current);
      let d: Draft | null = null;
      try {
        const got = await api.dachiVoiceDraft(blob, seconds, DACHI_PAID_REVOICE ? undefined : 'asis', words || undefined);
        d = { ...got, ready: true };
      } catch (e) {
        if (!mine()) return;
        const code = e instanceof ApiError ? e.code : '';
        if (code === 'VOICE_SILENT') return setCard(null), setTooShort(true);
        if (code === 'VOICE_MIX_CAP' || code === 'VOICE_NOT_ALLOWED' || code === 'RATE_LIMITED') return setCard(null), setErr(code === 'VOICE_MIX_CAP' && e instanceof ApiError ? e.message : TAP_VOICE_WORDS.failed);
        // it could not be made ready: the take as it is
        try {
          const up = await api.uploadVoice(blob);
          d = { version: 'asis', mediaId: up.id, seconds: Math.round(seconds * 10) / 10, text: '', sound: 'none', soft: false, clean: { on: false, own: false, rate: CUTE_VOICE_RATE }, ready: false };
        } catch {
          if (mine()) setCard(null), setErr(TAP_VOICE_WORDS.failed);
          return;
        }
      }
      if (!mine()) {
        // thrown away while it was made: its file goes too
        if (d?.ready && d.mediaId) void api.discardDachiVoice(d.mediaId).catch(() => undefined);
        return;
      }
      if (!touched.current) setCaption(pickCaption(captionNow.current, d.text));
      setCard({ n, draft: d, making: false });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec.blob]);

  const toggle = () => {
    if (rec.recording) {
      // the live session finishes first (its last words), then the recorder lets the stream go
      finishing.current = plan.engine === 'scribe' ? scribe.finish() : Promise.resolve(liveNow.current);
      return rec.stop();
    }
    setErr(null);
    setTooShort(false);
    // R14: the member takes the turn — a voice still speaking stops (its words show whole)
    bargeIn({ mic: true });
    void rec.start();
  };

  const drop = () => {
    const d = card?.draft;
    takes.current++;
    setCard(null);
    setCaption('');
    setErr(null);
    if (d?.ready && d.mediaId) void getApi().discardDachiVoice(d.mediaId).catch(() => undefined);
  };

  const send = async (v: VoiceToSend) => {
    setBusy(true);
    setErr(null);
    try {
      await onSend(v);
      takes.current++;
      setCard(null);
      setCaption('');
    } catch (e) {
      setErr(e instanceof ApiError && e.code === 'CONTENT_FLAGGED' ? TAP_VOICE_WORDS.flagged : e instanceof ApiError && e.code === 'DACHI_DAILY_CAP' ? e.message : TAP_VOICE_WORDS.failed);
    } finally {
      setBusy(false);
    }
  };

  if (card)
    return (
      <AfterTake
        key={card.n}
        card={card}
        caption={caption}
        onCaption={setByMember}
        typing={typing}
        onTyping={setTyping}
        busy={busy}
        err={err}
        onDrop={drop}
        onSend={(v) => void send(v)}
      />
    );

  const loud = rec.recording ? Math.min(1, rec.level * 1.5) : 0;
  const note = err ?? (rec.advice ? null : rec.recording ? TAP_VOICE_WORDS.recording(rec.elapsed, DACHI_VOICE_MAX_SECONDS) : tooShort ? TAP_VOICE_WORDS.tooShort : TAP_VOICE_WORDS.idle);
  return (
    <div className="pb-safe px-3">
      <div className="mx-auto mb-3 max-w-md">
        {rec.recording && (
          <div className={`${GLASS} mb-3 min-h-[92px] px-5 py-4`} data-testid="tapvoice-live" aria-live="polite">
            {live ? (
              <p className="text-[19px] font-bold leading-relaxed text-[#fbf6e9] [text-shadow:0_1px_8px_rgba(0,0,0,.5)]">
                {live}
                <span aria-hidden className="ml-0.5 inline-block h-[1.05em] w-[2px] translate-y-[3px] animate-pulse bg-[#f1d58f]" />
              </p>
            ) : (
              <p className="animate-pulse pt-1 text-center text-[16px] font-bold tracking-[0.14em] text-[#ffeacb]" data-testid="listen-label">{TAP_VOICE_WORDS.listening}</p>
            )}
          </div>
        )}
        <div className="relative flex items-center justify-center pb-1 pt-2">
          {!rec.recording && <div className="absolute left-1 top-1/2 -translate-y-1/2">{left}</div>}
          {right && !rec.recording && <div className="absolute right-1 top-1/2 -translate-y-1/2">{right}</div>}
          <MoonMic level={loud} active={rec.recording} disabled={disabled} onClick={toggle} label={rec.recording ? '録音をおわる' : '録音をはじめる'} testId="tap-mic">
            {rec.recording ? <StopGlyph /> : <MicGlyph className="h-[46px] w-[46px]" />}
          </MoonMic>
        </div>
        {note === null ? (
          <MicNotice advice={rec.advice} className="mt-2 min-h-[18px] px-2 text-center text-xs leading-relaxed text-rose-200 [text-shadow:0_1px_4px_#000]" linkClass="ml-1 rounded-full border border-rose-200/60 px-2 py-0.5 text-[11px] font-bold text-rose-50" />
        ) : (
          <p className={`mt-2 min-h-[18px] px-2 text-center text-[12.5px] tracking-[0.06em] [text-shadow:0_1px_4px_#000] ${err ? 'text-rose-300' : 'text-[#d9dcf7]'}`} data-testid="tapvoice-note" role="status">
            {note}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * After the stop: the words (fix them in place: caret, 〔けす〕), the big mic to say it again at the caret, 〔✕〕 and
 * 〔送る〕. Nothing else.
 */
function AfterTake({
  card,
  caption,
  onCaption,
  typing,
  onTyping,
  busy,
  err,
  onDrop,
  onSend,
}: {
  card: Card;
  caption: string;
  onCaption: (v: string) => void;
  typing: boolean;
  onTyping: (t: boolean) => void;
  busy: boolean;
  err: string | null;
  onDrop: () => void;
  onSend: (v: VoiceToSend) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  const edit = useVoiceEdit(caption, onCaption);
  // the caret waits at the end of the words, so 〔けす〕 is there at once (the phone's ⌫)
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current || !caption || edit.sel) return;
    placed.current = true;
    edit.setSel({ a: caption.length, b: caption.length });
  }, [caption, edit]);
  // said again at the caret (the words only: the voice stays the take)
  const mic = useDictation({ field, value: caption, onChange: onCaption, maxLength: DACHI_TEXT_MAX, path: 'dachi', caret: typing ? undefined : edit });
  const d = card.draft;
  const out = d ? voiceToSend(d, caption, 'none', false) : null;
  const sendable = !!out && !card.making && !busy && !mic.listening;
  const small = MOON_SMALL;

  return (
    <div className="pb-safe px-3" data-testid="voice-draft">
      <div className="mx-auto mb-3 max-w-md">
        <div className={`${GLASS} relative px-5 pb-3 pt-4`}>
          {typing ? (
            <input ref={field} autoFocus value={caption} maxLength={DACHI_TEXT_MAX} onChange={(e) => onCaption(e.target.value)} className="w-full bg-transparent pr-10 text-[18px] font-bold text-[#fbf6e9] outline-none" aria-label={TAP_VOICE_WORDS.type} />
          ) : caption || mic.interim ? (
            <div className="pr-9">
              <VoiceText value={caption} edit={edit} interim={mic.interim} locked={mic.listening} hint={false} className="text-[19px] font-bold leading-relaxed text-[#fbf6e9] [text-shadow:0_1px_8px_rgba(0,0,0,.5)]" toolClass="mt-2" testId="voice-caption" />
            </div>
          ) : (
            <p className="py-2 pr-9 text-[14px] leading-relaxed text-[#cfd3f7]/85" data-testid="voice-caption-empty">
              {card.making ? TAP_VOICE_WORDS.making : TAP_VOICE_WORDS.noWords}
            </p>
          )}
          {!typing && <input ref={field} value={caption} readOnly className="sr-only" tabIndex={-1} aria-hidden />}
          {/* ⌨: small, in the corner — typing stays a choice */}
          <button type="button" onClick={() => (mic.listening && mic.stop(), onTyping(!typing))} aria-label={typing ? TAP_VOICE_WORDS.typeDone : TAP_VOICE_WORDS.type} data-testid="voice-type" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-[13px] text-[#e9e4ff]/70 transition hover:text-white active:scale-95">
            {typing ? '✓' : '⌨'}
          </button>
          <MicNotice advice={mic.listening ? null : mic.advice} className="mt-1 text-[11px] leading-relaxed text-amber-100/90" linkClass="ml-1 rounded-full border border-amber-100/50 px-2 py-0.5 text-[11px] font-bold text-amber-50" />
        </div>
        {err && <p className="mt-2 text-center text-xs text-rose-300">{err}</p>}
        <div className="relative mt-3 flex items-center justify-center pb-1">
          <div className="absolute left-1 top-1/2 -translate-y-1/2">
            <button type="button" onClick={onDrop} disabled={busy} aria-label={TAP_VOICE_WORDS.retake} data-testid="voice-retake" className={small}>
              <svg aria-hidden viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>
          {mic.supported ? (
            <MoonMic level={mic.level} active={mic.listening} disabled={typing} onClick={mic.toggle} label={mic.listening ? '言い直しをおわる' : TAP_VOICE_WORDS.sayAgain} testId="caption-mic">
              {mic.listening ? <StopGlyph /> : <MicGlyph className="h-[46px] w-[46px]" />}
            </MoonMic>
          ) : (
            <span style={{ width: MIC + 36, height: MIC + 36 }} />
          )}
          <div className="absolute right-0 top-1/2 -translate-y-1/2">
            <button
              type="button"
              onClick={() => out && onSend(out)}
              disabled={!sendable}
              data-testid="voice-send"
              className="relative flex h-14 items-center gap-1.5 overflow-hidden rounded-full px-5 text-[16px] font-bold tracking-[0.12em] text-[#2b1b06] transition active:scale-95 disabled:opacity-45"
              style={{
                background: 'linear-gradient(160deg,#fff4d6 0%,#f1d58f 38%,#c98f3f 100%)',
                boxShadow: '0 0 0 1px rgba(255,236,190,.9),0 0 0 4px rgba(232,205,140,.18),0 10px 26px rgba(201,143,63,.38),inset 0 1px 0 rgba(255,255,255,.7),inset 0 -6px 12px rgba(120,70,20,.25)',
              }}
            >
              {busy || card.making ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#2b1b06]/30 border-t-[#2b1b06]" /> : <SendGlyph />}
              {TAP_VOICE_WORDS.send}
            </button>
          </div>
        </div>
        <p className="mt-2 min-h-[18px] text-center text-[12.5px] tracking-[0.06em] text-[#d9dcf7] [text-shadow:0_1px_4px_#000]" role="status">
          {mic.listening ? TAP_VOICE_WORDS.saying : mic.supported && !typing ? TAP_VOICE_WORDS.sayAgain : ''}
        </p>
      </div>
    </div>
  );
}
