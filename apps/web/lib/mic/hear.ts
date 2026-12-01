'use client';

import { getApi } from '@/lib/api';
import { micBusy, micSession } from '@/lib/onboarding/audio';
import { cleanHeard, heardNoSpeech } from '@obolo/shared';
import { closeMic, openMic, quietMic } from '@/lib/micStream';
import {
  AUTO_STOP,
  SILENT_PEAK,
  afterEmptyTake,
  autoStop,
  blobType,
  faultOfApi,
  faultOfError,
  pickMime,
  restartPlan,
  speechErrorAction,
  speechRefusalLasts,
  TAKE_GATE,
  voiceGate,
  type HearEngine,
  type MicFault,
  type MicPath,
} from './core';
import { canRecord, currentEngine, currentEnv, markSpeechFailed, recognizerClass, reportMic, type Recognizer } from './env';
import { LIVE, LiveWords, partialDue, readResults, shouldCut, speechPulse } from './live';
import { micMeter, type MicMeter } from './meter';

/**
 * One take of the mic, heard as words — the one way in for every "speak instead of typing" in the app (the talk with
 * {bati}, the atelier, the story's answers, Saturn's stones …). Client 2026-11-27 (phones: 「マイクが反応しない」).
 *
 * Two engines, chosen by lib/mic/core pickEngine:
 * - 'speech': the browser's own recogniser (Safari on iPhone / iPad, Chrome on Android and the desktop). It is started
 *   again after every pause until the member stops (iOS ends it by itself), the page's kept mic stream is closed first
 *   (two captures at once silence each other on iPhone), and any real error goes on with the recorder below instead of
 *   ending in a notice.
 * - 'record': MediaRecorder (audio/mp4 on iPhone, webm elsewhere) → POST /voice/dictate → the words. For the browsers
 *   whose recogniser is missing or refuses: Chrome / Firefox / Edge on iPhone, every in-app browser, Firefox. It shows
 *   the real loudness while it listens and stops by itself after a quiet.
 *
 * Call hear() from the tap itself: the microphone must be asked for inside the user's action.
 */
export type HearPhase = 'opening' | 'listening' | 'hearing' | 'thinking';
export type HearEnd = { fault: MicFault | null; heard: boolean; engine: HearEngine };
export type HearOpts = {
  path: MicPath;
  lang?: string;
  onPhase?: (p: HearPhase) => void;
  /** the loudness now, 0..1 (the recorder: the mic's real level; the recogniser: what it does, lib/mic/live speechPulse) */
  onLevel?: (level: number) => void;
  /** words not final yet */
  onInterim?: (text: string) => void;
  /** words to add */
  onFinal: (text: string) => void;
  onEnd: (r: HearEnd) => void;
  /** the recorder stops after a quiet (default: yes) */
  autoStop?: boolean;
  /** the recorder's longest take */
  maxMs?: number;
  /** the recording → its words (default: POST /voice/dictate); `partial`: a piece of a take still going on */
  transcribe?: (blob: Blob, o?: { partial: boolean }) => Promise<string>;
  /** the recorder sends the words so far while it listens (lib/mic/live.ts; default: yes) */
  live?: boolean;
};
export type Hearing = {
  /** the member is done: the last words still come in */
  stop: () => void;
  /** away with it: nothing more is reported */
  abort: () => void;
  engine: () => HearEngine | null;
};

const HEARING_HOLD_MS = 700;
/**
 * iPhone / iPad: after the recogniser refused, a moment before the recorder asks for the mic (R21 playtest: the
 * recogniser's own capture must be let go first, or the new stream can come up muted)
 */
const IOS_HANDOVER_MS = 250;
/** a stream that comes up muted (the system still has the mic) is waited for this long before recording */
const UNMUTE_WAIT_MS = 1000;
/** what a take was like, for the diagnostics (fits the report's `name`: letters, digits, ; = . only) */
export function takeNote(o: { kind: string; live: boolean; peak: number; voicedMs: number; ms: number; muted?: boolean }): string {
  return `${o.kind};l=${o.live ? 1 : 0};p=${Math.round(Math.min(1, o.peak) * 1000)};v=${Math.round(o.voicedMs / 10) * 10};ms=${Math.round(o.ms)}${o.muted ? ';m' : ''}`.slice(0, 40);
}

