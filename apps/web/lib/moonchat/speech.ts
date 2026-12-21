import { micEnv, restartPlan, speechUsable, type MicEnv, type MicFault } from '@/lib/mic/core';
import { readResults } from '@/lib/mic/live';

/**
 * Speech to text for the Moon chat: a thin adapter over the app's existing mic code (lib/mic/core + lib/mic/live: the browser's own
 * recogniser, the result reader that copes with iOS sending the whole list again, the restart rules, the failure vocabulary and the
 * advice texts — imported read-only; the story's hooks and the server dictation are NOT used). Free, on-device, no audio stored or
 * sent: text only. Pure parts are tested with a fake recogniser (`fakeRecognizer`, also the lab's `?mic=fake`).
 */
export type Recognizer = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
export type RecognizerCtor = new () => Recognizer;

/** hold-to-talk cap: the take is stopped and sent at this length */
export const MAX_TALK_MS = 60_000;

export const recognizerCtor = (): RecognizerCtor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
export const currentMicEnv = (): MicEnv => {
  if (typeof navigator === 'undefined') return { os: 'other', browser: 'other', inApp: false, standalone: false };
  const nav = navigator as Navigator & { standalone?: boolean };
  return micEnv(navigator.userAgent, { standalone: !!nav.standalone, maxTouchPoints: navigator.maxTouchPoints, platform: navigator.platform });
};

/** can this browser take speech here? (no: say why, and the chat offers the keyboard) */
export function speechAvailability(ctor: RecognizerCtor | null, env: MicEnv): { ok: true } | { ok: false; fault: MicFault } {
  if (!ctor) return { ok: false, fault: 'unsupported' };
  if (!speechUsable(env, true)) return { ok: false, fault: 'unsupported' };
  return { ok: true };
}

/** a recogniser error code -> the app's fault words (lib/mic/core MicFault) */
export function faultOfSpeech(code: string): MicFault | null {
  if (code === 'no-speech' || code === 'aborted') return null;
  if (code === 'not-allowed') return 'denied'; // the microphone permission was refused
  if (code === 'service-not-allowed') return 'dictation'; // speech recognition (dictation) is off in the device settings
  if (code === 'audio-capture') return 'capture'; // no microphone / another app has it
  if (code === 'language-not-supported') return 'lang';
  if (code === 'network') return 'network';
  return 'failed';
}

/** the words so far: finals plus the interim, built from the recogniser's results (iOS resends the list; nothing is counted twice) */
export class Transcript {
  private fin = '';
  private mid = '';
  private committed = 0;
  feed(e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) {
    const g = readResults(e, this.committed);
    this.committed = g.committed;
    this.fin += g.fin;
    this.mid = g.mid;
  }
  /** a new run of the recogniser begins (its list starts over): the interim words are kept as final */
  nextRun() {
    this.fin += this.mid;
    this.mid = '';
    this.committed = 0;
  }
  get text() { return this.fin + this.mid; }
  get interim() { return this.mid; }
}

export type DictationHandlers = {
  /** the words so far (live) */
  onText: (full: string) => void;
  /** a failure that ends the take (denied, no device, network ...) */
  onFault: (fault: MicFault) => void;
  /** the take is over: the final words ('' = nothing heard) and whether the 60 s cap ended it */
  onEnd: (text: string, capped: boolean) => void;
};

/** one hold-to-talk take. start() -> words stream in -> stop() (send) or cancel() (throw away) */
/**
 * Counters for ?micdebug=1 and the tests: how many takes were begun and how many times a recogniser's start() was called in this page session
 * (iOS Safari can ask for the microphone at every start(): the flow must call it ONCE per press, no overlapping sessions, no restart loop).
 */
export const speechStats = { takes: 0, starts: 0, restarts: 0, lastError: '-' };
export const resetSpeechStats = () => { speechStats.takes = 0; speechStats.starts = 0; speechStats.restarts = 0; speechStats.lastError = '-'; };
/** the one live take (a new take stops the old one first: two overlapping recognisers make iOS refuse or ask again) */
let active: Dictation | null = null;
/** auto-restarts of one take after the recogniser ended by itself (Chrome ends after silence); on iOS each restart can re-ask, so at most this many there */
export const MAX_RESTARTS_IOS = 1;

export class Dictation {
  private r: Recognizer | null = null;
  private t = new Transcript();
  private want = false;
  private done = true;
  private quickEnds = 0;
  private startedAt = 0;
  private capTimer: ReturnType<typeof setTimeout> | null = null;
  private safety: ReturnType<typeof setTimeout> | null = null;
  private capped = false;
  private h: DictationHandlers | null = null;
  private restarts = 0;
  constructor(private readonly ctor: RecognizerCtor, private readonly o: { lang?: string; maxMs?: number; now?: () => number; /** at most this many auto-restarts of the recogniser in one take (default unlimited as before; iOS: MAX_RESTARTS_IOS) */ maxRestarts?: number } = {}) {}