const anyMuted = (s: MediaStream) => s.getAudioTracks().some((t) => t.muted);
/** resolves once every track is unmuted, or after `ms` whatever they are */
function whenUnmuted(s: MediaStream, ms: number): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    for (const t of s.getAudioTracks()) t.addEventListener('unmute', () => !anyMuted(s) && finish(), { once: true });
  });
}

/** takes in a row that ended without a word (the recogniser "listens" but hears nothing → the recorder) */
let emptyTakes = 0;

export function hear(o: HearOpts): Hearing {
  let engine = currentEngine();
  let over = false;
  let heard = false;
  let stopFn: () => void = () => undefined;
  let abortFn: () => void = () => undefined;

  const end = (fault: MicFault | null, name?: string) => {
    if (over) return;
    over = true;
    if (heard) emptyTakes = 0;
    if (fault && fault !== 'empty') reportMic({ path: o.path, fault, engine: engine ?? 'stream', name });
    o.onEnd({ fault: heard ? null : fault, heard, engine: engine ?? 'record' });
  };
  const final = (t: string) => {
    const s = t.trim();
    if (!s) return;
    heard = true;
    o.onFinal(t);
  };

  /* ── the recorder: record → /voice/dictate, near-live (lib/mic/live.ts) ── */
  const record = () => {
    engine = 'record';
    o.onPhase?.('opening');
    if (!canRecord()) return end('unsupported');
    let meter: MicMeter | null = null;
    let tick: ReturnType<typeof setInterval> | null = null;
    let wantStop = false;
    let dropped = false;
    let startedAt = Date.now();
    // R21 playtest: a capture starting (a click, the gain coming up) is no voice
    const gate = voiceGate(TAKE_GATE);
    let mutedAtStart = false;
    let metered = 0;
    let meterLive = false;
    let mime: string | undefined;
    let type = 'audio/webm';
    type Seg = { id: number; rec: MediaRecorder; chunks: Blob[]; at: number; voiced0: number; voiced1: number; sentAt: number; voicedAtSent: number; first: boolean; last: boolean };
    let cur: Seg | null = null;
    let segs = 0;
    let recording = false;
    let partials = 0;
    let partialBusy = false;
    let partialsOff = false;
    // a final that could not be heard (the fault, already reported): the take ends with it when nothing else was heard
    let failed: MicFault | null = null;
    const words = new LiveWords((t) => final(t));
    const show = () => {
      if (!dropped) o.onInterim?.(words.interim());
    };
    const toWords = (b: Blob, partial: boolean) => (o.transcribe ? o.transcribe(b, { partial }) : getApi().dictate(b, { partial }).then((r) => r.text));
    const note = (kind: string) => takeNote({ kind, live: !!meterLive, peak: gate.peak, voicedMs: gate.voicedMs, ms: Date.now() - startedAt, muted: mutedAtStart });
    const tidy = () => {
      if (tick) clearInterval(tick);
      tick = null;
      meter?.close();
      meter = null;
    };
    /** the recording is over and every segment has its words: the take ends */
    const finish = () => {
      if (dropped || over || recording || words.pending > 0) return;
      if (!heard && failed) {
        over = true;
        return o.onEnd({ fault: failed, heard: false, engine: 'record' });
      }
      end(heard ? null : 'empty');
    };
    const sendFinal = (s: Seg, blob: Blob) => {
      toWords(blob, false).then(
        (raw) => {
          if (dropped) return;
          // R21 playtest: the model's 「00:00」 / 「[ノイズ]」 for a take with no voice is no words (shared heardText)
          const text = cleanHeard(raw);
          if (heardNoSpeech(raw)) reportMic({ path: o.path, fault: 'empty', engine: 'record', mime: type, name: note('nonspeech') });
          words.final(s.id, text);
          show();
          finish();
        },
        (e) => {
          if (dropped) return;
          const f = faultOfApi(e);
          if (!failed) reportMic({ path: o.path, fault: f, engine: 'record', mime: type, name: (e as { code?: string })?.code });
          failed = f;
          words.final(s.id, '');
          show();
          finish();
        },
      );
    };
    /** a segment's recording is whole: its final words (or nothing, for a piece with no voice) */
    const segDone = (s: Seg) => {
      if (s.last) {
        recording = false;
        tidy();
        quietMic();
      }
      if (dropped) return;
      const blob = new Blob(s.chunks, { type });
      if (s.first && s.last) {
        // the whole take was one piece: nothing came in at all (a muted mic, another app has it) — say so, send nothing
        if (blob.size === 0 || (metered > 5 && gate.peak < SILENT_PEAK)) {
          reportMic({ path: o.path, fault: 'silent', engine: 'record', mime: type, name: blob.size === 0 ? 'empty-blob' : note('zero-level') });
          over = true;
          return o.onEnd({ fault: 'silent', heard: false, engine: 'record' });
        }
        // too short, or only the room's hush and never a voice: nothing to turn into words (and nothing sent)
        if (Date.now() - startedAt < 350 || (metered > 5 && !gate.spoke && gate.peak < SILENT_PEAK * 4)) {
          words.final(s.id, '');
          return end('empty');
        }
      } else if (blob.size === 0 || (meterLive && s.voiced1 - s.voiced0 < 120)) {
        // a piece with no voice in it (the quiet after the last words): nothing to send
        words.final(s.id, '');
        show();
        return finish();
      }
      sendFinal(s, blob);
    };
    const startSeg = (stream: MediaStream): Seg => {
      const r = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      const s: Seg = { id: words.open(), rec: r, chunks: [], at: Date.now(), voiced0: gate.voicedMs, voiced1: gate.voicedMs, sentAt: 0, voicedAtSent: gate.voicedMs, first: segs === 0, last: false };
      segs++;
      r.ondataavailable = (e) => {
        if (e.data.size > 0) s.chunks.push(e.data);
      };
      r.onerror = () => stopFn();
      r.onstop = () => {
        if (cur === s) {
          // the browser stopped it by itself (not our cut): the take ends with what it has
          s.last = true;
          s.voiced1 = gate.voicedMs;
          cur = null;
        }
        if (r.mimeType) type = blobType(r.mimeType, mime, currentEnv());
        segDone(s);
      };
      r.start(250);
      return s;
    };
    /** the open segment ends; with `stream` a new one goes on at once on the same stream (the pause is not lost) */
    const cut = (stream: MediaStream | null) => {
      const s = cur;
      if (!s) return;
      s.voiced1 = gate.voicedMs;
      cur = null;
      if (stream) {
        try {
          cur = startSeg(stream);
        } catch {
          cur = null;
        }
      }
      if (!cur) s.last = true;
      if (s.rec.state !== 'inactive') s.rec.stop();
      else segDone(s);
    };
    /** the open segment's words so far, lighter (a partial) */
    const sendPartial = (s: Seg, now: number) => {
      if (!s.chunks.length) return;
      const seq = now - s.at;
      s.sentAt = seq;
      s.voicedAtSent = gate.voicedMs;
      partials++;
      partialBusy = true;
      toWords(new Blob(s.chunks.slice(), { type }), true).then(
        (raw) => {
          partialBusy = false;
          if (dropped) return;
          words.partial(s.id, cleanHeard(raw), seq);
          show();
        },
        (e) => {
          partialBusy = false;
          // too many (the API's own limit) or the server cannot now: the take goes on with its finals only
          const st = (e as { status?: number })?.status;
          if (st === 429 || st === 503) partialsOff = true;
        },
      );
    };
    stopFn = () => {
      wantStop = true;
      if (cur) {
        // only the last piece is still to be heard: a small sign of it (lib/mic/live.ts)
        if (!dropped) o.onPhase?.('thinking');
        cut(null);
      }
    };
    abortFn = () => {
      dropped = true;
      over = true;
      stopFn();
    };
    // asked for at once, inside the tap
    openMic().then(
      (stream) => (anyMuted(stream) ? whenUnmuted(stream, UNMUTE_WAIT_MS).then(() => begin(stream)) : begin(stream)),
      (e) => {
        if (dropped) return;
        end(faultOfError(e), (e as Error)?.name ?? String((e as Error)?.message ?? ''));
      },
    );
    function begin(stream: MediaStream) {
      if (dropped || over) return quietMic();
      mutedAtStart = anyMuted(stream);
      startedAt = Date.now();
      mime = pickMime(typeof MediaRecorder.isTypeSupported === 'function' ? (t) => MediaRecorder.isTypeSupported(t) : undefined);
      type = blobType(undefined, mime, currentEnv());
      try {
        cur = startSeg(stream);
      } catch (e) {
        quietMic();
        return end(faultOfError(e), (e as Error)?.name);
      }
      recording = true;
      // the phone took the mic away in the middle (a call, the lock screen): the take ends with what it has
      for (const t of stream.getAudioTracks()) t.addEventListener('ended', () => stopFn(), { once: true });
      o.onPhase?.('listening');
      // iPhone / iPad: a context of its own for the level (lib/mic/meter.ts)
      meter = micMeter(stream, { own: currentEnv().os === 'ios' });
      const max = o.maxMs ?? AUTO_STOP.maxMs;
      let was = false;
      tick = setInterval(() => {
        if (wantStop) return;
        const now = Date.now();
        const ran = now - startedAt;
        if (meter?.live()) {
          meterLive = true;
          const lv = meter.level();
          metered++;
          gate.feed(lv, now);
          // "hearing" holds a moment after the last sound, so the line does not flicker between syllables
          const on = gate.spoke && gate.quietFor(now) < HEARING_HOLD_MS;
          o.onLevel?.(lv);
          if (on !== was) o.onPhase?.(on ? 'hearing' : 'listening');
          was = on;
          if (o.autoStop !== false && autoStop({ spoke: gate.spoke, quietMs: gate.quietFor(now), ranMs: ran }, { ...AUTO_STOP, maxMs: max })) return stopFn();
        }
        if (ran >= max) return stopFn();
        const s = cur;
        if (!s || o.live === false) return;
        const segMs = now - s.at;
        // no level to judge by (a meter that never ran): partials by the clock, no cuts
        const voicedSince = meterLive ? gate.voicedMs - s.voicedAtSent : LIVE.partialVoiceMs;
        if (meterLive && gate.spoke && shouldCut({ segMs, voicedInSeg: gate.voicedMs - s.voiced0 >= 240, quietMs: gate.quietFor(now) })) return cut(stream);
        if (partialDue({ segMs, sentAtSegMs: s.sentAt, voicedSinceMs: voicedSince, inFlight: partialBusy, sent: partials, off: partialsOff })) sendPartial(s, now);
      }, 60);
      if (wantStop) {
        wantStop = false;
        stopFn();
      }
    }
  };

  /* ── the browser's recogniser ── */
  const speech = () => {
    const R = recognizerClass();
    if (!R) return record();
    engine = 'speech';
    o.onPhase?.('opening');
    // one capture at a time: the stream kept from a recording would leave the recogniser deaf on iPhone
    closeMic();
    micSession(true);
    // the story's music and lines go quiet while it listens (R21 playtest)
    micBusy(true);
    let want = true;
    let quickEnds = 0;
    let startedAt = Date.now();
    let hadError = false;
    let interim = '';
    let forced: ReturnType<typeof setTimeout> | null = null;
    const r: Recognizer = new R();
    r.lang = o.lang ?? 'ja-JP';
    r.interimResults = true;
    r.continuous = true;
    // results of this run already handed on (lib/mic/live readResults: iOS sends the whole list again)
    let committed = 0;
    // the ring of light follows what the recogniser does (it gives no loudness): lib/mic/live speechPulse
    const pulse = speechPulse();
    let pulseTimer: ReturnType<typeof setInterval> | null = o.onLevel ? setInterval(() => o.onLevel?.(pulse.level(Date.now())), 70) : null;
    const stopPulse = () => {
      if (pulseTimer) clearInterval(pulseTimer);
      pulseTimer = null;
    };
    /** words not final yet are written now (iOS ends a run after a pause without making them final) */
    const keepInterim = () => {
      if (interim.trim()) final(interim);
      interim = '';
      o.onInterim?.('');
    };
    const done = () => {
      if (forced) clearTimeout(forced);
      stopPulse();
      r.onend = null;
      r.onerror = null;
      r.onresult = null;
      micSession(false);
      micBusy(false);
      // words that never became final (iOS cuts the last ones on stop)
      keepInterim();
      if (!heard) {
        emptyTakes++;
        if (afterEmptyTake(emptyTakes) === 'fallback' && canRecord()) {
          emptyTakes = 0;
          // client 2026-12-01: for this visit only (two quiet taps used to put Safari on the recorder for a week)
          markSpeechFailed(Date.now(), false);
          reportMic({ path: o.path, fault: 'fallback', engine: 'speech', name: 'no-words' });
        }
      }
      end(heard ? null : 'empty');
    };
    const toRecorder = (code: string) => {
      hadError = true;
      want = false;
      if (forced) clearTimeout(forced);
      stopPulse();
      r.onend = null;
      r.onerror = null;
      r.onresult = null;
      try {
        r.abort();
      } catch {
        /* over already */
      }
      // only a refusal that stays (dictation off, not allowed) is remembered for days; a hiccup for this visit
      markSpeechFailed(Date.now(), speechRefusalLasts(code));
      reportMic({ path: o.path, fault: 'fallback', engine: 'speech', name: code });
      keepInterim();
      // the recorder says exactly what is wrong (not allowed, no mic, busy) — or simply works
      if (canRecord()) {
        if (currentEnv().os !== 'ios') return record();
        // iPhone: the recogniser's capture is let go first; a stop or an abort meanwhile ends the take here
        engine = 'record';
        o.onPhase?.('opening');
        const t = setTimeout(() => !over && record(), IOS_HANDOVER_MS);
        stopFn = () => {
          clearTimeout(t);
          micSession(false);
          micBusy(false);
          end('empty');
        };
        abortFn = () => {
          clearTimeout(t);
          over = true;
          micSession(false);
          micBusy(false);
        };
        return;
      }
      micSession(false);
      micBusy(false);
      end(code === 'not-allowed' ? 'denied' : code === 'audio-capture' ? 'busy' : 'unsupported', code);
    };
    r.onresult = (e) => {
      const got = readResults(e, committed);
      committed = got.committed;
      const grew = got.fin.length + got.mid.length - interim.length;
      // the final words are written the moment they are final; the rest is shown lighter at once
      if (got.fin) final(got.fin);
      interim = got.mid;
      o.onInterim?.(got.mid);
      pulse.words(Math.max(1, grew), Date.now());
      o.onPhase?.('hearing');
    };
    r.onspeechstart = () => {
      pulse.voice(true, Date.now());
      o.onPhase?.('hearing');
    };
    r.onspeechend = () => {
      pulse.voice(false, Date.now());
      o.onPhase?.('listening');
    };
    r.onerror = (e) => {
      if (speechErrorAction(e.error) === 'fallback') toRecorder(e.error);
    };
    r.onend = () => {
      const plan = restartPlan({ want, quickEnds, ranMs: Date.now() - startedAt, hadError });
      quickEnds = plan.quickEnds;
      // a run is over: its words not final yet are kept (the next run starts a list of its own — they were lost)
      keepInterim();
      committed = 0;
      if (plan.restart) {
        try {
          startedAt = Date.now();
          r.start();
          return;
        } catch {
          /* cannot start again: over */
        }
      }
      // it ended by itself again and again without a word: this recogniser is dead here
      if (want && !heard && quickEnds > 0) return toRecorder('ends-at-once');
      done();
    };
    stopFn = () => {
      if (!want) return;
      want = false;
      try {
        r.stop();
      } catch {
        /* not started */
      }
      // iOS Safari sometimes never fires onend after a stop: end anyway after a moment (client 2026-10-29)
      forced = setTimeout(() => {
        try {
          r.abort();
        } catch {
          /* over */
        }
        done();
      }, 900);
    };
    abortFn = () => {
      want = false;
      over = true;
      stopPulse();
      if (forced) clearTimeout(forced);
      r.onend = null;
      r.onerror = null;
      r.onresult = null;
      try {
        r.abort();
      } catch {
        /* over */
      }
      micSession(false);
      micBusy(false);
    };
    try {
      r.start();
      o.onPhase?.('listening');
    } catch {
      toRecorder('start-failed');
    }
  };

  if (engine === 'speech') speech();
  else if (engine === 'record') record();
  else {
    o.onPhase?.('opening');
    // told after the caller has its handle
    setTimeout(() => end('unsupported'), 0);
  }

  return { stop: () => stopFn(), abort: () => abortFn(), engine: () => engine };
}