  get running() { return !this.done; }
  get text() { return this.t.text; }

  start(h: DictationHandlers) {
    // one session at a time: an older take is thrown away first (silently); no start while the page is hidden
    if (active && active !== this && active.running) active.cancel();
    active = this;
    this.restarts = 0;
    speechStats.takes++;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') { this.h = h; this.done = false; this.want = false; this.finish('capture'); return; }
    this.h = h;
    this.t = new Transcript();
    this.want = true;
    this.done = false;
    this.capped = false;
    this.quickEnds = 0;
    const r = new this.ctor();
    this.r = r;
    r.lang = this.o.lang ?? 'ja-JP';
    r.interimResults = true;
    r.continuous = true;
    r.onresult = (e) => { this.t.feed(e); h.onText(this.t.text); };
    r.onerror = (e) => {
      const f = faultOfSpeech(e.error);
      if (f) speechStats.lastError = e.error;
      if (!f) return;
      this.want = false;
      this.finish(f);
    };
    r.onend = () => {
      const now = (this.o.now ?? Date.now)();
      const plan = restartPlan({ want: this.want, quickEnds: this.quickEnds, ranMs: now - this.startedAt, hadError: false });
      this.quickEnds = plan.quickEnds;
      this.t.nextRun();
      if (plan.restart && this.restarts < (this.o.maxRestarts ?? Infinity)) {
        try { this.startedAt = now; this.restarts++; speechStats.restarts++; speechStats.starts++; r.start(); return; } catch { /* cannot restart: over */ }
      }
      this.finish(null);
    };
    this.startedAt = (this.o.now ?? Date.now)();
    try { speechStats.starts++; r.start(); } catch { this.want = false; this.finish('busy'); return; }
    this.capTimer = setTimeout(() => { this.capped = true; this.stop(); }, this.o.maxMs ?? MAX_TALK_MS);
  }
  /** release: the words so far are kept (a short safety timer in case the recogniser never says it is over) */
  stop() {
    if (this.done) return;
    this.want = false;
    try { this.r?.stop(); } catch { /* over */ }
    this.safety = setTimeout(() => this.finish(null), 900);
  }
  /** slide up: everything is thrown away, nothing is sent */
  cancel() {
    if (this.done) return;
    this.want = false;
    this.h = null;
    try { this.r?.abort(); } catch { /* over */ }
    this.finish(null, true);
  }
  private finish(fault: MicFault | null, silent = false) {
    if (this.done) return;
    this.done = true;
    if (active === this) active = null;
    if (this.capTimer) clearTimeout(this.capTimer);
    if (this.safety) clearTimeout(this.safety);
    const r = this.r;
    if (r) { r.onresult = null; r.onerror = null; r.onend = null; }
    const h = this.h;
    this.h = null;
    if (silent || !h) return;
    if (fault) h.onFault(fault);
    else h.onEnd(this.t.text.trim(), this.capped);
  }
}

/**
 * LAB / TESTS: a recogniser that "hears" `script` (typed out at about 7 characters a second after 0.3 s), or fails with `fail`.
 * Used by `?mic=fake` so the chat can be shown in a browser with no microphone.
 */
export function fakeRecognizer(script: string, o: { fail?: string; charMs?: number } = {}): RecognizerCtor {
  return class Fake implements Recognizer {
    lang = '';
    interimResults = true;
    continuous = true;
    onresult: Recognizer['onresult'] = null;
    onerror: Recognizer['onerror'] = null;
    onend: Recognizer['onend'] = null;
    private timer: ReturnType<typeof setInterval> | null = null;
    private n = 0;
    private t0: ReturnType<typeof setTimeout> | null = null;
    start() {
      if (o.fail) { setTimeout(() => { this.onerror?.({ error: o.fail as string }); this.onend?.(); }, 60); return; }
      const chars = [...script];
      this.t0 = setTimeout(() => {
        this.timer = setInterval(() => {
          if (this.n >= chars.length) return;
          this.n++;
          this.onresult?.({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: chars.slice(0, this.n).join('') } }] });
        }, o.charMs ?? 140);
      }, 300);
    }
    stop() { this.end(true); }
    abort() { this.end(false); }
    private end(final: boolean) {
      if (this.t0) clearTimeout(this.t0);
      if (this.timer) clearInterval(this.timer);
      const text = [...script].slice(0, this.n).join('');
      setTimeout(() => {
        if (final && text) this.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: text } }] });
        this.onend?.();
      }, 20);
    }
  };
}
